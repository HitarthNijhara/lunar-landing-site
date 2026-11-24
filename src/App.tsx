import Lenis from "lenis"
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { ArrowLeft, ArrowRight } from "./components/icons"
import { ScreenMeta } from "./components/ui"
import { Crater } from "./screens/Crater"
import { Decision } from "./screens/Decision"
import { Descent } from "./screens/Descent"
import { Integrals } from "./screens/Integrals"
import { Overview, OverviewHero } from "./screens/Overview"
import { Sites } from "./screens/Sites"
import { Slope } from "./screens/Slope"
import { Summary } from "./screens/Summary"
import { Cursor } from "./shell/Cursor"
import { Footer, IndexMenu, Palette, ScrollRail, TopNav, type Chapter } from "./shell/Shell"
import { music, sfx, sound } from "./sound"
import { ModelProvider } from "./state"

// three.js screens load on demand.
const Crater3D = lazy(() => import("./screens/Crater3D").then((m) => ({ default: m.Crater3D })))
const Play = lazy(() => import("./screens/Play").then((m) => ({ default: m.Play })))

const SCREENS: (Chapter & { d: string; C: React.ComponentType })[] = [
  { slug: "overview", title: "Overview", slides: "1–3", f: "where, and whether", d: "Where, and whether, a lander can touch down.", C: Overview },
  { slug: "crater", title: "Crater model", slides: "4–6", f: "h = −d(1 − ρ²/R²)ⁿ", d: "Build the surface and watch C⁰, C¹ and C² meet the plain at the rim.", C: Crater },
  { slug: "slope", title: "Slope and safe zones", slides: "7–9", f: "tan θ = |∇h| ≤ tan 10°", d: "Drag a landing circle over the slope map and find the safe ground.", C: Slope },
  { slug: "sites", title: "Sites and reach", slides: "10–11, 17", f: "D ≤ a_y tan 30° T²/4", d: "Why the smoothest crater puts its floor out of the lander's reach.", C: Sites },
  { slug: "integrals", title: "Integrals", slides: "12", f: "∭ dV, ∬ dA, ∫ ds", d: "Volume, true area, soil to level a pad and the rover's work.", C: Integrals },
  { slug: "descent", title: "Descent and fuel", slides: "13–16, 19, 23", f: "dm/dt = −(a/c) m", d: "Free fall, braking, the sideways manoeuvre and an Euler check.", C: Descent },
  { slug: "decision", title: "Decision and rover", slides: "18, 20–22", f: "W_f = μ m g ρₑ", d: "The lander wants Site B. The rover needs Site A.", C: Decision },
  { slug: "3d", title: "3D crater", slides: "Fig. 2", f: "r(ρ, φ) = (ρ cos φ, ρ sin φ, h)", d: "Orbit the real surface and replay the landing.", C: Crater3D },
  { slug: "play", title: "Fly the mission", slides: "", f: "your hands on the ODEs", d: "Land it yourself, then drive the rover to the ice.", C: Play },
  { slug: "summary", title: "Takeaways", slides: "24–25", f: "smoothness decides", d: "What the numbers say and where the model stops.", C: Summary },
]

const fromHash = () => Math.max(0, SCREENS.findIndex((s) => `#${s.slug}` === window.location.hash))

