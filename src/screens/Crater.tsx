import { useState } from "react"
import { LineChart, type Series } from "../components/charts"
import { Badge, Formula, Heading, PageHeader, Panel, Slider } from "../components/ui"
import { ModelSwitch, SlideTag } from "../components/viz"
import {
  CLASS,
  N_COLOR,
  NS,
  REPORT,
  curv,
  deg,
  fmt,
  height,
  rimJumps,
  slope,
  type N,
} from "../model"
import { useModel } from "../state"

const span = (a: number, b: number, k = 300) =>
  Array.from({ length: k + 1 }, (_, i) => a + ((b - a) * i) / k)

export function Crater() {
  const { n, x, set, reset, edited } = useModel()
  const [rho, setRho] = useState(150)
  const ext = x.R * 1.3

  // Cross-section −ext..ext so the bowl reads as a bowl, not half of one.
  const xs = span(-ext, ext, 400)
  const prof: Series[] = NS.map((k) => ({
    id: `h${k}`,
    color: N_COLOR[k],
    width: k === n ? 2.75 : 1.5,
    opacity: k === n ? 1 : 0.45,
    points: xs.map((v) => [v, height(Math.abs(v), k, x.R, x.d)]),
  }))
  const near = span(x.R * 0.7, x.R * 1.2, 300)
  const nearSeries = (f: typeof slope, scale = 1): Series[] =>
    NS.map((k) => ({
      id: `s${k}`,
      color: N_COLOR[k],
      width: k === n ? 2.5 : 1.25,
      opacity: k === n ? 1 : 0.4,
      // break the line at the rim so a jump shows as a jump
      points: [
        ...near.filter((v) => v < x.R).map((v) => [v, f(v, k, x.R, x.d) * scale] as [number, number]),
        [x.R - 1e-6, f(x.R - 1e-6, k, x.R, x.d) * scale] as [number, number],
        null,
        [x.R, 0] as [number, number],
        ...near.filter((v) => v > x.R).map((v) => [v, 0] as [number, number]),
      ],
    }))

  const h = height(rho, n, x.R, x.d)
  const t = slope(rho, n, x.R, x.d)
  const c = curv(rho, n, x.R, x.d)

  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="Modelling the crater"
        lede={
          <>
            A round crater of radius R and depth d, sitting in a flat plain. One number, n, controls
            how the bowl meets the plain at the rim. The size and depth stay the same, only the rim
            changes.
          </>
        }
      >
        <div className="flex flex-col items-end gap-3">
          <ModelSwitch />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title="Cross-section through the centre" meta="hover to scrub ρ">
          <LineChart
            label="Crater height against distance"
            series={prof}
            x={[-ext, ext]}
            y={[-x.d * 1.1, x.d * 0.15]}
            xLabel="x (m)"
            yLabel="h (m)"
            height={260}
            onX={(v) => setRho(Math.min(ext, Math.abs(v)))}
            refs={[
              { axis: "x", value: x.R, color: "var(--color-faint)", dash: true, label: "rim" },
              { axis: "x", value: -x.R, color: "var(--color-faint)", dash: true },
            ]}
            markers={[{ x: rho, y: h, color: N_COLOR[n], r: 5 }]}
          >
            {(sx, sy) => {
              // tangent line at the probe: the derivative made visible
              const L = 28
              const x1 = rho - L, x2 = rho + L
              return (
                <line
                  x1={sx(x1)}
                  y1={sy(h - t * L)}
                  x2={sx(x2)}
                  y2={sy(h + t * L)}
                  stroke="#fff"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              )
            }}
          </LineChart>
          <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <Slider label="Distance from centre ρ" value={rho} min={0} max={Math.round(ext)} step={0.5} onChange={setRho} format={(v) => `${fmt(v)} m`} />
            <dl className="tnum grid grid-cols-3 gap-4 font-mono text-sm">
              <div><dt className="font-sans text-xs text-dim">h(ρ)</dt><dd>{fmt(h)} m</dd></div>
              <div><dt className="font-sans text-xs text-dim">slope h′</dt><dd className={deg(t) > x.slopeDeg ? "text-red" : "text-teal"}>{fmt(deg(t))}°</dd></div>
              <div><dt className="font-sans text-xs text-dim">h″</dt><dd>{c.toExponential(2).replace("-", "−")}</dd></div>
            </dl>
          </div>
          <p className="mt-2 text-xs text-dim">
            The dashed white line is the tangent at ρ, its steepness is h′(ρ). n = 1 is a paraboloid,
            n = 2 and 3 have flatter floors and steeper walls.
          </p>
        </Panel>

        <div className="space-y-6 lg:col-span-4">
          <Panel title="The model">
            <Formula>{`h(ρ) = −d (1 − ρ²/R²)ⁿ   ρ ≤ R
h(ρ) = 0                ρ > R
ρ = √(x² + y²)`}</Formula>
            <div className="mt-4 space-y-4">
              <Slider label="Radius R" value={x.R} min={100} max={300} step={5} onChange={(v) => set("R", v)} format={(v) => `${v} m`} />
              <Slider label="Depth d" value={x.d} min={10} max={80} step={1} onChange={(v) => set("d", v)} format={(v) => `${v} m`} />
            </div>
            {edited && (
              <button onClick={reset} className="mt-3 text-xs text-accent underline underline-offset-4">
                Reset to report values (R = {REPORT.R} m, d = {REPORT.d} m)
              </button>
            )}
          </Panel>
          <Panel title="What n controls">
            <ul className="space-y-2.5 text-[0.8125rem]">
              {NS.map((k) => (
                <li key={k} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: N_COLOR[k] }} />
                  <span>
                    <span className="font-medium">{CLASS[k]}, n = {k}</span>
                    <span className="block text-dim">
                      {k === 1 && "Corner at the rim: the slope jumps."}
                      {k === 2 && "Smooth slope, but the curvature jumps."}
                      {k === 3 && "Slope and curvature both join smoothly."}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <section className="mt-12">
        <Heading aside={<SlideTag>Slide 6</SlideTag>}>C⁰, C¹, C²: zoom into the rim</Heading>
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Slope h′(ρ) near the rim">
            <LineChart label="Slope near the rim" series={nearSeries(slope)} x={[near[0], near[near.length - 1]]} y={[0, Math.max(0.45, (2 * x.d) / x.R + 0.05)]} xLabel="ρ (m)" yLabel="tan θ" height={190} refs={[{ axis: "x", value: x.R, color: "var(--color-faint)", dash: true, label: "rim" }]} yFmt={(v) => v.toFixed(1)} />
            <p className="mt-2 text-xs text-dim">n = 1 drops from {fmt((2 * x.d) / x.R, 2)} to 0 at the rim: a corner of {fmt(deg((2 * x.d) / x.R))}°.</p>
          </Panel>
          <Panel title="Curvature h″(ρ) near the rim">
            <LineChart label="Curvature near the rim" series={nearSeries(curv, 1000)} x={[near[0], near[near.length - 1]]} y={[-((8 * x.d) / (x.R * x.R)) * 1200, ((6 * x.d) / (x.R * x.R)) * 1000]} xLabel="ρ (m)" yLabel="h″ × 10⁻³" height={190} refs={[{ axis: "x", value: x.R, color: "var(--color-faint)", dash: true, label: "rim" }]} yFmt={(v) => v.toFixed(0)} />
            <p className="mt-2 text-xs text-dim">n = 2 jumps from −{fmt((8 * x.d) / (x.R * x.R), 3)} to 0. Only n = 3 arrives at 0.</p>
          </Panel>
          <Panel title="What jumps at ρ = R" flush>
            <table className="w-full text-[0.8125rem]">
              <thead className="text-left text-xs text-dim">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 font-normal">n</th>
                  <th className="px-2 py-2 text-right font-normal">Δ slope</th>
                  <th className="px-2 py-2 text-right font-normal">Δ curv.</th>
                  <th className="px-4 py-2 text-right font-normal">Class</th>
                </tr>
              </thead>
              <tbody className="tnum font-mono">
                {NS.map((k: N) => {
                  const j = rimJumps(k, x.R, x.d)
                  const z = (v: number) => (v < 1e-9 ? "0" : v < 0.05 ? v.toFixed(3) : v.toFixed(1))
                  return (
                    <tr key={k} className={`border-b border-line last:border-0 ${k === n ? "bg-raised" : ""}`}>
                      <td className="px-4 py-2.5">{k}</td>
                      <td className={`px-2 py-2.5 text-right ${j.slope > 1e-9 ? "text-red" : ""}`}>{z(j.slope)}</td>
                      <td className={`px-2 py-2.5 text-right ${j.curv > 1e-9 ? "text-amber" : ""}`}>{z(j.curv)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge tone={k === 1 ? "unsafe" : k === 2 ? "caution" : "safe"}>
                          {k === 1 ? "C⁰ only" : CLASS[k]}
                        </Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="px-4 py-3 text-xs leading-relaxed text-dim">
              Why it matters: the lander's legs cover an area, not a point. Slope decides whether it
              can stand, curvature says how fast that slope changes under the footprint.
            </p>
          </Panel>
        </div>
      </section>
    </div>
  )
}
