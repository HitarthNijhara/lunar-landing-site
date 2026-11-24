import { useState } from "react"
import { Badge, Heading, PageHeader, Panel, Segmented } from "../components/ui"
import { useWidth } from "../components/useSize"
import { ModelSwitch, SlideTag, Transport, useClock } from "../components/viz"
import { CLASS, DEG, N_COLOR, NS, analyse, deg, fmt, height, padCut, slope } from "../model"
import { useAnalysis, useModel } from "../state"

export function Decision() {
  const { n, x } = useModel()
  const a = useAnalysis()
  const floor = a.sites.find((s) => s.key === "floor")
  const wall = a.sites.find((s) => s.key === "wall")
  const nameF = n === 2 ? "Site A" : "Floor"
  const nameW = n === 2 ? "Site B" : wall?.label ?? "Wall"

  const rows =
    floor && wall
      ? [
          { k: "Lander fuel", a: floor.fuel, b: wall.fuel, u: "kg", d: 2, who: "lander" },
          { k: "Thrust tilt", a: floor.psi, b: wall.psi, u: "°", d: 1, who: "lander" },
          { k: "Soil to level", a: padCut(slope(floor.rho, n, x.R, x.d), x.rL), b: padCut(slope(wall.rho, n, x.R, x.d), x.rL), u: "m³", d: 0, who: "pad" },
          { k: "Rover path", a: floor.rover.L, b: wall.rover.L, u: "m", d: 1, who: "rover" },
          { k: "Rover work", a: floor.rover.Wf, b: wall.rover.Wf, u: "J", d: 0, who: "rover" },
          { k: "Rover max slope", a: floor.rover.maxDeg, b: wall.rover.maxDeg, u: "°", d: 1, who: "rover" },
        ]
      : []

  const pick = (() => {
    const ok = a.sites.filter((s) => s.reachable && s.rover.maxDeg <= x.roverDeg)
    if (ok.length) return ok.sort((p, q) => p.rover.Wf - q.rover.Wf)[0]
    return a.sites.filter((s) => s.reachable).sort((p, q) => p.D - q.D)[0]
  })()

  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="Site A or Site B?"
        lede="The lander and the rover want different things. Put every cost side by side, then drive the rover out of each site and see which route it can actually climb."
      >
        <div className="flex flex-col items-end gap-3">
          <ModelSwitch />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7" title={`${nameF} against ${nameW} (${CLASS[n]})`} meta="larger value = 100, lower is better">
          {rows.length ? (
            <div className="space-y-3.5 pt-2">
              {rows.map((r) => {
                const m = Math.max(r.a, r.b) || 1
                return (
                  <div key={r.k}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-dim">{r.k}</span>
                      <span className="text-faint">{r.who}</span>
                    </div>
                    {[
                      { l: nameF, v: r.a, c: "var(--color-accent)" },
                      { l: nameW, v: r.b, c: "#7a7671" },
                    ].map((b) => (
                      <div key={b.l} className="flex items-center gap-2 py-0.5">
                        <span className="w-16 shrink-0 text-[0.6875rem] text-dim">{b.l}</span>
                        <div className="h-2.5 flex-1 rounded-full bg-line">
                          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(b.v / m) * 100}%`, background: b.c }} />
                        </div>
                        <span className="tnum w-24 shrink-0 text-right font-mono text-[0.75rem]">
                          {fmt(b.v, r.d)} {r.u}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="py-6 text-sm text-dim">With these limits there is only one candidate, so there is nothing to compare.</p>
          )}
        </Panel>

        <div className="lg:col-span-5">
          <div className="h-full rounded-card border border-accent/40 bg-accent/[0.04] p-5">
                        <div className="mt-1 text-[1.75rem] font-semibold">
              {pick ? (n === 2 ? (pick.key === "floor" ? "Site A" : pick.key === "wall" ? "Site B" : "Aim point") : `${pick.label} site`) : "No safe site"}
            </div>
            {floor && wall && n === 2 && (
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-pretty">
                Site B saves <span className="font-mono">{fmt(floor.fuel - wall.fuel, 1)} kg</span> of fuel and{" "}
                {fmt(floor.psi - wall.psi)}° of tilt, but its rover route reaches{" "}
                <span className="font-mono text-red">{fmt(wall.rover.maxDeg)}°</span> (limit {x.roverDeg}°) and needs{" "}
                {fmt(wall.rover.Wf / floor.rover.Wf)}× the energy. The science target, possible ice in the shadowed floor,
                is where Site A already is.
              </p>
            )}
            {n !== 2 && (
              <p className="mt-3 text-[0.875rem] text-dim">
                The report makes its Site A / B decision for the C¹ model. Switch to n = 2 for that
                comparison. Here the rule is: reachable, then a rover route under {x.roverDeg}°, then the
                least rover work.
              </p>
            )}
            <ul className="mt-4 space-y-1.5 text-xs">
              {a.sites.map((s) => (
                <li key={s.key} className="flex items-center justify-between gap-2">
                  <span className="text-dim">{n === 2 && s.key !== "aim" ? (s.key === "floor" ? "Site A" : "Site B") : s.label}</span>
                  <span className="flex gap-1.5">
                    <Badge tone={s.reachable ? "safe" : "unsafe"}>{s.reachable ? "lander ok" : "unreachable"}</Badge>
                    <Badge tone={s.rover.maxDeg <= x.roverDeg ? "safe" : "unsafe"}>rover {fmt(s.rover.maxDeg)}°</Badge>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <RoverDrive />

      <section className="mt-12">
        <Heading aside={<SlideTag>Slide 22</SlideTag>}>Main finding: smoothness decides</Heading>
        <div className="grid gap-3 md:grid-cols-3">
          {NS.map((k) => {
            const ak = analyse(k, x)
            const f = ak.sites.find((s) => s.key === "floor")
            return (
              <div key={k} className={`rounded-card border bg-panel p-4 ${k === n ? "border-line" : "border-line/60"}`}>
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: N_COLOR[k] }} />
                  <span className="font-medium">{CLASS[k]}, n = {k}</span>
                </div>
                <div className="mt-2 text-xs text-dim">
                  Safe floor ρ ≤ {ak.z.unsafe ? fmt(ak.z.unsafe[0]) : "all"} m, steepest {fmt(ak.steep.deg)}°
                </div>
                <div className="mt-3">
                  {f ? (
                    <Badge tone={f.reachable ? "safe" : "unsafe"}>
                      floor {f.reachable ? "reachable" : "out of reach"}, D = {fmt(f.D)} m
                    </Badge>
                  ) : (
                    <Badge tone="safe">aim point already safe</Badge>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-4 max-w-[70ch] text-[0.9375rem] text-pretty">
          The smoothest crater (C²) is not the safest. Its safe floor shrinks to ρ ≤{" "}
          {fmt(analyse(3, x).z.unsafe?.[0] ?? 0)} m, so reaching the floor needs{" "}
          {fmt(analyse(3, x).sites.find((s) => s.key === "floor")?.psi ?? 0)}° of tilt (limit {x.tiltDeg}°).
        </p>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------

function RoverDrive() {
  const { n, x } = useModel()
  const a = useAnalysis()
  const choices = a.sites.filter((s) => s.rho > 0.5)
  const [key, setKey] = useState<string>(choices[0]?.key ?? "floor")
  const site = choices.find((s) => s.key === key) ?? choices[0]
  const rhoE = site?.rho ?? 0
  const dur = Math.max(3, rhoE / 30) // seconds of animation
  const clock = useClock(dur, 1)
  const f = clock.t / dur
  const rho = rhoE * (1 - f)
  const sl = deg(slope(rho, n, x.R, x.d))
  const Wf = site ? site.rover.F * (rhoE - rho) : 0

  const [ref, W] = useWidth<HTMLDivElement>(700)
  const H = 260
  const maxR = Math.max(x.R + 20, rhoE + 10)
  const m = { l: 36, r: 12, t: 20, b: 28 }
  const hs = (W - m.l - m.r) / maxR
  const vs = Math.min(hs * 3, (H - m.t - m.b - 10) / x.d)
  const ex = Math.round((vs / hs) * 10) / 10 // vertical exaggeration actually drawn
  const sx = (r: number) => m.l + r * hs
  const sy = (h: number) => m.t + 10 - h * vs
  const N = 160
  const segs = Array.from({ length: N }, (_, i) => {
    const r0 = (i / N) * maxR
    const r1 = ((i + 1) / N) * maxR
    const s = deg(slope((r0 + r1) / 2, n, x.R, x.d))
    const on = r1 <= rhoE + 1e-6
    const c = !on ? "var(--color-line)" : s > x.roverDeg ? "var(--color-red)" : s > x.slopeDeg ? "var(--color-amber)" : "var(--color-teal)"
    return <line key={i} x1={sx(r0)} x2={sx(r1)} y1={sy(height(r0, n, x.R, x.d))} y2={sy(height(r1, n, x.R, x.d))} stroke={c} strokeWidth={on ? 4 : 2} strokeLinecap="round" />
  })
  // on screen the slope angle is exaggerated by the axis scale; rotate by the drawn angle
  const r2 = Math.max(0, rho - 1)
  const ang = Math.atan2(sy(height(rho, n, x.R, x.d)) - sy(height(r2, n, x.R, x.d)), sx(rho) - sx(r2)) / DEG

  return (
    <section className="mt-12">
      <Heading aside={<SlideTag>Slides 20–21</SlideTag>}>Which site can the rover leave?</Heading>
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <Segmented<string>
              label="Start the rover from"
              value={site?.key ?? key}
              onChange={(v) => {
                setKey(v)
                clock.reset()
              }}
              options={choices.map((s) => ({
                value: s.key,
                label: n === 2 && s.key !== "aim" ? (s.key === "floor" ? "Site A, floor" : "Site B, wall") : s.label,
              }))}
            />
            <span className="text-xs text-dim">route: straight to the crater centre</span>
          </div>
          <div ref={ref} className="mt-3">
            <svg width={W} height={H} role="img" aria-label="Rover route profile" className="block">
              {segs}
              <line x1={sx(0)} x2={sx(0)} y1={m.t - 10} y2={H - m.b} stroke="var(--color-violet)" strokeDasharray="3 3" />
              <text x={sx(0) + 4} y={m.t - 2} className="fill-violet text-[0.6875rem]">science target, crater centre</text>
              <line x1={sx(x.R)} x2={sx(x.R)} y1={sy(0) - 18} y2={sy(0) + 4} stroke="var(--color-faint)" strokeDasharray="2 3" />
              <text x={sx(x.R)} y={sy(0) - 22} textAnchor="middle" className="fill-faint text-[0.625rem]">rim</text>
              {site && (
                <g transform={`translate(${sx(rhoE)},${sy(height(rhoE, n, x.R, x.d))})`}>
                  <circle r="5" fill="#fff" />
                </g>
              )}
              <g transform={`translate(${sx(rho)},${sy(height(rho, n, x.R, x.d))}) rotate(${ang})`}>
                <rect x="-11" y="-13" width="22" height="9" rx="2" fill="#c9ced8" />
                <rect x="-4" y="-19" width="8" height="5" rx="1" fill="#1d2c5a" />
                <circle cx="-7" cy="-3" r="3.2" fill="#2a2f3a" stroke="#c9ced8" />
                <circle cx="7" cy="-3" r="3.2" fill="#2a2f3a" stroke="#c9ced8" />
              </g>
              {[0, 50, 100, 150, 200].filter((v) => v <= maxR).map((v) => (
                <text key={v} x={sx(v)} y={H - 8} textAnchor="middle" className="fill-dim font-mono text-[0.6875rem]">{v}</text>
              ))}
              <text x={W - m.r} y={m.t - 2} textAnchor="end" className="fill-faint text-[0.6875rem]">ρ (m), height ×{ex}</text>
            </svg>
          </div>
          <Transport clock={clock} dur={dur} label="Drive progress" />
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-dim">
            <span className="flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-teal" /> under {x.slopeDeg}°</span>
            <span className="flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-amber" /> {x.slopeDeg}–{x.roverDeg}°</span>
            <span className="flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-red" /> over the rover's {x.roverDeg}°</span>
          </div>
        </Panel>
        <Panel className="lg:col-span-4" title="On the route now">
          <dl className="tnum space-y-3 font-mono">
            <div>
              <dt className="font-sans text-xs text-dim">slope under the rover</dt>
              <dd className={`text-3xl ${sl > x.roverDeg ? "text-red" : "text-ink"}`}>{fmt(sl)}°</dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><dt className="font-sans text-xs text-dim">ρ</dt><dd>{fmt(rho)} m</dd></div>
              <div><dt className="font-sans text-xs text-dim">friction work</dt><dd>{fmt(Wf, 0)} J</dd></div>
            </div>
          </dl>
          {site && (
            <div className="mt-4 border-t border-line pt-3 text-[0.8125rem]">
              <div className="flex items-center justify-between">
                <span className="text-dim">Whole route</span>
                <Badge tone={site.rover.maxDeg <= x.roverDeg ? "safe" : "unsafe"}>
                  max {fmt(site.rover.maxDeg)}°
                </Badge>
              </div>
              <div className="tnum mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                <span>L = {fmt(site.rover.L)} m</span>
                <span>W_f = {fmt(site.rover.Wf, 0)} J</span>
              </div>
              <p className="mt-3 text-xs text-dim">
                W_f = μ m_r g ρₑ with μ = {x.mu}, m_r = {x.mr} kg, g = {x.g} m/s².
              </p>
            </div>
          )}
        </Panel>
      </div>
    </section>
  )
}
