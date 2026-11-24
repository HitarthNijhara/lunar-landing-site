import { useDeferredValue, useEffect, useRef, useState } from "react"
import { sfx } from "../sound"
import { TopView } from "../components/viz"
import { useWidth } from "../components/useSize"
import { DEG, REPORT, analyse, fmt, height, slope, zones, type N } from "../model"

// ---------------------------------------------------------------------------------------------
// Rim morph: n is continuous here. The class follows from the derivatives at the rim:
// n = 1 corner (C⁰); 1 < n ≤ 2 smooth slope but curvature jumps or blows up (C¹); n > 2 (C²).
// ---------------------------------------------------------------------------------------------

const classOf = (n: number) => (n <= 1.001 ? "C⁰" : n <= 2.001 ? "C¹" : "C²")

export function RimMorph() {
  const X = REPORT
  const [n, setN] = useState(2)
  const [auto, setAuto] = useState(true)
  const [ref, W] = useWidth<HTMLDivElement>(900)
  useEffect(() => {
    if (!auto) return
    let raf = 0
    const t0 = performance.now()
    const loop = (t: number) => {
      const k = ((t - t0) / 1000) * 0.35
      setN(2 + Math.sin(k) * 0.999)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [auto])

  const H = Math.min(340, Math.max(220, W * 0.32))
  const ext = 260
  const pad = 8
  const sx = (v: number) => pad + ((v + ext) / (2 * ext)) * (W - 2 * pad)
  const sy = (h: number) => 30 + (-h / X.d) * (H - 70)
  const lim = Math.tan(X.slopeDeg * DEG)
  const nn = n as N
  const pts: [number, number, boolean][] = []
  for (let i = 0; i <= 260; i++) {
    const v = -ext + (i / 260) * 2 * ext
    const r = Math.abs(v)
    const rim = n <= 1.001 && Math.abs(r - X.R) < 2
    pts.push([v, height(r, nn, X.R, X.d), slope(r, nn, X.R, X.d) <= lim && !rim])
  }
  const area = `M${sx(-ext)},${sy(0)} ` + pts.map(([v, h]) => `L${sx(v).toFixed(1)},${sy(h).toFixed(1)}`).join(" ") + ` L${sx(ext)},${sy(0)} Z`
  const z = zones(nn, X.R, X.d, X.slopeDeg)
  const st = n <= 1.001 ? { rho: X.R, tan: (2 * X.d) / X.R } : { rho: X.R / Math.sqrt(2 * n - 1), tan: slope(X.R / Math.sqrt(2 * n - 1), nn, X.R, X.d) }
  const floorSite = z.unsafe ? z.unsafe[0] - X.rL : null
  const D = floorSite !== null ? X.rho0 - floorSite : 0
  const reach = analyse(2, X).lim.Dmax
  const ok = D <= reach

  return (
    <div>
      <div ref={ref} className="relative">
        <svg width={W} height={H} role="img" aria-label={`Crater cross-section with n = ${n.toFixed(2)}`} className="block">
          <defs>
            <linearGradient id="bowl" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ece9e2" stopOpacity="0.10" />
              <stop offset="1" stopColor="#ece9e2" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line x1={0} x2={W} y1={sy(0)} y2={sy(0)} stroke="var(--color-line)" />
          <path d={area} fill="url(#bowl)" />
          {pts.slice(1).map(([v, h, safe], i) => (
            <line key={i} x1={sx(pts[i][0])} y1={sy(pts[i][1])} x2={sx(v)} y2={sy(h)} stroke={safe ? "var(--color-teal)" : "var(--color-red)"} strokeWidth="3" strokeLinecap="round" />
          ))}
          {/* steepest point on the right wall */}
          <g transform={`translate(${sx(st.rho)},${sy(height(st.rho, nn, X.R, X.d))})`}>
            <circle r="5" fill="var(--color-bg)" stroke="#fff" strokeWidth="2" />
            <text x={sx(st.rho) > W - 130 ? -10 : 10} y="-10" textAnchor={sx(st.rho) > W - 130 ? "end" : "start"} className="fill-ink font-mono text-[12px]">
              {fmt(Math.atan(st.tan) / DEG)}° steepest
            </text>
          </g>
          {/* aim point */}
          <g transform={`translate(${sx(X.rho0)},${sy(height(X.rho0, nn, X.R, X.d))})`}>
            <line y1="-34" y2="-6" stroke="#fff" strokeDasharray="2 3" />
            <text y="-40" textAnchor="middle" className="fill-dim font-mono text-[11px]">aim {X.rho0} m</text>
          </g>
          {floorSite !== null && floorSite > 0 && (
            <g transform={`translate(${sx(floorSite)},${sy(height(floorSite, nn, X.R, X.d))})`}>
              <circle r="5" fill={ok ? "var(--color-teal)" : "var(--color-red)"} />
              <text y="22" textAnchor="middle" className={`font-mono text-[11px] ${ok ? "fill-teal" : "fill-red"}`}>floor site</text>
            </g>
          )}
        </svg>
      </div>

      <div className="mt-6 grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="nmorph" className="text-[0.8125rem] text-dim">
              rim exponent n
            </label>
            <span className="tnum font-mono text-sm">
              n = {n.toFixed(2)}, <span className="text-accent">{classOf(n)}</span>
            </span>
          </div>
          <div className="relative mt-3 h-6">
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
            <div className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-accent" style={{ width: `calc(${(n - 1) / 2} * (100% - 16px) + 8px)` }} />
            {[1, 2, 3].map((k) => (
              <span key={k} className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-faint" style={{ left: `calc(${(k - 1) / 2} * (100% - 16px) + 8px)` }} />
            ))}
            <input
              id="nmorph"
              type="range"
              className="range absolute inset-0 h-6"
              min={1}
              max={3}
              step={0.01}
              value={n}
              onChange={(e) => {
                setAuto(false)
                setN(+e.target.value)
              }}
            />
          </div>
          <div className="mt-2 flex gap-2">
            {[1, 2, 3].map((k) => (
              <button
                key={k}
                onClick={() => {
                  setAuto(false)
                  setN(k)
                }}
                className={`rounded-full border px-3 py-1 font-mono text-xs transition-colors ${Math.abs(n - k) < 0.005 ? "border-accent text-accent" : "border-line text-dim hover:text-ink"}`}
              >
                n = {k}
              </button>
            ))}
            <button onClick={() => setAuto((a) => !a)} className="ml-auto rounded-full border border-line px-3 py-1 font-mono text-xs text-dim hover:text-ink">
              {auto ? "pause" : "animate"}
            </button>
          </div>
        </div>
        <dl className="tnum grid grid-cols-3 gap-px overflow-hidden rounded-card border border-line bg-line font-mono md:w-[26rem]">
          {[
            ["Safe floor", z.unsafe ? `≤ ${fmt(z.unsafe[0])} m` : "all"],
            ["Diversion", `${fmt(D)} m`],
            ["Reachable", ok ? "yes" : "no"],
          ].map(([k, v], i) => (
            <div key={k} className="bg-bg p-3">
              <dt className="text-[0.8125rem] text-dim">{k}</dt>
              <dd className={`mt-1 text-[1.0625rem] ${i === 2 ? (ok ? "text-teal" : "text-red") : ""}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Slope-limit dial: spin it, hear it click, watch the safe ground grow and shrink.
// ---------------------------------------------------------------------------------------------

const MIN = 5
const MAX = 20
const SWEEP = 270

export function LimitDial() {
  const [lim, setLim] = useState(10)
  const last = useRef({ step: 20, t: 0 })
  const drag = useRef<{ a0: number; v0: number } | null>(null)
  // the map is the expensive part: redraw it on half-degree steps, after the needle
  const mapLim = useDeferredValue(Math.round(lim * 2) / 2)
  const x = { ...REPORT, slopeDeg: mapLim }
  const a = analyse(2, x)
  const A = a.sites.find((q) => q.key === "floor")
  const B = a.sites.find((q) => q.key === "wall")
  const ang = -SWEEP / 2 + ((lim - MIN) / (MAX - MIN)) * SWEEP
  const R = 96

  const commit = (v: number) => {
    const c = Math.min(MAX, Math.max(MIN, Math.round(v * 10) / 10))
    const step = Math.round(c * 2)
    if (step !== last.current.step) {
      const now = performance.now()
      sfx.tick(1000 / Math.max(8, now - last.current.t))
      last.current = { step, t: now }
    }
    setLim(c)
  }
  const angleAt = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI
  }

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="flex flex-col items-center">
        <svg
          width={R * 2 + 60}
          height={R * 2 + 60}
          viewBox={`${-R - 30} ${-R - 30} ${R * 2 + 60} ${R * 2 + 60}`}
          className="cursor-grab touch-none rounded-full outline-none select-none focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing"
          role="slider"
          tabIndex={0}
          aria-label="Landing slope limit"
          aria-valuemin={MIN}
          aria-valuemax={MAX}
          aria-valuenow={lim}
          aria-valuetext={`${lim} degrees`}
          onPointerDown={(e) => {
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            // relative drag: grabbing the knob never makes it jump
            drag.current = { a0: angleAt(e), v0: lim }
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d) return
            let da = angleAt(e) - d.a0
            if (da > 180) da -= 360
            if (da < -180) da += 360
            commit(d.v0 + (da / SWEEP) * (MAX - MIN))
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault()
              commit(lim + 0.5)
            }
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault()
              commit(lim - 0.5)
            }
          }}
        >
          {Array.from({ length: (MAX - MIN) * 2 + 1 }, (_, i) => {
            const v = MIN + i / 2
            const t = ((-SWEEP / 2 + (i / ((MAX - MIN) * 2)) * SWEEP) * Math.PI) / 180
            const major = v % 5 === 0
            const on = v <= lim
            return (
              <g key={i}>
                <line
                  x1={Math.sin(t) * (R + 6)}
                  y1={-Math.cos(t) * (R + 6)}
                  x2={Math.sin(t) * (R + (major ? 18 : 12))}
                  y2={-Math.cos(t) * (R + (major ? 18 : 12))}
                  stroke={on ? "var(--color-accent)" : "var(--color-faint)"}
                  strokeWidth={major ? 2 : 1}
                />
                {major && (
                  <text x={Math.sin(t) * (R + 28)} y={-Math.cos(t) * (R + 28) + 4} textAnchor="middle" className="fill-dim font-mono text-[10px]">
                    {v}°
                  </text>
                )}
              </g>
            )
          })}
          <circle r={R} fill="var(--color-panel)" stroke="var(--color-line)" />
          <circle r={R - 14} fill="none" stroke="var(--color-line)" strokeDasharray="1 5" />
          <g transform={`rotate(${ang})`}>
            <line y1={-R + 8} y2={-R + 30} stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" />
          </g>
          <text y="8" textAnchor="middle" className="tnum fill-ink font-display text-[34px]">
            {lim.toFixed(1)}°
          </text>
          <text y="32" textAnchor="middle" className="fill-dim text-[11px]">
            slope limit
          </text>
        </svg>
        <div className="mt-3 flex items-center gap-3 text-[0.8125rem] text-dim">
          <span>Drag or use arrow keys</span>
          <button
            onClick={() => commit(10)}
            className={`rounded-full border border-line px-2.5 py-0.5 transition-opacity hover:text-ink ${lim === 10 ? "pointer-events-none opacity-0" : "opacity-100"}`}
            tabIndex={lim === 10 ? -1 : 0}
          >
            Back to 10°
          </button>
        </div>
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_14rem] md:items-center">
        <TopView n={2} x={x} probe={false} />
        <dl className="tnum space-y-4">
          <div>
            <dt className="text-[0.8125rem] text-dim">Unsafe band</dt>
            <dd className="mt-1 font-mono text-lg">{a.z.unsafe ? `${fmt(a.z.unsafe[0])} to ${fmt(a.z.unsafe[1])} m` : "none"}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-dim">Site A, floor</dt>
            <dd className={`mt-1 font-mono text-lg ${A && !A.reachable ? "text-red" : ""}`}>{A ? `${fmt(A.D)} m, ${fmt(A.psi)}°` : "aim point is safe"}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-dim">Site B, wall</dt>
            <dd className="mt-1 font-mono text-lg">{B ? `${fmt(B.D)} m, ${fmt(B.psi)}°` : "none"}</dd>
          </div>
          <p className="text-[0.8125rem] leading-relaxed text-dim">
            Loosen the rule and the safe floor grows toward the aim point. Tighten it and Site A slides out past the{" "}
            {fmt(a.lim.Dmax)} m reach.
          </p>
        </dl>
      </div>
    </div>
  )
}
