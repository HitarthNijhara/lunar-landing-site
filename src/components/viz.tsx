import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  CLASS,
  DEG,
  N_COLOR,
  NS,
  analyse,
  circleSafe,
  deg,
  divert,
  fmt,
  height,
  slope,
  type Inputs,
  type N,
} from "../model"
import { useModel } from "../state"
import { Segmented } from "./ui"
import { useWidth } from "./useSize"

/** The global n switch. Every screen that depends on the rim model shows it. */
export function ModelSwitch({ compact }: { compact?: boolean }) {
  const { n, setN } = useModel()
  return (
    <Segmented<N>
      label="Rim smoothness model"
      value={n}
      onChange={setN}
      options={NS.map((k) => ({
        value: k,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2 rounded-full"
              style={{ background: N_COLOR[k] }}
              aria-hidden
            />
            {CLASS[k]}
            {!compact && <span className="text-faint">n={k}</span>}
          </span>
        ),
      }))}
    />
  )
}

export function SlideTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-line px-2 py-0.5 font-mono text-[0.6875rem] text-dim">
      {children}
    </span>
  )
}

// ---------------------------------------------------------------------------------------------
// Top view of the crater, coloured by slope, with a draggable landing footprint.
// ---------------------------------------------------------------------------------------------

type Probe = { x: number; y: number }

