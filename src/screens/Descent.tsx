import { useState } from "react"
import { LineChart, type Series } from "../components/charts"
import { Badge, Formula, Heading, PageHeader, Panel, Segmented, Slider } from "../components/ui"
import { useWidth } from "../components/useSize"
import { SlideTag, Transport, useClock } from "../components/viz"
import {
  N_COLOR,
  analyse,
  descent,
  divert,
  euler,
  eulerFuel,
  fmt,
  freeFall,
  lateral,
  vertical,
  type Inputs,
} from "../model"
import { useModel } from "../state"

export function Descent() {
  const { x } = useModel()
  const ds = descent(x)
  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="The descent: ODEs for height, sideways motion and fuel"
        lede={
          <>
            The lander starts the final phase {x.H} m up, falling at {x.w0} m/s. Constant
            accelerations make every motion a quadratic in t, and the fuel follows a separable ODE.
            Press play.
          </>
        }
      >
        <span />
      </PageHeader>

      <Vertical x={x} ds={ds} />
      <Lateral x={x} />
      <EulerCheck x={x} />
      <Gravity x={x} />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------

function LanderGlyph({ tilt = 0, burn = true, crashed = false }: { tilt?: number; burn?: boolean; crashed?: boolean }) {
  return (
    <g transform={`rotate(${tilt})`}>
      {burn && !crashed && <path className="flame" d="M-4 9 L0 22 L4 9Z" fill="#ff7a45" />}
      <path d="M-9 8 L-13 14 M9 8 L13 14" stroke="#c9ced8" strokeWidth="1.6" />
      <rect x="-8" y="-4" width="16" height="12" rx="2" fill="#c79a3c" />
      <rect x="-5" y="-11" width="10" height="7" rx="2" fill="#c9ced8" />
      {crashed && <path d="M-14 -14 L14 14 M14 -14 L-14 14" stroke="var(--color-red)" strokeWidth="2.5" />}
    </g>
  )
}

function Vertical({ x, ds }: { x: Inputs; ds: ReturnType<typeof descent> }) {
  const clock = useClock(ds.T, 1)
  const t = clock.t
  const tf = Math.min(t, ds.tFree)
  const yFree = Math.max(0, freeFall(tf, x))
  const vFree = x.w0 + x.g * tf
  const yB = Math.max(0, vertical(t, x))
  const vB = x.w0 - ds.q * t
  const crashed = t >= ds.tFree
  const ts = Array.from({ length: 151 }, (_, i) => (i / 150) * ds.T)

  const Lane = ({ title, y, v, bad, burn, sub }: { title: string; y: number; v: number; bad?: boolean; burn: boolean; sub: string }) => {
    const H = 240
    const py = 18 + (1 - y / x.H) * (H - 50)
    return (
      <div className="flex-1">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[0.8125rem] font-medium">{title}</span>
          <span className="text-xs text-dim">{sub}</span>
        </div>
        <svg viewBox={`-60 0 120 ${H}`} className="h-[15rem] w-full rounded-lg bg-bg" role="img" aria-label={`${title}: height ${y.toFixed(0)} m`}>
          {[150, 100, 50].map((h) => (
            <g key={h}>
              <line x1="-60" x2="60" y1={18 + (1 - h / x.H) * (H - 50)} y2={18 + (1 - h / x.H) * (H - 50)} stroke="var(--color-line)" strokeDasharray="2 4" />
              <text x="-56" y={15 + (1 - h / x.H) * (H - 50)} className="fill-faint font-mono text-[7px]">{h} m</text>
            </g>
          ))}
          <rect x="-60" y={H - 32} width="120" height="32" fill="#1b2440" />
          <g transform={`translate(0,${py - 14})`}>
            <LanderGlyph burn={burn} crashed={bad && crashed} />
          </g>
          {bad && crashed && (
            <text x="0" y={H - 12} textAnchor="middle" className="fill-red font-mono text-[9px]">impact {fmt(ds.vImpact)} m/s</text>
          )}
          {!bad && t >= ds.T - 0.01 && (
            <text x="0" y={H - 12} textAnchor="middle" className="fill-teal font-mono text-[9px]">touchdown at 0 m/s</text>
          )}
        </svg>
        <div className="tnum mt-2 flex justify-between font-mono text-xs">
          <span>y {fmt(y)} m</span>
          <span className={bad && v > 5 ? "text-red" : ""}>v {fmt(v)} m/s ↓</span>
        </div>
      </div>
    )
  }

  return (
    <section>
      <Heading aside={<SlideTag>Slides 13–14</SlideTag>}>Free fall against braking</Heading>
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <div className="flex gap-4 pt-3">
            <Lane title="No braking" sub="y″ = −g" y={yFree} v={vFree} bad burn={false} />
            <Lane title="Braking q" sub={`q = ${ds.q.toFixed(3)} m/s²`} y={yB} v={vB} burn />
          </div>
          <div className="mt-4">
            <Transport clock={clock} dur={ds.T} />
          </div>
        </Panel>
        <Panel className="lg:col-span-5" title="Height against time">
          <LineChart
            label="Height against time"
            series={[
              { id: "ff", color: "var(--color-red)", points: ts.map((s) => (s <= ds.tFree ? [s, freeFall(s, x)] : null)) },
              { id: "br", color: "var(--color-teal)", width: 2.5, points: ts.map((s) => [s, vertical(s, x)]) },
            ]}
            x={[0, ds.T]}
            y={[0, x.H]}
            xLabel="t (s)"
            yLabel="y (m)"
            height={200}
            onX={clock.seek}
            refs={[{ axis: "x", value: t, color: "#fff" }]}
          />
          <Formula className="mt-3">{`soft landing: y(T) = 0 and v(T) = 0
q = w₀²/2H = ${ds.q.toFixed(3)} m/s²    T = w₀/q = ${fmt(ds.T, 0)} s
a_y = q + g = ${ds.ay.toFixed(3)} m/s²`}</Formula>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><div className="text-dim">no braking</div><div className="font-mono text-red">{fmt(ds.vImpact)} m/s at {ds.tFree.toFixed(2)} s</div></div>
            <div><div className="text-dim">braking</div><div className="font-mono text-teal">stops at {fmt(ds.T, 0)} s</div></div>
            <div><div className="text-dim">fuel</div><div className="font-mono">{fmt(divert(0, x).fuel, 2)} kg</div></div>
          </div>
        </Panel>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------

type Target = "none" | "B" | "A" | "C2" | "custom"

function Lateral({ x }: { x: Inputs }) {
  const ds = descent(x)
  const a2 = analyse(2, x)
  const a3 = analyse(3, x)
  const A = a2.sites.find((s) => s.key === "floor")
  const B = a2.sites.find((s) => s.key === "wall")
  const C2 = a3.sites.find((s) => s.key === "floor")
  const [target, setTarget] = useState<Target>("A")
  const [custom, setCustom] = useState(50)
  const Dof: Record<Target, number> = {
    none: 0,
    B: B?.D ?? 0,
    A: A?.D ?? 0,
    C2: C2?.D ?? 0,
    custom,
  }
  const D = Dof[target]
  const dv = divert(D, x)
  const clock = useClock(ds.T, 1)
  const t = clock.t
  const lx = lateral(t, D, ds.T)
  const ly = Math.max(0, vertical(t, x))
  const tiltNow = t < ds.T / 2 ? dv.psi : -dv.psi
  const fuelNow = x.m0 * (1 - Math.exp((-dv.a * t) / x.c))
  const lim = a2.lim
  const bad = D > lim.Dmax + 1e-9

  const [ref, W] = useWidth<HTMLDivElement>(600)
  const H = 300
  const maxX = 130
  const m = { l: 34, r: 14, t: 14, b: 30 }
  const sx = (v: number) => m.l + (v / maxX) * (W - m.l - m.r)
  const sy = (v: number) => m.t + (1 - v / x.H) * (H - m.t - m.b)
  const ts = Array.from({ length: 61 }, (_, i) => (i / 60) * ds.T)
  const path = (d: number) => ts.map((s, i) => `${i ? "L" : "M"}${sx(lateral(s, d, ds.T)).toFixed(1)},${sy(vertical(s, x)).toFixed(1)}`).join("")
  const trails: { k: Target; d: number; c: string; l: string }[] = [
    { k: "B", d: Dof.B, c: N_COLOR[2], l: `B ${fmt(Dof.B)} m` },
    { k: "A", d: Dof.A, c: "#9af5d2", l: `A ${fmt(Dof.A)} m` },
    { k: "C2", d: Dof.C2, c: "var(--color-red)", l: `C² floor ${fmt(Dof.C2)} m` },
  ]

  return (
    <section className="mt-12">
      <Heading aside={<SlideTag>Slides 15, 16, 19</SlideTag>}>Moving sideways: accelerate for T/2, brake for T/2</Heading>
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
            <Segmented<Target>
              label="Diversion target"
              value={target}
              onChange={(v) => {
                setTarget(v)
                clock.reset()
              }}
              options={[
                { value: "none", label: "None" },
                { value: "B", label: "Site B" },
                { value: "A", label: "Site A" },
                { value: "C2", label: "C² floor" },
                { value: "custom", label: "Custom" },
              ]}
            />
            {bad ? <Badge tone="unsafe">needs {fmt(dv.psi)}° tilt, over {x.tiltDeg}°</Badge> : <Badge tone="safe">reachable</Badge>}
          </div>
          {target === "custom" && (
            <div className="mt-3">
              <Slider label="Diversion D" value={custom} min={0} max={130} step={0.5} onChange={(v) => { setCustom(v); clock.reset() }} format={(v) => `${fmt(v)} m`} />
            </div>
          )}
          <div ref={ref} className="mt-3">
            <svg width={W} height={H} role="img" aria-label="Side view of the diversion" className="block">
              <rect x={sx(lim.Dmax)} y={m.t} width={sx(maxX) - sx(lim.Dmax)} height={H - m.t - m.b} fill="rgba(255,93,108,0.06)" />
              <line x1={sx(lim.Dmax)} x2={sx(lim.Dmax)} y1={m.t} y2={H - m.b} stroke="var(--color-blue)" strokeDasharray="4 3" />
              <text x={sx(lim.Dmax) - 4} y={m.t + 10} textAnchor="end" className="fill-blue font-mono text-[0.6875rem]">reach {fmt(lim.Dmax)} m</text>
              {trails.map((tr) => (
                <g key={tr.k} opacity={target === tr.k ? 1 : 0.35}>
                  <path d={path(tr.d)} fill="none" stroke={tr.c} strokeWidth={target === tr.k ? 2 : 1.25} strokeDasharray={tr.k === "C2" ? "5 4" : undefined} />
                  <text x={sx(tr.d)} y={H - m.b - 6} textAnchor="middle" fill={tr.c} className="font-mono text-[0.6875rem]">{tr.l}</text>
                </g>
              ))}
              {target === "custom" && <path d={path(custom)} fill="none" stroke="#fff" strokeWidth="2" />}
              <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} stroke="var(--color-faint)" />
              <line x1={sx(0)} x2={sx(0)} y1={m.t} y2={H - m.b} stroke="var(--color-line)" />
              {[0, 25, 50, 75, 100, 125].map((v) => (
                <text key={v} x={sx(v)} y={H - 10} textAnchor="middle" className="fill-dim font-mono text-[0.6875rem]">{v}</text>
              ))}
              {[0, 50, 100, 150].map((v) => (
                <text key={v} x={m.l - 6} y={sy(v) + 3} textAnchor="end" className="fill-dim font-mono text-[0.6875rem]">{v}</text>
              ))}
              <text x={W - m.r} y={H - 10} textAnchor="end" className="fill-faint text-[0.6875rem]" dy="-12">lateral x (m)</text>
              <g transform={`translate(${sx(lx)},${sy(ly) - 12}) scale(1.15)`}>
                <LanderGlyph tilt={tiltNow} burn={t < ds.T} />
              </g>
            </svg>
          </div>
          <Transport clock={clock} dur={ds.T} />
          <p className="mt-2 text-xs text-dim">
            x(t) = ½pt² for t ≤ T/2, then x(t) = D − ½p(T − t)², with p = 4D/T². The lander tilts one
            way to speed up, flips at {fmt(ds.T / 2)} s, and arrives with zero sideways speed.
          </p>
        </Panel>

        <div className="space-y-6 lg:col-span-4">
          <Panel title="Live gauges">
            <Gauge label="Thrust tilt ψ" value={Math.abs(tiltNow) * (t < ds.T ? 1 : 0)} max={45} limit={x.tiltDeg} unit="°" final={dv.psi} />
            <div className="h-4" />
            <Gauge label="Fuel used" value={fuelNow} max={Math.max(45, x.fuelKg + 5)} limit={x.fuelKg} unit="kg" final={dv.fuel} d={2} />
            <dl className="tnum mt-4 grid grid-cols-2 gap-y-1.5 border-t border-line pt-3 font-mono text-xs">
              <dt className="font-sans text-dim">sideways p</dt><dd className="text-right">{dv.p.toFixed(3)} m/s²</dd>
              <dt className="font-sans text-dim">thrust a</dt><dd className="text-right">{dv.a.toFixed(3)} m/s²</dd>
              <dt className="font-sans text-dim">aT/c</dt><dd className="text-right">{dv.k.toFixed(5)}</dd>
              <dt className="font-sans text-dim">share of mass</dt><dd className="text-right">{((dv.fuel / x.m0) * 100).toFixed(2)}%</dd>
            </dl>
          </Panel>
          <Panel title="The three equations">
            <Formula>{`D = pT²/4
tan ψ = p / a_y
fuel = m₀(1 − e^(−aT/c))`}</Formula>
            <p className="mt-2 text-xs text-dim">a = √(a_y² + p²) is the same in both halves, since flipping the sign of p does not change p².</p>
          </Panel>
        </div>
      </div>
    </section>
  )
}

function Gauge({ label, value, max, limit, unit, final, d = 1 }: { label: string; value: number; max: number; limit: number; unit: string; final: number; d?: number }) {
  const over = final > limit
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-dim">{label}</span>
        <span className="tnum font-mono">
          <span className="text-base text-ink">{fmt(value, d)}</span> {unit}
          <span className="text-dim">, final {fmt(final, d)}</span>
        </span>
      </div>
      <div className="relative mt-2 h-2.5 rounded-full bg-line">
        <div className={`absolute inset-y-0 left-0 rounded-full ${over ? "bg-red" : "bg-teal"}`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full border border-dashed border-dim" style={{ width: `${Math.min(100, (final / max) * 100)}%` }} />
        <div className="absolute -top-1 -bottom-1 w-0.5 bg-red" style={{ left: `${(limit / max) * 100}%` }} />
      </div>
      <div className="mt-1 text-right font-mono text-[0.6875rem] text-red" style={{ paddingRight: `${100 - (limit / max) * 100}%` }}>
        limit {limit}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------

function EulerCheck({ x }: { x: Inputs }) {
  const ds = descent(x)
  const [dt, setDt] = useState(5)
  const e = euler(dt, x)
  const ts = Array.from({ length: 151 }, (_, i) => (i / 150) * ds.T)
  const steps = [5, 3, 1, 0.5, 0.1]
  const series: Series[] = [
    { id: "ex", color: "var(--color-teal)", width: 2.5, points: ts.map((s) => [s, vertical(s, x)]) },
    { id: "eu", color: "var(--color-amber)", dots: true, points: e.pts },
  ]
  const fE = eulerFuel(dt, 0, x)
  const fX = divert(0, x).fuel
  return (
    <section className="mt-12">
      <Heading aside={<SlideTag>Slide 23</SlideTag>}>Checking with Euler's method</Heading>
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7" title="Exact against Euler">
          <LineChart label="Euler against exact height" series={series} x={[0, ds.T]} y={[Math.min(-60, e.yN - 10), x.H]} xLabel="t (s)" yLabel="y (m)" height={240} refs={[{ axis: "y", value: 0, color: "var(--color-faint)", label: "ground" }]} markers={[{ x: ds.T, y: e.yN, color: "var(--color-amber)", label: `${fmt(e.yN)} m` }]} />
          <div className="mt-3">
            <Slider label="Step size Δt" value={dt} min={0.1} max={5} step={0.1} onChange={setDt} format={(v) => `${v.toFixed(1)} s`} />
            <div className="mt-2 flex flex-wrap gap-2">
              {steps.map((s) => (
                <button key={s} onClick={() => setDt(s)} className={`rounded-md border px-2 py-1 font-mono text-xs ${Math.abs(dt - s) < 1e-9 ? "border-amber text-amber" : "border-line text-dim hover:text-ink"}`}>{s} s</button>
              ))}
            </div>
          </div>
        </Panel>
        <div className="space-y-6 lg:col-span-5">
          <Panel title="Error is proportional to Δt">
            <Formula>{`y_{k+1} = y_k + Δt · v_k
v_{k+1} = v_k + Δt · q
y_N = −½ w₀ Δt     (first order)`}</Formula>
            <div className="tnum mt-3 grid grid-cols-2 gap-3 font-mono">
              <div><div className="font-sans text-xs text-dim">Euler final height</div><span className="text-xl text-amber">{fmt(e.yN, 2)}</span> m</div>
              <div><div className="font-sans text-xs text-dim">−½ w₀ Δt</div><span className="text-xl">{fmt(-e.err, 2)}</span> m</div>
            </div>
            <p className="mt-2 text-xs text-dim">Halve the step, halve the error. That is what "first-order method" means.</p>
          </Panel>
          <Panel title="Fuel check">
            <div className="tnum grid grid-cols-3 gap-3 font-mono">
              <div><div className="font-sans text-xs text-dim">Euler</div>{fmt(fE, 2)} kg</div>
              <div><div className="font-sans text-xs text-dim">Exact</div>{fmt(fX, 2)} kg</div>
              <div><div className="font-sans text-xs text-dim">Gap</div><span className="text-teal">{(((fE - fX) / fX) * 100).toFixed(2)}%</span></div>
            </div>
            <p className="mt-2 text-xs text-dim">m_{"{k+1}"} = m_k(1 − aΔt/c). At Δt = 5 s the report gets 22.47 kg against 22.41 kg, 0.3% apart.</p>
          </Panel>
        </div>
      </div>
    </section>
  )
}

function Gravity({ x }: { x: Inputs }) {
  const bodies = [
    { k: "Moon", g: 1.62, c: "var(--color-teal)" },
    { k: "Mars", g: 3.71, c: "var(--color-amber)" },
    { k: "Earth", g: 9.81, c: "var(--color-blue)" },
  ]
  const vals = bodies.map((b) => ({ ...b, f: divert(0, { ...x, g: b.g }).fuel }))
  const max = Math.max(...vals.map((v) => v.f))
  return (
    <section className="mt-12">
      <Heading aside={<SlideTag>Report 4.14</SlideTag>}>Side note: gravity sets the price</Heading>
      <Panel>
        <div className="space-y-3 pt-3">
          {vals.map((v) => (
            <div key={v.k} className="flex items-center gap-3 text-[0.8125rem]">
              <span className="w-14 text-dim">{v.k}</span>
              <div className="h-3 flex-1 rounded-full bg-line">
                <div className="h-full rounded-full" style={{ width: `${(v.f / max) * 100}%`, background: v.c }} />
              </div>
              <span className="tnum w-28 text-right font-mono">{fmt(v.f, 1)} kg</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-dim">
          The same 150 m braked descent with no diversion and no atmosphere. Only g changes.
        </p>
      </Panel>
    </section>
  )
}
