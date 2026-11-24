import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowRight } from "../components/icons"
import { Badge } from "../components/ui"
import { RadialBands } from "../components/viz"
import { LimitDial, RimMorph } from "../landing/Widgets"
import { CLASS, N_COLOR, NS, analyse, fmt, type N } from "../model"
import { useAnalysis, useModel } from "../state"

const DescentHero = lazy(() => import("../landing/DescentHero"))

/** Adds data-in once the element scrolls into view; CSS (.reveal) does the rest. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.setAttribute("data-in", "")
          io.disconnect()
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -5% 0px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return ref
}

function Section({ no, eyebrow, title, aside, children }: { no: string; eyebrow: string; title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const ref = useReveal<HTMLElement>()
  return (
    <section ref={ref} className="reveal border-t border-line pt-8">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="font-mono text-[0.75rem] text-faint">{no}</div>
          <h2 className="mt-3 font-display text-[1.872rem] leading-[0.98] tracking-[-0.015em] text-balance sm:text-[2.592rem]">{title}</h2>
        </div>
        {aside && <div className="text-[0.9375rem] leading-relaxed text-dim lg:col-span-4 lg:col-start-9 lg:self-end">{aside}</div>}
      </div>
      <div className="mt-10">{children}</div>
    </section>
  )
}

/** The cinematic hero is rendered full-bleed by the app shell. */
export function OverviewHero() {
  const { go } = useModel()
  return (
    <Suspense fallback={<div className="h-[100svh] bg-[radial-gradient(circle_at_70%_45%,#2a2c33,#030409_45%)]" />}>
      <DescentHero onPlay={() => go("play")} onLearn={() => go("crater")} />
    </Suspense>
  )
}

const CHAPTERS = [
  { slug: "crater", t: "Crater model", s: "4–6", f: "h = −d(1 − ρ²/R²)ⁿ", d: "Build the surface, see C⁰ / C¹ / C² at the rim." },
  { slug: "slope", t: "Slope and safe zones", s: "7–9", f: "tan θ = |∇h|", d: "Drag a landing circle over the slope map." },
  { slug: "sites", t: "Sites and reach", s: "10–11, 17", f: "D ≤ a_y tan30° T²/4", d: "Why the C² floor is out of reach." },
  { slug: "integrals", t: "Integrals", s: "12", f: "∭ dV, ∬ dA, ∫ ds", d: "Volume, area, pad soil and rover work." },
  { slug: "descent", t: "Descent and fuel", s: "13–16, 19, 23", f: "ṁ = −(a/c) m", d: "Free fall, braking, diversion, Euler." },
  { slug: "decision", t: "Decision and rover", s: "18, 20–22", f: "A vs B", d: "The lander wants B. The rover needs A." },
  { slug: "3d", t: "3D crater", s: "Fig. 2", f: "r(ρ, φ)", d: "Orbit the surface, replay the landing." },
  { slug: "play", t: "Fly the mission", s: "game", f: "you", d: "Land it yourself, then drive for ice." },
]