export default function App() {
  const [screen, setScreen] = useState(fromHash)
  const [palette, setPalette] = useState(false)
  const [index, setIndex] = useState(false)
  useEffect(() => {
    const on = () => {
      setScreen(fromHash())
      toTop()
    }
    window.addEventListener("hashchange", on)
    return () => window.removeEventListener("hashchange", on)
  }, [])
  const lenis = useRef<Lenis | null>(null)
  // Smooth, inertial scrolling everywhere (the game and dialogs opt out with data-lenis-prevent).
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const l = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)), // exponential ease-out
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
    })
    lenis.current = l
    let raf = 0
    const loop = (t: number) => {
      l.raf(t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      l.destroy()
      lenis.current = null
    }
  }, [])
  const toTop = () => {
    if (lenis.current) lenis.current.scrollTo(0, { immediate: true })
    else window.scrollTo({ top: 0 })
  }

  const goI = useCallback((i: number) => {
    const k = Math.max(0, Math.min(SCREENS.length - 1, i))
    const apply = () => {
      if (location.hash !== `#${SCREENS[k].slug}`) window.history.pushState(null, "", `#${SCREENS[k].slug}`)
      setScreen(k)
      toTop()
    }
    sfx.page()
    // Chapters cross-fade into each other instead of hard-cutting.
    const d = document as Document & { startViewTransition?: (cb: () => void) => unknown }
    if (d.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) d.startViewTransition(() => flushSync(apply))
    else apply()
  }, [])
  const go = useCallback((slug: string) => goI(SCREENS.findIndex((s) => s.slug === slug)), [goI])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPalette((p) => {
          ;(p ? sfx.close : sfx.open)()
          return !p
        })
        return
      }
      const el = e.target as HTMLElement
      if (palette || index || el.closest("input, textarea, [role=application], [role=radiogroup], [role=slider]")) return
      if (SCREENS[screen].slug === "play") return // the game owns the keyboard
      if (e.key === "]" || e.key === "PageDown") goI(screen + 1)
      if (e.key === "[" || e.key === "PageUp") goI(screen - 1)
    }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [screen, palette, index, goI])

  // Background score: starts on the first gesture (browsers block audio before one) and follows
  // the sound toggle.
  useEffect(() => {
    const first = () => {
      if (!sound.muted) music.start()
      window.removeEventListener("pointerdown", first)
      window.removeEventListener("keydown", first)
    }
    window.addEventListener("pointerdown", first)
    window.addEventListener("keydown", first)
    const unsub = sound.subscribe((m) => (m ? music.stop() : music.start()))
    return () => {
      unsub()
      window.removeEventListener("pointerdown", first)
      window.removeEventListener("keydown", first)
    }
  }, [])

  // Quiet click feedback on every button.
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button, a, [role=option]")) sfx.click()
    }
    window.addEventListener("pointerdown", on, { passive: true })
    return () => window.removeEventListener("pointerdown", on)
  }, [])
  // Freeze page scroll while an overlay is open.
  useEffect(() => {
    if (palette || index) lenis.current?.stop()
    else lenis.current?.start()
  }, [palette, index])

  // Cursor spotlight: every .spot element gets the pointer position in its own coordinates.
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(".spot") as HTMLElement | null
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty("--mx", `${e.clientX - r.left}px`)
      el.style.setProperty("--my", `${e.clientY - r.top}px`)
    }
    window.addEventListener("pointermove", on, { passive: true })
    return () => window.removeEventListener("pointermove", on)
  }, [])

  const Screen = SCREENS[screen].C
  const slug = SCREENS[screen].slug
  return (
    <ModelProvider go={go}>
      <ScrollRail />
      <Cursor />
      <TopNav chapters={SCREENS} screen={screen} go={goI} onPalette={() => {
          sfx.open()
          setPalette(true)
        }} onIndex={() => {
          sfx.open()
          setIndex(true)
        }} />
      <main className="pb-10">
        {slug === "overview" && <OverviewHero />}
        <div className={`mx-auto max-w-[90rem] px-5 sm:px-8 ${slug === "overview" ? "pt-24" : slug === "play" ? "pt-5" : "pt-10 lg:pt-14"}`}>
          <div className={slug === "overview" || slug === "play" ? "" : "mx-auto max-w-[78rem]"}>
            <ScreenMeta.Provider value={{ i: screen, total: SCREENS.length - 1, slides: SCREENS[screen].slides }}>
              <Suspense
                fallback={
                  <div className="grid h-[60vh] place-items-center text-sm text-dim">
                    <span className="animate-[blink_1s_infinite]">Loading</span>
                  </div>
                }
              >
                <Screen key={screen} />
              </Suspense>
            </ScreenMeta.Provider>
            {slug !== "overview" && <Pager screen={screen} go={goI} />}
          </div>
        </div>
      </main>
      <Footer go={go} />
      <Palette open={palette} close={() => setPalette(false)} chapters={SCREENS} go={goI} />
      <IndexMenu open={index} close={() => setIndex(false)} chapters={SCREENS} screen={screen} go={goI} />
    </ModelProvider>
  )
}

function Pager({ screen, go }: { screen: number; go: (i: number) => void }) {
  const prev = SCREENS[screen - 1]
  const next = SCREENS[screen + 1]
  const total = SCREENS.length
  return (
    <nav aria-label="Previous and next chapter" className="mt-28">
      {next ? (
        <button
          onClick={() => go(screen + 1)}
          className="spot spot-border group relative block w-full overflow-hidden rounded-[22px] border border-line bg-panel px-6 py-9 text-left sm:px-10"
        >
          {["top-3 left-3 border-t border-l", "top-3 right-3 border-t border-r", "bottom-3 left-3 border-b border-l", "bottom-3 right-3 border-b border-r"].map((c) => (
            <span key={c} aria-hidden className={`absolute size-4 border-white/25 ${c}`} />
          ))}
          <div className="flex items-start justify-between gap-6">
            <div>
              <div className="text-[0.8125rem] text-dim">
                Up next, chapter {screen + 2} of {total}
              </div>
              <div className="text-moon mt-3 font-display text-[2.2rem] leading-none sm:text-[3.4rem]">{next.title}</div>
              <p className="mt-4 max-w-[52ch] text-[0.9375rem] text-dim">{next.d}</p>
              <div className="mt-5 font-mono text-[0.875rem] text-accent">{next.f}</div>
            </div>
            <span className="grid size-12 shrink-0 place-items-center rounded-full border border-line transition-all duration-300 group-hover:translate-x-1 group-hover:border-accent group-hover:bg-accent group-hover:text-bg">
              <ArrowRight width={18} height={18} />
            </span>
          </div>
          <div className="mt-8 h-[2px] overflow-hidden rounded-full bg-line" aria-hidden>
            <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${((screen + 1) / total) * 100}%` }} />
          </div>
        </button>
      ) : (
        <button onClick={() => go(0)} className="spot spot-border block w-full rounded-[22px] border border-line bg-panel px-6 py-9 text-left sm:px-10">
          <div className="text-[0.8125rem] text-dim">That's the whole mission</div>
          <div className="text-moon mt-3 font-display text-[2.2rem] leading-none sm:text-[3.4rem]">Back to the start</div>
        </button>
      )}
      <div className="mt-4 flex items-center justify-between text-[0.8125rem] text-faint">
        {prev ? (
          <button onClick={() => go(screen - 1)} className="flex items-center gap-1.5 transition-colors hover:text-ink">
            <ArrowLeft width={12} height={12} /> {prev.title}
          </button>
        ) : (
          <span />
        )}
        <span className="hidden sm:inline">
          <kbd className="font-mono">[</kbd> and <kbd className="font-mono">]</kbd> move between chapters
        </span>
      </div>
    </nav>
  )
}
