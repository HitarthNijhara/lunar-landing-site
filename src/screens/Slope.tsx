import { useState } from "react"
import { LineChart, type Series } from "../components/charts"
import { Badge, Formula, Heading, PageHeader, Panel, Slider } from "../components/ui"
import { ModelSwitch, SlideTag, TopView } from "../components/viz"
import { CLASS, DEG, N_COLOR, NS, curv, deg, fmt, slope } from "../model"
import { useAnalysis, useModel } from "../state"

export function Slope() {
  const { n, x, set } = useModel()
  const a = useAnalysis()
  const [alpha, setAlpha] = useState(0)
  const [rho, setRho] = useState(x.rho0)
  const lim = Math.tan(x.slopeDeg * DEG)
  const rlim = Math.tan(x.roverDeg * DEG)
  const ext = x.R * 1.1
  const rs = Array.from({ length: 401 }, (_, i) => (i / 400) * ext)
  const series: Series[] = NS.map((k) => ({
    id: `t${k}`,
    color: N_COLOR[k],
    width: k === n ? 2.75 : 1.5,
    opacity: k === n ? 1 : 0.4,
    points: [
      ...rs.filter((r) => r < x.R).map((r) => [r, slope(r, k, x.R, x.d)] as [number, number]),
      [x.R - 1e-6, slope(x.R - 1e-6, k, x.R, x.d)] as [number, number],
      null,
      [x.R, 0] as [number, number],
      [ext, 0] as [number, number],
    ],
  }))
  const curvLim = lim / (2 * x.rL)
  const cSeries: Series[] = NS.map((k) => ({
    id: `c${k}`,
    color: N_COLOR[k],
    width: k === n ? 2.5 : 1.25,
    opacity: k === n ? 1 : 0.4,
    points: rs.filter((r) => r <= x.R).map((r) => [r, Math.abs(curv(r, k, x.R, x.d)) * 1000]),
  }))
  const maxCurv = (k: 1 | 2 | 3) =>
    Math.max(...rs.filter((r) => r <= x.R).map((r) => Math.abs(curv(r, k, x.R, x.d))))

  const tAim = slope(x.rho0, n, x.R, x.d)
  const Du = tAim * Math.cos(alpha * DEG)
  const yMax = Math.max(0.45, a.steep.tan * 1.15)

  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="Where is the ground safe?"
        lede={
          <>
            The derivative turns the crater into a steepness map. Ground is safe where tan θ = |∇h|
            stays under tan {x.slopeDeg}° = {lim.toFixed(4)}, and the whole 10 m landing circle has
            to fit on safe ground, not just its centre.
          </>
        }
      >
        <div className="flex flex-col items-end gap-3">
          <ModelSwitch />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title={`Top view of the ${CLASS[n]} crater`} meta="drag the circle or use arrow keys">
          <TopView n={n} x={x} />
        </Panel>
        <div className="space-y-6 lg:col-span-4">
          <Panel title="Limits">
            <div className="space-y-4">
              <Slider label="Landing slope limit" value={x.slopeDeg} min={5} max={20} step={0.5} onChange={(v) => set("slopeDeg", v)} format={(v) => `${v}°`} hint="Report: 10°" />
              <Slider label="Landing circle radius r_L" value={x.rL} min={0} max={25} step={1} onChange={(v) => set("rL", v)} format={(v) => `${v} m`} hint="Report: 10 m" />
              <Slider label="Aim point ρ₀" value={x.rho0} min={0} max={240} step={1} onChange={(v) => set("rho0", v)} format={(v) => `${v} m`} hint="Report: 120 m" />
            </div>
          </Panel>
          <Panel title="Result">
            <dl className="tnum space-y-2 font-mono text-[0.8125rem]">
              <div className="flex justify-between"><dt className="font-sans text-dim">Steepest slope</dt><dd>{fmt(a.steep.deg)}° at {fmt(a.steep.rho)} m</dd></div>
              <div className="flex justify-between"><dt className="font-sans text-dim">At the aim point</dt><dd className={deg(tAim) > x.slopeDeg ? "text-red" : "text-teal"}>{fmt(deg(tAim))}°</dd></div>
              <div className="flex justify-between">
                <dt className="font-sans text-dim">Safe zones</dt>
                <dd>{a.z.unsafe ? `≤ ${fmt(a.z.unsafe[0])}, ≥ ${fmt(a.z.unsafe[1])} m` : "all ground"}</dd>
              </div>
              {a.sites.filter((s) => s.key !== "aim").map((s) => (
                <div key={s.key} className="flex justify-between">
                  <dt className="font-sans text-dim">{n === 2 ? (s.key === "floor" ? "Site A" : "Site B") : s.label} centre</dt>
                  <dd>ρ = {fmt(s.rho)} m</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3">
              {deg(tAim) > x.slopeDeg ? (
                <Badge tone="unsafe">Aim point unsafe: the lander must divert</Badge>
              ) : (
                <Badge tone="safe">Aim point is safe</Badge>
              )}
            </div>
          </Panel>
        </div>
      </div>

      <section className="mt-12">
        <Heading aside={<SlideTag>Slide 7</SlideTag>}>Steepness along any radius</Heading>
        <Panel>
          <div className="pt-3">
            <LineChart
              label="tan theta against distance"
              series={series}
              x={[0, ext]}
              y={[0, yMax]}
              xLabel="ρ (m)"
              yLabel="tan θ"
              height={260}
              yFmt={(v) => v.toFixed(1)}
              onX={setRho}
              refs={[
                { axis: "y", value: lim, color: "var(--color-teal)", dash: true, label: `landing ${x.slopeDeg}° (${lim.toFixed(3)})` },
                { axis: "y", value: rlim, color: "var(--color-violet)", dash: true, label: `rover ${x.roverDeg}°` },
                { axis: "x", value: x.rho0, color: "#fff", label: "aim" },
              ]}
              markers={[
                { x: a.steep.rho, y: a.steep.tan, color: N_COLOR[n], label: `${fmt(a.steep.deg)}°` },
                { x: rho, y: slope(rho, n, x.R, x.d), color: "#fff", hollow: true },
              ]}
            >
              {(sx, sy) =>
                a.z.unsafe && (
                  <rect x={sx(a.z.unsafe[0])} y={sy(yMax)} width={sx(a.z.unsafe[1]) - sx(a.z.unsafe[0])} height={sy(0) - sy(yMax)} fill="rgba(255,93,108,0.08)" />
                )
              }
            </LineChart>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-dim">
            <span>Red band: the {CLASS[n]} unsafe annulus. Hover the chart to read any ρ.</span>
            <span className="tnum font-mono text-ink">
              ρ = {fmt(rho)} m, tan θ = {slope(rho, n, x.R, x.d).toFixed(3)}, θ = {fmt(deg(slope(rho, n, x.R, x.d)))}°
            </span>
          </div>
          <Formula className="mt-3">{`tan θ = |∇h| = (2dn/R²) ρ (1 − ρ²/R²)ⁿ⁻¹      steepest at s* = 1/√(2n − 1)`}</Formula>
        </Panel>
      </section>

      <section className="mt-12 grid gap-6 lg:grid-cols-2">
        <div>
          <Heading aside={<SlideTag>Slide 9</SlideTag>}>Curvature check</Heading>
          <Panel>
            <div className="pt-3">
              <LineChart
                label="Absolute curvature against distance"
                series={cSeries}
                x={[0, x.R]}
                y={[0, Math.max(curvLim * 1000 * 1.25, 10)]}
                xLabel="ρ (m)"
                yLabel="|h″| × 10⁻³ m⁻¹"
                height={210}
                yFmt={(v) => v.toFixed(0)}
                refs={[{ axis: "y", value: curvLim * 1000, color: "var(--color-red)", dash: true, label: `limit ${curvLim.toFixed(4)}` }]}
              />
            </div>
            <Formula className="mt-3">{`|h″| · (2 r_L) ≤ tan ${x.slopeDeg}°   ⇒   |h″| ≤ ${curvLim.toFixed(4)} m⁻¹`}</Formula>
            <ul className="mt-3 space-y-1.5 text-[0.8125rem]">
              {NS.map((k) => {
                const m = maxCurv(k)
                return (
                  <li key={k} className="flex items-center justify-between gap-2">
                    <span className="text-dim">{CLASS[k]} max |h″|</span>
                    <span className="flex items-center gap-2 font-mono">
                      {m.toFixed(4)}
                      <Badge tone={m <= curvLim ? "safe" : "unsafe"}>{m <= curvLim ? "passes" : "fails"}</Badge>
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-3 text-xs text-dim">
              Curvature never stops us, slope decides. But C⁰ has a slope jump of{" "}
              {fmt((2 * x.d) / x.R, 1)} at the rim, so no landing circle may cross it.
            </p>
          </Panel>
        </div>

        <div>
          <Heading aside={<SlideTag>Slide 9</SlideTag>}>Directional slope at the aim point</Heading>
          <Panel>
            <div className="grid items-center gap-5 pt-3 sm:grid-cols-[auto_1fr]">
              <Compass alpha={alpha} grad={tAim} />
              <div className="space-y-4">
                <Slider label="Heading α from uphill" value={alpha} min={0} max={180} step={1} onChange={setAlpha} format={(v) => `${v}°`} />
                <div>
                  <div className="text-xs text-dim">D_u h = ∇h · u = |∇h| cos α</div>
                  <div className="tnum mt-1 font-mono text-2xl">{Du.toFixed(3).replace("-", "−")}</div>
                  <div className="text-xs text-dim">= {fmt(deg(Math.abs(Du)))}° {Du < -1e-6 ? "downhill" : Du > 1e-6 ? "uphill" : "along the contour"}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[0, 90, 180].map((v) => (
                    <button key={v} onClick={() => setAlpha(v)} className="rounded-md border border-line px-2 py-1 text-xs text-dim hover:text-ink">
                      {v === 0 ? "uphill" : v === 90 ? "contour" : "downhill"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-4 text-xs text-dim">
              At (ρ₀, 0) the gradient is ({tAim.toFixed(3)}, 0). Heading straight uphill meets the full
              slope, moving along the contour meets none.
            </p>
          </Panel>
        </div>
      </section>
    </div>
  )
}

function Compass({ alpha, grad }: { alpha: number; grad: number }) {
  const R = 72
  const a = alpha * DEG
  return (
    <svg width={R * 2 + 24} height={R * 2 + 24} viewBox={`${-R - 12} ${-R - 12} ${R * 2 + 24} ${R * 2 + 24}`} role="img" aria-label={`Heading ${alpha} degrees from uphill`}>
      {[0.33, 0.66, 1].map((k) => (
        <circle key={k} r={R * k} fill="none" stroke="var(--color-line)" />
      ))}
      <line x1={-R} x2={R} y1="0" y2="0" stroke="var(--color-line)" />
      <line y1={-R} y2={R} x1="0" x2="0" stroke="var(--color-line)" />
      <text x={R + 2} y="-4" className="fill-dim text-[0.625rem]" textAnchor="end">uphill</text>
      <text x="4" y={-R + 10} className="fill-dim text-[0.625rem]">contour</text>
      {/* gradient */}
      <line x1="0" y1="0" x2={R * 0.95} y2="0" stroke="var(--color-red)" strokeWidth="3" markerEnd="url(#ga)" />
      {/* direction u and its projection */}
      <line x1="0" y1="0" x2={R * 0.95 * Math.cos(a)} y2={-R * 0.95 * Math.sin(a)} stroke="var(--color-teal)" strokeWidth="2.5" markerEnd="url(#ua)" />
      <line x1={R * 0.95 * Math.cos(a)} y1={-R * 0.95 * Math.sin(a)} x2={R * 0.95 * Math.cos(a)} y2="0" stroke="#fff" strokeOpacity=".4" strokeDasharray="2 3" />
      <line x1="0" y1="0" x2={R * 0.95 * Math.cos(a)} y2="0" stroke="#fff" strokeWidth="5" strokeOpacity=".25" />
      <text x="4" y="14" className="fill-red font-mono text-[0.625rem]">∇h = {grad.toFixed(3)}</text>
      <defs>
        <marker id="ga" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" fill="var(--color-red)" /></marker>
        <marker id="ua" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" fill="var(--color-teal)" /></marker>
      </defs>
    </svg>
  )
}
