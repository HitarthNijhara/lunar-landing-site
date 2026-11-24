import { useState } from "react"
import { LineChart } from "../components/charts"
import { Formula, Heading, PageHeader, Panel, Slider } from "../components/ui"
import { ModelSwitch } from "../components/viz"
import { CLASS, N_COLOR, NS, area, fmt, height, padCut, rover, slope, volume } from "../model"
import { useAnalysis, useModel } from "../state"
import { useWidth } from "../components/useSize"

export function Integrals() {
  const { n, x } = useModel()
  const a = useAnalysis()
  const floor = a.sites.find((s) => s.key === "floor")
  const wall = a.sites.find((s) => s.key === "wall")
  const [padRho, setPadRho] = useState(floor?.rho ?? 36.6)
  const [roverRho, setRoverRho] = useState(floor?.rho ?? 36.6)
  const cyl = Math.PI * x.R * x.R * x.d
  const ar = area(n, x.R, x.d)
  const sigma = slope(padRho, n, x.R, x.d)
  const rv = rover(roverRho, n, x)
  const quick = [
    floor && { l: n === 2 ? "Site A" : "Floor site", v: floor.rho },
    wall && { l: n === 2 ? "Site B" : wall.label, v: wall.rho },
  ].filter(Boolean) as { l: string; v: number }[]

  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="Integrals measure the costs"
        lede="A triple integral for the soil the crater removed, a double integral for its true area and for the soil needed to level a pad, and a line integral for the rover's trip and work."
      >
        <div className="flex flex-col items-end gap-3">
          <ModelSwitch />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Crater volume" meta="triple integral, cylindrical">
          <VolumeViz />
          <Formula className="mt-3">{`V = ∫₀²ᵖ ∫₀ᴿ ∫ₕ⁽ᵖ⁾⁰ ρ dz dρ dφ = πR²d / (n + 1)`}</Formula>
          <div className="mt-3 space-y-2">
            {NS.map((k) => {
              const v = volume(k, x.R, x.d)
              return (
                <div key={k} className="flex items-center gap-3 text-[0.8125rem]">
                  <span className="w-8 font-mono text-dim">{CLASS[k]}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(v / cyl) * 100}%`, background: N_COLOR[k], opacity: k === n ? 1 : 0.5 }} />
                  </div>
                  <span className="tnum w-28 text-right font-mono">{(v / 1e6).toFixed(2)} × 10⁶ m³</span>
                </div>
              )
            })}
          </div>
          <p className="mt-3 text-xs text-dim">
            Same radius, same depth, yet the volume halves from n = 1 to n = 3. For n = 1 (a
            paraboloid) it is exactly half the cylinder πR²d = {(cyl / 1e6).toFixed(2)} × 10⁶ m³.
          </p>
        </Panel>

        <Panel title="Surface area" meta="double integral, binomial series">
          <div className="tnum grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line font-mono">
            {[
              { l: "Flat πR²", v: ar.flat },
              { l: "Series (2 terms)", v: ar.series },
              { l: "Exact (numeric)", v: ar.exact },
            ].map((c) => (
              <div key={c.l} className="bg-panel p-3">
                <div className="font-sans text-xs text-dim">{c.l}</div>
                <div className="mt-1 text-lg">{(c.v / 1e5).toFixed(3)}</div>
                <div className="text-xs text-dim">× 10⁵ m²</div>
              </div>
            ))}
          </div>
          <Formula className="mt-3">{`A = ∬ √(1 + h′²) dA ≈ πR² + π ∫₀ᴿ ρ h′² dρ
√(1 + u) ≈ 1 + u/2   (u = h′² small)`}</Formula>
          <div className="mt-3 text-[0.8125rem]">
            The curved crater is only{" "}
            <span className="font-mono text-accent">{(((ar.exact - ar.flat) / ar.flat) * 100).toFixed(1)}%</span>{" "}
            larger than its flat footprint. The series is off by{" "}
            {(Math.abs(ar.series - ar.exact) / ar.exact * 100).toFixed(2)}%, because the slopes are gentle.
          </div>
        </Panel>

        <Panel title="Levelling a landing pad" meta="double integral">
          <div className="flex flex-wrap gap-2 pb-3">
            {quick.map((q) => (
              <button key={q.l} onClick={() => setPadRho(q.v)} className={`rounded-md border px-2.5 py-1 text-xs ${Math.abs(padRho - q.v) < 0.05 ? "border-accent text-accent" : "border-line text-dim hover:text-ink"}`}>
                {q.l}, ρ = {fmt(q.v)}
              </button>
            ))}
          </div>
          <PadViz sigma={sigma} rL={x.rL} />
          <Slider label="Pad centre ρ" value={padRho} min={0} max={x.R} step={0.1} onChange={setPadRho} format={(v) => `${fmt(v)} m`} />
          <div className="mt-3 flex items-baseline justify-between">
            <Formula className="flex-1">{`V_cut = ∬₍ₓ>₀₎ σx dA = 2σr_L³/3 = ${fmt(padCut(1, x.rL))} σ`}</Formula>
          </div>
          <div className="tnum mt-3 flex gap-6 font-mono">
            <div><div className="font-sans text-xs text-dim">slope σ</div>{sigma.toFixed(4)}</div>
            <div><div className="font-sans text-xs text-dim">soil to cut</div><span className="text-xl text-accent">{fmt(padCut(sigma, x.rL), 0)}</span> m³</div>
          </div>
          {n === 2 && floor && wall && (
            <p className="mt-2 text-xs text-dim">
              Site A {fmt(padCut(slope(floor.rho, 2, x.R, x.d), x.rL), 0)} m³ against Site B{" "}
              {fmt(padCut(slope(wall.rho, 2, x.R, x.d), x.rL), 0)} m³: almost equal, so levelling does not decide.
            </p>
          )}
        </Panel>

        <Panel title="Rover path and work" meta="line integral">
          <div className="flex flex-wrap gap-2 pb-3">
            {quick.map((q) => (
              <button key={q.l} onClick={() => setRoverRho(q.v)} className={`rounded-md border px-2.5 py-1 text-xs ${Math.abs(roverRho - q.v) < 0.05 ? "border-accent text-accent" : "border-line text-dim hover:text-ink"}`}>
                {q.l}
              </button>
            ))}
          </div>
          <LineChart
            label="Rover route profile"
            series={[
              { id: "all", color: "var(--color-faint)", width: 1.25, points: Array.from({ length: 201 }, (_, i) => { const r = (i / 200) * x.R; return [r, height(r, n, x.R, x.d)] }) },
              { id: "route", color: rv.maxDeg > x.roverDeg ? "var(--color-red)" : "var(--color-teal)", width: 3, points: Array.from({ length: 101 }, (_, i) => { const r = (i / 100) * roverRho; return [r, height(r, n, x.R, x.d)] }) },
            ]}
            x={[0, x.R]}
            y={[-x.d * 1.05, 2]}
            xLabel="ρ (m)"
            yLabel="h (m)"
            height={170}
            onX={setRoverRho}
            markers={[{ x: roverRho, y: height(roverRho, n, x.R, x.d), color: "#fff", label: "start" }, { x: 0, y: -x.d, color: "var(--color-violet)", label: "centre" }]}
          />
          <Formula className="mt-3">{`L = ∫ √(1 + h′²) dρ      W_f = ∫ μ m g cos θ ds = μ m g ρₑ`}</Formula>
          <div className="tnum mt-3 grid grid-cols-2 gap-3 font-mono text-sm sm:grid-cols-4">
            <div><div className="font-sans text-xs text-dim">path L</div>{fmt(rv.L)} m</div>
            <div><div className="font-sans text-xs text-dim">friction W_f</div>{fmt(rv.Wf, 0)} J</div>
            <div><div className="font-sans text-xs text-dim">gravity W_g</div>{fmt(rv.Wg, 0)} J</div>
            <div><div className="font-sans text-xs text-dim">max slope</div><span className={rv.maxDeg > x.roverDeg ? "text-red" : "text-teal"}>{fmt(rv.maxDeg)}°</span></div>
          </div>
          <p className="mt-2 text-xs text-dim">
            The cos θ in the friction force cancels the 1/cos θ in ds, so friction work only depends on
            horizontal distance. Gravity is conservative: it only cares about the {fmt(rv.drop)} m drop.
          </p>
        </Panel>
      </div>
    </div>
  )
}

function VolumeViz() {
  const { n, x } = useModel()
  const [ref, W] = useWidth<HTMLDivElement>(420)
  const H = 130
  const pad = 12
  const sx = (r: number) => W / 2 + (r / x.R) * (W / 2 - pad)
  const sy = (h: number) => 16 + (-h / x.d) * (H - 32)
  const rs = Array.from({ length: 121 }, (_, i) => -x.R + (i / 120) * 2 * x.R)
  const bowl = (k: 1 | 2 | 3) => rs.map((r, i) => `${i ? "L" : "M"}${sx(r).toFixed(1)},${sy(height(Math.abs(r), k, x.R, x.d)).toFixed(1)}`).join("")
  return (
    <div ref={ref}>
      <svg width={W} height={H} role="img" aria-label="Crater volume against the enclosing cylinder" className="block">
        <rect x={sx(-x.R)} y={sy(0)} width={sx(x.R) - sx(-x.R)} height={sy(-x.d) - sy(0)} fill="none" stroke="var(--color-faint)" strokeDasharray="4 3" />
        <path d={`${bowl(n)}Z`} fill={N_COLOR[n]} fillOpacity=".25" stroke={N_COLOR[n]} strokeWidth="2" />
        {NS.filter((k) => k !== n).map((k) => (
          <path key={k} d={bowl(k)} fill="none" stroke={N_COLOR[k]} strokeOpacity=".35" />
        ))}
        <text x={sx(x.R) - 4} y={sy(-x.d) - 6} textAnchor="end" className="fill-dim font-mono text-[0.625rem]">cylinder πR²d</text>
        <text x={W / 2} y={sy(-x.d * 0.55)} textAnchor="middle" className="fill-ink font-mono text-sm">1/{n + 1} of it</text>
      </svg>
    </div>
  )
}

function PadViz({ sigma, rL }: { sigma: number; rL: number }) {
  const [ref, W] = useWidth<HTMLDivElement>(420)
  const H = 120
  const s = (W - 40) / (2 * rL * 1.4)
  const cx = W / 2
  const cy = H / 2
  // exaggerate the tilt so it is visible, but keep the drawing inside the box
  const ex = Math.min(4, (H / 2 - 14) / Math.max(1e-9, sigma * rL * 1.4 * s))
  const sl = sigma * ex
  const y = (xm: number) => cy - xm * sl * s
  return (
    <div ref={ref}>
      <svg width={W} height={H} role="img" aria-label="Cross-section of the landing pad" className="block">
        {/* fill wedge (downhill) and cut wedge (uphill) */}
        <path d={`M${cx},${cy} L${cx + rL * s},${cy} L${cx + rL * s},${y(rL)} Z`} fill="var(--color-amber)" fillOpacity=".35" />
        <path d={`M${cx},${cy} L${cx - rL * s},${cy} L${cx - rL * s},${y(-rL)} Z`} fill="var(--color-blue)" fillOpacity=".2" />
        <line x1={cx - rL * 1.4 * s} x2={cx + rL * 1.4 * s} y1={y(-rL * 1.4)} y2={y(rL * 1.4)} stroke="var(--color-ink)" strokeWidth="2" />
        <line x1={cx - rL * s} x2={cx + rL * s} y1={cy} y2={cy} stroke="var(--color-teal)" strokeWidth="3" />
        <text x={cx + rL * s * 0.6} y={y(rL * 0.6) - 8} className="fill-amber text-[0.6875rem]">cut</text>
        <text x={cx - rL * s * 0.9} y={cy - 6} className="fill-blue text-[0.6875rem]">fill</text>
        <text x={cx} y={H - 4} textAnchor="middle" className="fill-dim font-mono text-[0.625rem]">pad 2r_L = {2 * rL} m, height ×{ex.toFixed(1)}</text>
      </svg>
    </div>
  )
}
