import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ArrowRight, Mark } from "../components/icons"
import { ModelSwitch } from "../components/viz"
import { sfx, sound } from "../sound"
import { CLASS, N_COLOR, NS, fmt, type N } from "../model"
import { useAnalysis, useModel } from "../state"

export type Chapter = { slug: string; title: string; slides: string; f: string }

// ---------------------------------------------------------------------------------------------

export function ScrollRail() {
  const [p, setP] = useState(0)
  useEffect(() => {
    const on = () => {
      const h = document.documentElement.scrollHeight - innerHeight
      setP(h > 0 ? scrollY / h : 0)
    }
    on()
    addEventListener("scroll", on, { passive: true })
    addEventListener("resize", on)
    return () => {
      removeEventListener("scroll", on)
      removeEventListener("resize", on)
    }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px]" aria-hidden>
      <div className="h-full origin-left bg-accent" style={{ transform: `scaleX(${p})` }} />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------

function SoundToggle() {
  const [m, setM] = useState(sound.muted)
  useEffect(() => sound.subscribe(setM), [])
  return (
    <button
      onClick={() => sound.setMuted(!m)}
      aria-label={m ? "Turn sound on" : "Turn sound off"}
      aria-pressed={!m}
      className="group grid size-9 place-items-center rounded-full text-dim transition-colors hover:bg-white/[0.06] hover:text-ink"
    >
      <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
        {[0.45, 1, 0.7, 0.9].map((h, i) => (
          <span
            key={i}
            className={`w-[2px] rounded-full bg-current ${m ? "" : "animate-[eq_900ms_ease-in-out_infinite_alternate]"}`}
            style={{ height: m ? "2px" : `${h * 100}%`, animationDelay: `${i * 140}ms` }}
          />
        ))}
      </span>
    </button>
  )
}

export function TopNav({
  chapters,
  screen,
  go,
  onPalette,
  onIndex,
}: {
  chapters: Chapter[]
  screen: number
  go: (i: number) => void
  onPalette: () => void
  onIndex: () => void
}) {
  const [scrolled, setScrolled] = useState(false)
  const [peek, setPeek] = useState<number | null>(null)
  useEffect(() => {
    const on = () => setScrolled(scrollY > 24)
    on()
    addEventListener("scroll", on, { passive: true })
    return () => removeEventListener("scroll", on)
  }, [])
  const shown = peek ?? screen
  return (
    <header
      className={`sticky top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500 ${
        scrolled ? "border-b border-white/[0.06] bg-bg/70 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto grid h-16 max-w-[90rem] grid-cols-[1fr_auto] items-center gap-4 px-5 sm:px-8 md:grid-cols-[1fr_auto_1fr]">
        <button onClick={() => go(0)} className="group flex items-center gap-2.5 justify-self-start" aria-label="Home">
          <Mark className="text-ink transition-transform duration-500 group-hover:rotate-[-12deg] group-hover:scale-110" />
          <span className="flex items-baseline gap-1.5">
            <span className="font-display text-[0.875rem] font-semibold tracking-[0.24em] uppercase [font-variation-settings:'wdth'_125]">Lunar</span>
            <span className="font-mono text-[0.625rem] text-faint">G45</span>
          </span>
        </button>

        <nav aria-label="Chapters" className="hidden flex-col items-center gap-2 md:flex" onMouseLeave={() => setPeek(null)}>
          <span className="h-4 text-[0.8125rem] text-dim transition-opacity" key={shown}>
            <span className="text-ink">{chapters[shown].title}</span>
            <span className="ml-2 font-mono text-[0.6875rem] text-faint">
              {shown + 1}/{chapters.length}
            </span>
          </span>
          <ol className="flex items-center gap-1">
            {chapters.map((c, i) => (
              <li key={c.slug}>
                <button
                  onClick={() => go(i)}
                  onMouseEnter={() => {
                    setPeek(i)
                    sfx.hover()
                  }}
                  onFocus={() => setPeek(i)}
                  aria-label={c.title}
                  aria-current={i === screen ? "page" : undefined}
                  className="group block py-1.5"
                >
                  <span
                    className={`block h-[3px] rounded-full transition-all duration-300 ${
                      i === screen ? "w-8 bg-accent" : i < screen ? "w-4 bg-ink/45 group-hover:bg-ink" : "w-4 bg-white/15 group-hover:bg-ink/70"
                    }`}
                  />
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex items-center gap-1.5 justify-self-end">
          <SoundToggle />
          <button
            onClick={onPalette}
            aria-label="Search"
            className="hidden h-9 items-center gap-2 rounded-full px-3 text-[0.8125rem] text-dim transition-colors hover:bg-white/[0.06] hover:text-ink sm:flex"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <circle cx="7" cy="7" r="4.5" />
              <path d="m10.5 10.5 3 3" strokeLinecap="round" />
            </svg>
            <kbd className="font-mono text-[0.6875rem] text-faint">⌘K</kbd>
          </button>
          <button
            onClick={() => go(chapters.findIndex((x) => x.slug === "play"))}
            className="ml-1 rounded-full bg-ink px-4 py-2 text-[0.8125rem] font-medium text-bg transition-transform hover:scale-[1.04]"
          >
            Play
          </button>
          <button onClick={onIndex} aria-label="Open the chapter index" className="group grid size-9 place-items-center rounded-full hover:bg-white/[0.06]">
            <span className="flex flex-col gap-[4px]">
              <span className="block h-px w-4 bg-ink transition-transform group-hover:translate-x-0.5" />
              <span className="block h-px w-4 bg-ink transition-transform group-hover:-translate-x-0.5" />
            </span>
          </button>
        </div>
      </div>
    </header>
  )
}

// ---------------------------------------------------------------------------------------------
// Full-screen chapter index with the live model readout (what the old sidebar held).
// ---------------------------------------------------------------------------------------------

export function IndexMenu({
  open,
  close,
  chapters,
  screen,
  go,
}: {
  open: boolean
  close: () => void
  chapters: Chapter[]
  screen: number
  go: (i: number) => void
}) {
  const { n, x, edited, reset } = useModel()
  const a = useAnalysis()
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => e.key === "Escape" && close()
    addEventListener("keydown", on)
    document.body.style.overflow = "hidden"
    return () => {
      removeEventListener("keydown", on)
      document.body.style.overflow = ""
    }
  }, [open, close])
  if (!open) return null
  const h = hover ?? screen
  return (
    <div role="dialog" aria-modal aria-label="Chapter index" data-lenis-prevent className="fixed inset-0 z-[80] overflow-y-auto bg-bg/95 backdrop-blur-xl animate-[fade-in_250ms_var(--ease-out)]">
      <div className="mx-auto flex min-h-full max-w-[90rem] flex-col px-5 py-5 sm:px-8">
        <div className="flex items-center justify-between">
          <span className="text-[0.8125rem] text-dim">{chapters.length} chapters</span>
          <button onClick={close} className="rounded-full border border-line px-4 py-1.5 text-[0.8125rem] hover:border-ink/30">
            Close <span className="font-mono text-[0.625rem] text-faint">esc</span>
          </button>
        </div>
        <div className="mt-8 grid flex-1 gap-10 lg:grid-cols-12">
          <ol className="lg:col-span-8">
            {chapters.map((c, i) => (
              <li key={c.slug} style={{ animationDelay: `${i * 35}ms` }} className="animate-[rise_500ms_var(--ease-out)_both]">
                <button
                  onClick={() => {
                    go(i)
                    close()
                  }}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  className="group flex w-full items-baseline gap-4 border-b border-line py-2.5 text-left sm:gap-6"
                >
                  <span className="w-10 shrink-0 font-mono text-xs text-faint group-hover:text-accent">{String(i).padStart(2, "0")}</span>
                  <span className={`font-display text-[1.596rem] leading-tight transition-[color,transform] duration-300 group-hover:translate-x-2 sm:text-[1.872rem] ${i === screen ? "text-accent" : "text-ink"}`}>
                    {c.title}
                  </span>
                  <span className="ml-auto hidden shrink-0 font-mono text-[0.6875rem] text-faint sm:inline">{c.slides && (/^\d/.test(c.slides) ? `slides ${c.slides}` : c.slides)}</span>
                </button>
              </li>
            ))}
          </ol>
          <aside className="space-y-6 lg:col-span-4">
            <div className="spot spot-border rounded-card border border-line bg-panel p-5">
              <div className="text-[0.8125rem] text-dim">{chapters[h].title}</div>
              <div className="mt-3 font-mono text-[1.0625rem] text-ink">{chapters[h].f}</div>
            </div>
            <div className="spot spot-border rounded-card border border-line bg-panel p-5">
              <div className="flex items-baseline justify-between">
                <span className="text-[0.8125rem] text-dim">Live model</span>
                {edited ? (
                  <button onClick={reset} className="text-xs text-amber underline underline-offset-4">reset to report</button>
                ) : (
                  <span className="text-xs text-faint">report values</span>
                )}
              </div>
              <div className="mt-3">
                <ModelSwitch />
              </div>
              <dl className="tnum mt-4 grid grid-cols-[1fr_auto] gap-y-2 font-mono text-[0.8125rem]">
                <dt className="font-sans text-dim">Steepest wall</dt>
                <dd className="text-right">{fmt(a.steep.deg)}°</dd>
                <dt className="font-sans text-dim">Safe ground ρ</dt>
                <dd className="text-right">{a.z.unsafe ? `≤ ${fmt(a.z.unsafe[0])}, ≥ ${fmt(a.z.unsafe[1])} m` : "all"}</dd>
                <dt className="font-sans text-dim">Reach (tilt)</dt>
                <dd className="text-right">{fmt(a.lim.Dmax)} m</dd>
                {a.sites.map((s) => (
                  <div key={s.key} className="contents">
                    <dt className="font-sans text-dim">{n === 2 && s.key !== "aim" ? (s.key === "floor" ? "Site A" : "Site B") : s.label}</dt>
                    <dd className={`text-right ${s.reachable ? "text-teal" : "text-red"}`}>
                      {fmt(s.D)} m {s.reachable ? "✓" : "✕"}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-faint">
                R {x.R} m, d {x.d} m, slope {x.slopeDeg}°, tilt {x.tiltDeg}°, fuel {x.fuelKg} kg
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// ⌘K command palette.
// ---------------------------------------------------------------------------------------------

type Cmd = { id: string; label: string; hint: string; group: string; run: () => void; k?: string }

export function Palette({
  open,
  close,
  chapters,
  go,
}: {
  open: boolean
  close: () => void
  chapters: Chapter[]
  go: (i: number) => void
}) {
  const { setN, reset, set, x } = useModel()
  const [q, setQ] = useState("")
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const cmds: Cmd[] = useMemo(
    () => [
      ...chapters.map((c, i) => ({
        id: c.slug,
        label: c.title,
        hint: c.slides ? (/^\d/.test(c.slides) ? `slides ${c.slides}` : c.slides) : "",
        group: "Go to",
        run: () => go(i),
      })),
      ...NS.map((k) => ({
        id: `n${k}`,
        label: `Use the ${CLASS[k]} crater (n = ${k})`,
        hint: "model",
        group: "Model",
        k: `c${k - 1} n${k} n=${k} rim smoothness crater`,
        run: () => setN(k as N),
      })),
      { id: "s8", label: "Slope limit 8°", hint: `now ${x.slopeDeg}°`, group: "Model", run: () => set("slopeDeg", 8) },
      { id: "s11", label: "Slope limit 11° (C² floor returns)", hint: `now ${x.slopeDeg}°`, group: "Model", run: () => set("slopeDeg", 11) },
      { id: "reset", label: "Reset every value to the report", hint: "R 200, d 40, 10°", group: "Model", run: reset },
      { id: "top", label: "Back to top", hint: "", group: "View", run: () => scrollTo({ top: 0, behavior: "smooth" }) },
    ],
    [chapters, go, setN, reset, set, x.slopeDeg],
  )
  const list = cmds.filter((c) => (c.label + c.group + c.hint + (c.k ?? "") + c.id).toLowerCase().includes(q.toLowerCase().trim()))
  useEffect(() => {
    if (open) {
      setQ("")
      setSel(0)
      setTimeout(() => input.current?.focus(), 10)
    }
  }, [open])
  useEffect(() => setSel(0), [q])
  if (!open) return null
  const run = (c?: Cmd) => {
    if (!c) return
    c.run()
    close()
  }
  let lastGroup = ""
  return (
    <div className="fixed inset-0 z-[90] grid place-items-start bg-black/50 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={close}>
      <div
        role="dialog"
        aria-modal
        aria-label="Command palette"
        className="mx-auto w-full max-w-[36rem] overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_40px_100px_rgba(0,0,0,0.6)] animate-[rise_220ms_var(--ease-out)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setSel((s) => Math.min(list.length - 1, s + 1))
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              setSel((s) => Math.max(0, s - 1))
            } else if (e.key === "Enter") run(list[sel])
            else if (e.key === "Escape") close()
          }}
          placeholder="Jump to a chapter, switch the crater, reset…"
          className="w-full border-b border-line bg-transparent px-5 py-4 text-[0.9375rem] outline-none placeholder:text-faint"
        />
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox" data-lenis-prevent>
          {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-faint">No results.</li>}
          {list.map((c, i) => {
            const head = c.group !== lastGroup
            lastGroup = c.group
            return (
              <li key={c.id}>
                {head && <div className="px-3 pt-2 pb-1 text-[0.75rem] text-faint">{c.group}</div>}
                <button
                  role="option"
                  aria-selected={i === sel}
                  onMouseEnter={() => setSel(i)}
                  onClick={() => run(c)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[0.875rem] ${i === sel ? "bg-raised text-ink" : "text-dim"}`}
                >
                  <span className="flex items-center gap-2">
                    {c.id.startsWith("n") && c.group === "Model" && <span className="size-2 rounded-full" style={{ background: N_COLOR[+c.id[1] as N] }} />}
                    {c.label}
                  </span>
                  <span className="font-mono text-[0.6875rem] text-faint">{c.hint}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="flex gap-4 border-t border-line px-5 py-2.5 font-mono text-[0.625rem] text-faint">
          <span>↑↓ navigate</span>
          <span>↵ select</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  )
}

export function Footer({ go }: { go: (slug: string) => void }) {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto max-w-[90rem] px-5 py-14 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="text-moon font-display text-[2.52rem] leading-[0.9] sm:text-[3.6rem]">
              Group 45
            </div>
            <p className="mt-4 max-w-[40ch] text-[0.9375rem] text-dim">
              Safe landing site selection for a lunar lander. FM116 Advanced Calculus, Monsoon 2026, Plaksha University.
              Instructor: Dr. Suresh Kumar.
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 text-[0.875rem] lg:col-span-6">
            {[
              ["Hansika Mehra", "mathematical analysis"],
              ["Kanishka", "computational work"],
              ["Jahanvi Goyal", "mathematical modelling"],
              ["Hitarth Nijhara", "visualisation"],
              ["Jyothiradhitya Yadav Narala", "documentation"],
            ].map(([nme, r]) => (
              <li key={nme}>
                <div>{nme}</div>
                <div className="font-mono text-[0.6875rem] text-faint">{r}</div>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5 font-mono text-[0.6875rem] text-faint">
          <span>Moon and Earth imagery from NASA, public domain</span>
          <div className="flex gap-4">
            <button onClick={() => go("summary")} className="hover:text-ink">takeaways</button>
            <button onClick={() => go("play")} className="hover:text-ink">play</button>
            <button onClick={() => scrollTo({ top: 0, behavior: "smooth" })} className="hover:text-ink">back to top ↑</button>
          </div>
        </div>
      </div>
    </footer>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded bg-raised px-1.5 font-mono text-[0.625rem] text-ink">{children}</kbd>
}