export function TopView({
  n,
  x,
  extent = 250,
  probe: probeOn = true,
  reach = true,
  onProbe,
  showSites = true,
}: {
  n: N
  x: Inputs
  extent?: number
  probe?: boolean
  reach?: boolean
  onProbe?: (p: Probe) => void
  showSites?: boolean
}) {
  const [wrap, W] = useWidth<HTMLDivElement>(480)
  // map beside the readout when there is room, stacked on phones
  const S = W >= 620 ? Math.min(560, W - 236) : W
  const cv = useRef<HTMLCanvasElement>(null)
  const a = analyse(n, x)
  const [probe, setProbe] = useState<Probe>({ x: x.rho0, y: 0 })
  const drag = useRef(false)

  const toPx = (m: number) => ((m + extent) / (2 * extent)) * S
  const toM = (px: number) => (px / S) * 2 * extent - extent

  useEffect(() => {
    const c = cv.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const res = Math.round(S * dpr * 0.5)
    c.width = res
    c.height = res
    const ctx = c.getContext("2d")!
    const img = ctx.createImageData(res, res)
    const lim = Math.tan(x.slopeDeg * DEG)
    const L = [-0.5, 0.6, 0.62]
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const X = ((i + 0.5) / res) * 2 * extent - extent
        const Y = -(((j + 0.5) / res) * 2 * extent - extent)
        const rho = Math.hypot(X, Y)
        const t = slope(rho, n, x.R, x.d)
        const rim = n === 1 && Math.abs(rho - x.R) < 1.2
        const unsafe = t > lim || rim
        // hill-shade with 3x vertical exaggeration so the bowl reads as a bowl
        const gx = rho > 0 ? (3 * t * X) / rho : 0
        const gy = rho > 0 ? (3 * t * Y) / rho : 0
        const nl = Math.hypot(gx, gy, 1)
        const sh = Math.max(0.15, (-gx * L[0] - gy * L[1] + L[2]) / nl)
        const depth = rho < x.R ? -height(rho, n, x.R, x.d) / x.d : 0
        let r: number, g: number, b: number
        if (rho >= x.R && !rim) {
          r = 52; g = 51; b = 50 // plain
          if (unsafe) { r = 200; g = 72; b = 88 }
        } else if (unsafe) {
          const k = Math.min(1, (t - lim) / (0.4 - lim))
          r = 130 + 95 * k; g = 40 + 14 * k; b = 62 + 18 * k
        } else {
          r = 46; g = 172 - depth * 55; b = 132 - depth * 38
        }
        const o = (j * res + i) * 4
        const lum = 0.3 + 0.75 * sh
        img.data[o] = Math.min(255, r * lum)
        img.data[o + 1] = Math.min(255, g * lum)
        img.data[o + 2] = Math.min(255, b * lum)
        img.data[o + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [n, x, S, extent])

  const pr = Math.hypot(probe.x, probe.y)
  const pSafe = circleSafe(pr, n, x)
  const pD = Math.hypot(probe.x - x.rho0, probe.y)
  const pDiv = divert(pD, x)
  const pReach = pD <= a.lim.Dmax

  const set = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const p = { x: toM(e.clientX - r.left), y: -toM(e.clientY - r.top) }
    setProbe(p)
    onProbe?.(p)
  }
  const key = (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 10 : 2
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-s, 0],
      ArrowRight: [s, 0],
      ArrowUp: [0, s],
      ArrowDown: [0, -s],
    }
    const v = d[e.key]
    if (!v) return
    e.preventDefault()
    const p = { x: probe.x + v[0], y: probe.y + v[1] }
    setProbe(p)
    onProbe?.(p)
  }

  const sc = S / (2 * extent)
  const c0 = toPx(0)
  return (
    <div ref={wrap} className="w-full">
      <div className="flex flex-wrap items-start gap-5">
        <div
          className="relative shrink-0 touch-none select-none rounded-full"
          style={{ width: S, height: S }}
          onPointerDown={(e) => {
            if (!probeOn) return
            drag.current = true
            ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
            set(e)
          }}
          onPointerMove={(e) => drag.current && set(e)}
          onPointerUp={() => (drag.current = false)}
          tabIndex={probeOn ? 0 : -1}
          onKeyDown={key}
          role={probeOn ? "application" : "img"}
          aria-label={`Top view of the ${CLASS[n]} crater coloured by slope. ${
            probeOn ? "Drag or use arrow keys to move the landing footprint." : ""
          }`}
        >
          <canvas
            ref={cv}
            className="absolute inset-0 size-full rounded-full [image-rendering:auto]"
          />
          <svg width={S} height={S} className="absolute inset-0 overflow-visible">
            {/* rim */}
            <circle cx={c0} cy={c0} r={x.R * sc} fill="none" stroke="#e8ecf8" strokeOpacity=".35" strokeDasharray="2 4" />
            {a.z.unsafe &&
              a.z.unsafe.map((r, i) => (
                <circle key={i} cx={c0} cy={c0} r={r * sc} fill="none" stroke="#e8ecf8" strokeWidth="1.2" strokeDasharray="6 4" />
              ))}
            {reach && (
              <circle
                cx={toPx(x.rho0)}
                cy={c0}
                r={a.lim.Dmax * sc}
                fill="rgba(78,168,255,0.08)"
                stroke="var(--color-blue)"
                strokeWidth="1.4"
                strokeDasharray="3 3"
              />
            )}
            {/* aim point */}
            <g transform={`translate(${toPx(x.rho0)},${c0})`}>
              <circle r="6" fill="none" stroke="#fff" strokeWidth="2" />
              <path d="M-10 0h-4M10 0h4M0 -10v-4M0 10v4" stroke="#fff" strokeWidth="1.5" />
            </g>
            {showSites &&
              a.sites.map((s) =>
                s.key === "aim" ? null : (
                  <g key={s.key} transform={`translate(${toPx(s.rho)},${c0})`}>
                    <circle r={x.rL * sc} fill="none" stroke={s.reachable ? "#fff" : "var(--color-red)"} strokeWidth="1.5" />
                    <circle r="3.5" fill={s.reachable ? "#fff" : "var(--color-red)"} />
                    <text
                      y={-x.rL * sc - 6}
                      textAnchor="middle"
                      className="fill-ink font-mono text-[0.6875rem] font-medium"
                      style={{ paintOrder: "stroke", stroke: "#0b1020", strokeWidth: 3 }}
                    >
                      {n === 2 ? (s.key === "floor" ? "A" : "B") : s.label}
                    </text>
                  </g>
                ),
              )}
            {probeOn && (
              <g transform={`translate(${toPx(probe.x)},${toPx(-probe.y)})`}>
                <line x1={toPx(x.rho0) - toPx(probe.x)} y1={c0 - toPx(-probe.y)} x2="0" y2="0" stroke="#fff" strokeOpacity=".5" strokeDasharray="2 3" />
                <circle
                  r={Math.max(5, x.rL * sc)}
                  fill={pSafe ? "rgba(25,195,177,0.25)" : "rgba(255,93,108,0.3)"}
                  stroke={pSafe ? "#9af5d2" : "#ff8592"}
                  strokeWidth="2"
                />
                <circle r="2" fill="#fff" />
              </g>
            )}
            <text x={S - 8} y={S - 8} textAnchor="end" className="fill-dim font-mono text-[0.625rem]">
              ±{extent} m
            </text>
          </svg>
        </div>

        {probeOn && (
          <div className="min-w-[13rem] flex-1 space-y-3 text-[0.8125rem]">
            <div className="text-xs text-dim">Landing footprint (drag it)</div>
            <div
              className={`rounded-lg px-3 py-2 font-medium ${
                pSafe && pReach
                  ? "bg-teal/10 text-teal"
                  : pSafe
                    ? "bg-amber/10 text-amber"
                    : "bg-red/10 text-red"
              }`}
            >
              {!pSafe
                ? "Unsafe: part of the circle is too steep"
                : pReach
                  ? "Safe and reachable"
                  : "Safe ground, but out of reach"}
            </div>
            <dl className="tnum grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-xs">
              <dt className="font-sans text-dim">ρ from centre</dt>
              <dd className="text-right">{fmt(pr)} m</dd>
              <dt className="font-sans text-dim">Slope at centre</dt>
              <dd className="text-right">{fmt(deg(slope(pr, n, x.R, x.d)))}°</dd>
              <dt className="font-sans text-dim">Height h</dt>
              <dd className="text-right">{fmt(height(pr, n, x.R, x.d))} m</dd>
              <dt className="font-sans text-dim">Diversion D</dt>
              <dd className="text-right">{fmt(pD)} m</dd>
              <dt className="font-sans text-dim">Thrust tilt ψ</dt>
              <dd className={`text-right ${pDiv.psi > x.tiltDeg ? "text-red" : ""}`}>
                {fmt(pDiv.psi)}°
              </dd>
              <dt className="font-sans text-dim">Fuel</dt>
              <dd className="text-right">{fmt(pDiv.fuel, 2)} kg</dd>
            </dl>
            <ul className="space-y-1.5 border-t border-line pt-3 text-xs text-dim">
              <Legend swatch="#4fd1a5">Safe: slope ≤ {x.slopeDeg}°</Legend>
              <Legend swatch="#e5485f">Too steep</Legend>
              <Legend ring="#fff">Aim point ρ₀ = {x.rho0} m</Legend>
              {reach && (
                <Legend ring="var(--color-blue)" dashed>
                  Reach: {fmt(a.lim.Dmax)} m ({a.lim.binding} limit)
                </Legend>
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function Legend({
  swatch,
  ring,
  dashed,
  children,
}: {
  swatch?: string
  ring?: string
  dashed?: boolean
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-2">
      <svg width="14" height="14" aria-hidden>
        {swatch && <rect x="1" y="1" width="12" height="12" rx="3" fill={swatch} />}
        {ring && (
          <circle cx="7" cy="7" r="5" fill="none" stroke={ring} strokeWidth="1.5" strokeDasharray={dashed ? "2 2" : undefined} />
        )}
      </svg>
      {children}
    </li>
  )
}

// ---------------------------------------------------------------------------------------------
// Key figure: safe ground, allowed site centres and diversion from the aim point for n = 1, 2, 3.
// ---------------------------------------------------------------------------------------------

export function RadialBands({ x, highlight }: { x: Inputs; highlight?: N }) {
  const [ref, W] = useWidth<HTMLDivElement>(640)
  const max = 250
  const m = { l: 74, r: 16 }
  const sx = (v: number) => m.l + (v / max) * (W - m.l - m.r)
  const rowH = 58
  const top = 26
  const H = top + rowH * 3 + 30
  const lim = analyse(2, x).lim
  const lo = Math.max(0, x.rho0 - lim.Dmax)
  const hi = Math.min(max, x.rho0 + lim.Dmax)
  return (
    <div ref={ref} className="w-full">
      <svg width={W} height={H} role="img" aria-label="Safe ground and candidate sites for each smoothness model" className="block">
        <rect x={sx(lo)} y={top - 14} width={sx(hi) - sx(lo)} height={rowH * 3 + 14} fill="rgba(78,168,255,0.07)" stroke="var(--color-blue)" strokeOpacity=".5" strokeDasharray="3 3" />
        <text x={sx(lo) + 4} y={top - 3} className="fill-blue font-mono text-[0.6875rem]">
          reachable window, D ≤ {fmt(lim.Dmax)} m
        </text>
        {NS.map((n, i) => {
          const a = analyse(n, x)
          const y = top + 12 + i * rowH
          const dim = highlight && highlight !== n ? 0.35 : 1
          const segs: [number, number, boolean][] = a.z.unsafe
            ? [
                [0, a.z.unsafe[0], true],
                [a.z.unsafe[0], a.z.unsafe[1], false],
                [a.z.unsafe[1], max, true],
              ]
            : [[0, max, true]]
          return (
            <g key={n} opacity={dim} className="transition-opacity duration-300">
              <text x={0} y={y + 13} className="fill-ink text-[0.75rem] font-medium">
                n = {n}
              </text>
              <text x={0} y={y + 27} className="fill-dim font-mono text-[0.6875rem]">
                {CLASS[n]}
              </text>
              {segs.map(([a0, a1, ok], k) => (
                <rect key={k} x={sx(a0)} y={y} width={Math.max(0, sx(a1) - sx(a0))} height={20} fill={ok ? "#4fd1a5" : "#e5485f"} opacity={ok ? 0.75 : 0.8} />
              ))}
              {a.sites.map((s) => {
                const ok = s.reachable
                const yy = y + 34
                return (
                  <g key={s.key}>
                    <rect x={sx(s.rho) - 1.5} y={y - 3} width={3} height={26} fill="#0b1020" />
                    <line x1={sx(x.rho0)} x2={sx(s.rho)} y1={yy} y2={yy} stroke={ok ? "var(--color-ink)" : "var(--color-red)"} strokeWidth="1.3" strokeDasharray={ok ? undefined : "4 3"} markerEnd="url(#arr)" />
                    <text x={(sx(x.rho0) + sx(s.rho)) / 2} y={yy + 13} textAnchor="middle" className={`font-mono text-[0.6875rem] ${ok ? "fill-ink" : "fill-red"}`}>
                      {fmt(s.D)} m{n === 2 ? (s.key === "floor" ? " (A)" : " (B)") : ""}
                      {ok ? "" : " ✕"}
                    </text>
                  </g>
                )
              })}
            </g>
          )
        })}
        <line x1={sx(x.rho0)} x2={sx(x.rho0)} y1={top - 14} y2={top + rowH * 3} stroke="#fff" strokeWidth="1.5" />
        <text x={sx(x.rho0)} y={top + rowH * 3 + 12} textAnchor="middle" className="fill-ink font-mono text-[0.6875rem]">
          aim {x.rho0}
        </text>
        <line x1={sx(x.R)} x2={sx(x.R)} y1={top - 14} y2={top + rowH * 3} stroke="#e8ecf8" strokeOpacity=".4" strokeDasharray="2 3" />
        <text x={sx(x.R)} y={top + rowH * 3 + 12} textAnchor="middle" className="fill-dim font-mono text-[0.6875rem]">
          rim {x.R}
        </text>
        {[0, 50, 100, 150, 200].map((v) => (
          <text key={v} x={sx(v)} y={H - 2} textAnchor="middle" className="fill-faint font-mono text-[0.625rem]">
            {v}
          </text>
        ))}
        <text x={W - m.r} y={H - 2} textAnchor="end" className="fill-faint text-[0.625rem]">
          ρ (m)
        </text>
        <defs>
          <marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 8 4 0 8z" fill="context-stroke" />
          </marker>
        </defs>
      </svg>
    </div>
  )
}

/** Animation clock: returns [t, playing, controls]. t runs 0→dur and stops. */
export function useClock(dur: number, speed = 1) {
  const [t, setT] = useState(0)
  const [on, setOn] = useState(false)
  const raf = useRef(0)
  useEffect(() => {
    if (!on) return
    let last = performance.now()
    const step = (now: number) => {
      const dt = ((now - last) / 1000) * speed
      last = now
      setT((p) => {
        const v = p + dt
        if (v >= dur) {
          setOn(false)
          return dur
        }
        return v
      })
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [on, dur, speed])
  return {
    t,
    on,
    play: () => {
      if (t >= dur) setT(0)
      setOn(true)
    },
    pause: () => setOn(false),
    seek: (v: number) => {
      setOn(false)
      setT(v)
    },
    reset: () => {
      setOn(false)
      setT(0)
    },
  }
}

export function Transport({
  clock,
  dur,
  label = "Time",
  unit = "s",
}: {
  clock: ReturnType<typeof useClock>
  dur: number
  label?: string
  unit?: string
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={clock.on ? clock.pause : clock.play}
        aria-label={clock.on ? "Pause" : "Play"}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-bg transition-transform hover:scale-105"
      >
        {clock.on ? (
          <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" /></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 1 11 6l-8.5 5z" fill="currentColor" /></svg>
        )}
      </button>
      <div className="relative h-5 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" aria-hidden />
        <div
          className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-accent"
          style={{ width: `calc(${clock.t / dur} * (100% - 16px) + 8px)` }}
          aria-hidden
        />
        <input
          type="range"
          className="range absolute inset-0"
          aria-label={label}
          min={0}
          max={dur}
          step={0.01}
          value={clock.t}
          onChange={(e) => clock.seek(+e.target.value)}
        />
      </div>
      <span className="tnum w-16 text-right font-mono text-xs text-dim">
        {clock.t.toFixed(1)} {unit}
      </span>
    </div>
  )
}