export function Overview() {
  const { x, go } = useModel()
  const a2 = useAnalysis(2)
  const A = a2.sites.find((s) => s.key === "floor")
  const B = a2.sites.find((s) => s.key === "wall")
  const [hl, setHl] = useState<N | undefined>()
  const answer = useReveal<HTMLDivElement>()

  return (
    <div className="space-y-32">
      <div ref={answer} className="reveal">
        <p className="mt-0 max-w-[22ch] font-display text-[1.872rem] leading-[1.02] tracking-[-0.015em] sm:text-[3.06rem]">
          Land on the floor. <span className="text-dim">Not because it's cheaper, but because the rover can leave.</span>
        </p>
        <div className="mt-12 grid grid-cols-2 border-t border-line sm:grid-cols-4">
          {[
            { v: A ? fmt(A.D) : "–", u: "m", l: "Diversion to Site A" },
            { v: A ? fmt(A.psi) : "–", u: "°", l: `Thrust tilt, limit ${x.tiltDeg}°` },
            { v: A ? fmt(A.fuel, 2) : "–", u: "kg", l: `Fuel, budget ${x.fuelKg} kg` },
            { v: A ? fmt(A.rover.maxDeg) : "–", u: "°", l: `Rover route, limit ${x.roverDeg}°` },
          ].map((s, i) => (
            <div key={i} className={`border-b border-line py-6 pr-4 ${i % 2 ? "border-l border-line pl-6" : ""} ${i === 2 ? "sm:border-l sm:pl-6" : ""}`}>
              <div className="tnum font-display text-[2.16rem] leading-none sm:text-[2.7rem]">
                {s.v}
                <span className="ml-1 font-sans text-base text-dim">{s.u}</span>
              </div>
              <div className="mt-3 text-[0.8125rem] text-dim">{s.l}</div>
            </div>
          ))}
        </div>
        {A && B && (
          <p className="mt-6 max-w-[62ch] text-[0.9375rem] leading-relaxed text-dim">
            Site B on the upper wall saves {fmt(A.fuel - B.fuel, 1)} kg and {fmt(A.psi - B.psi)}° of tilt, but its rover
            route crosses a {fmt(B.rover.maxDeg)}° slope and costs {fmt(B.rover.Wf / A.rover.Wf)}× the friction work.
          </p>
        )}
      </div>

      <Section
        no="01"
        eyebrow="drag the rim"
        title={<>One exponent, <span className="text-dim">three craters.</span></>}
        aside="Same radius, same depth. Only n changes how the bowl meets the plain, and with it where the ground is flat enough to land. Green passes the 10° test."
      >
        <RimMorph />
      </Section>

      <Section
        no="02"
        eyebrow="spin the rule"
        title={<>How strict is <span className="text-dim">ten degrees?</span></>}
        aside="The slope limit decides where the safe ground ends. Turn the dial and the C¹ crater's safe floor, Site A and Site B move with it."
      >
        <LimitDial />
      </Section>

      <Section
        no="03"
        eyebrow="key result"
        title={<>Smoother rim, <span className="text-dim">smaller floor.</span></>}
        aside="The C² crater is the smoothest, yet its safe floor shrinks so much that the floor site needs 30.8° of tilt. The engine stops at 30°."
      >
        <div className="flex flex-wrap gap-2 pb-4" role="group" aria-label="Highlight a model">
          {NS.map((n) => {
            const a = analyse(n, x)
            const floor = a.sites.find((s) => s.key === "floor")
            return (
              <button
                key={n}
                onMouseEnter={() => setHl(n)}
                onMouseLeave={() => setHl(undefined)}
                onFocus={() => setHl(n)}
                onBlur={() => setHl(undefined)}
                className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs hover:bg-raised"
              >
                <span className="size-2 rounded-full" style={{ background: N_COLOR[n] }} />
                {CLASS[n]}
                {floor ? floor.reachable ? <Badge tone="safe">floor reachable</Badge> : <Badge tone="unsafe">floor out of reach</Badge> : <Badge tone="safe">aim safe</Badge>}
              </button>
            )
          })}
        </div>
        <RadialBands x={x} highlight={hl} />
      </Section>

      <Section no="04" eyebrow="chapters" title={<>The whole argument, <span className="text-dim">in order.</span></>} aside="Each chapter is one or two slides of the deck, made interactive. Press ⌘K anywhere to jump.">
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.slug}>
              <button onClick={() => go(c.slug)} className="group grid w-full grid-cols-[2.5rem_1fr_auto] items-baseline gap-4 border-b border-line py-5 text-left sm:grid-cols-[3rem_1.2fr_1fr_8rem_1.5rem]">
                <span className="font-mono text-xs text-faint transition-colors group-hover:text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-display text-[1.47rem] leading-none transition-transform duration-300 group-hover:translate-x-1.5 sm:text-[1.89rem]">{c.t}</span>
                <span className="hidden text-[0.875rem] text-dim sm:block">{c.d}</span>
                <span className="hidden font-mono text-xs text-accent opacity-0 transition-opacity group-hover:opacity-100 sm:block">{c.f}</span>
                <span className="font-mono text-[0.6875rem] text-faint sm:hidden">{c.s}</span>
                <ArrowRight width={16} height={16} className="hidden text-faint transition-all group-hover:translate-x-1 group-hover:text-ink sm:block" />
              </button>
            </li>
          ))}
        </ol>
      </Section>

      <Cta onClick={() => go("play")} />
    </div>
  )
}

function Cta({ onClick }: { onClick: () => void }) {
  const ref = useReveal<HTMLButtonElement>()
  return (
    <button ref={ref} onClick={onClick} className="reveal spot group relative block w-full overflow-hidden rounded-[24px] border border-line bg-panel px-6 pt-16 pb-48 text-left sm:px-14">
      <div
        className="pointer-events-none absolute top-[60%] left-1/2 aspect-square w-[150%] -translate-x-1/2 rounded-full bg-cover bg-center shadow-[0_-1px_0_rgba(255,255,255,0.25),0_-40px_140px_rgba(170,190,255,0.22)] transition-transform duration-700 group-hover:-translate-y-6"
        style={{
          backgroundImage: `radial-gradient(ellipse at 50% 0%, rgba(6,8,14,0) 0%, rgba(6,8,14,0.55) 18%, rgba(6,8,14,0.95) 40%), url(${import.meta.env.BASE_URL}textures/moon_color_2k.jpg)`,
        }}
      />
      <div className="relative">
        <div className="mt-0 font-display text-[2.448rem] leading-[0.92] sm:text-[3.96rem]">
          Your turn. <span className="text-dim">Land it.</span>
        </div>
        <p className="mt-5 max-w-[46ch] text-dim">
          Real lunar gravity, the report's fuel equation and its 10° landing test. Then drive the rover into the
          shadowed floor for ice.
        </p>
        <span className="mt-7 inline-flex items-center gap-3 rounded-full bg-ink py-3 pr-3.5 pl-6 font-medium text-bg transition-transform group-hover:scale-[1.04]">
          Play
          <span className="grid size-7 place-items-center rounded-full bg-bg text-ink">
            <ArrowRight width={14} height={14} />
          </span>
        </span>
      </div>
    </button>
  )
}
