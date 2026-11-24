import type { ReactNode } from "react"
import { useWidth } from "./useSize"

export type Pt = [number, number] | null
export type Series = {
  id: string
  color: string
  points: Pt[]
  dash?: string
  width?: number
  opacity?: number
  dots?: boolean
}
export type RefLine = {
  axis: "x" | "y"
  value: number
  label?: string
  color: string
  dash?: boolean
}
export type Marker = {
  x: number
  y: number
  color: string
  label?: string
  hollow?: boolean
  r?: number
}

function niceTicks(lo: number, hi: number, count = 5) {
  const span = hi - lo || 1
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ??
    10 * mag
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step)
    out.push(+v.toFixed(10))
  return out
}

const minus = (s: string) => s.replace("-", "\u2212")

export function LineChart({
  series,
  refs = [],
  markers = [],
  x,
  y,
  xLabel,
  yLabel,
  height = 190,
  logX,
  logY,
  xFmt = (v) => String(v),
  yFmt = (v) => String(v),
  label,
  children,
  onX,
}: {
  series: Series[]
  refs?: RefLine[]
  markers?: Marker[]
  x: [number, number]
  y: [number, number]
  xLabel: string
  yLabel: string
  height?: number
  logX?: boolean
  logY?: boolean
  xFmt?: (v: number) => string
  yFmt?: (v: number) => string
  label: string
  children?: (sx: (v: number) => number, sy: (v: number) => number) => ReactNode
  /** Scrub: called with the data x under the pointer (linear x axes only). */
  onX?: (v: number) => void
}) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const m = { l: 40, r: 12, t: 12, b: 34 }
  const tx = (v: number) => (logX ? Math.log10(v) : v)
  const ty = (v: number) => (logY ? Math.log10(v) : v)
  const [ax, bx] = [tx(x[0]), tx(x[1])]
  const [ay, by] = [ty(y[0]), ty(y[1])]
  const sx = (v: number) => m.l + ((tx(v) - ax) / (bx - ax)) * (W - m.l - m.r)
  const sy = (v: number) =>
    m.t + (1 - (ty(v) - ay) / (by - ay)) * (height - m.t - m.b)
  const decades = (a: number, b: number) => {
    const o: number[] = []
    for (let e = Math.ceil(a); e <= Math.floor(b); e++) o.push(10 ** e)
    return o
  }
  const xt = logX
    ? decades(ax, bx)
    : niceTicks(x[0], x[1], Math.max(3, Math.floor(W / 80)))
  const yt = logY ? decades(ay, by) : niceTicks(y[0], y[1], 4)
  const clampY = (v: number) => Math.min(y[1], Math.max(y[0], v))

  const path = (pts: Pt[]) => {
    let d = ""
    let pen = false
    for (const p of pts) {
      if (!p || !Number.isFinite(p[1])) {
        pen = false
        continue
      }
      d += `${
        pen ? "L" : "M"
      }${sx(p[0]).toFixed(1)},${sy(clampY(p[1])).toFixed(1)}`
      pen = true
    }
    return d
  }

  return (
    <div ref={ref} className="w-full">
      <svg
        width={W}
        height={height}
        role="img"
        aria-label={label}
        className={`block overflow-visible ${onX ? "cursor-crosshair" : ""}`}
        onPointerMove={
          onX
            ? (e) => {
                const r = e.currentTarget.getBoundingClientRect()
                const f = (e.clientX - r.left - m.l) / (W - m.l - m.r)
                onX(Math.min(x[1], Math.max(x[0], x[0] + f * (x[1] - x[0]))))
              }
            : undefined
        }
      >
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line
              x1={m.l}
              x2={W - m.r}
              y1={sy(v)}
              y2={sy(v)}
              stroke="var(--color-line)"
              strokeWidth="1"
              opacity="0.7"
            />
            <text
              x={m.l - 8}
              y={sy(v) + 3.5}
              textAnchor="end"
              className="fill-dim font-mono text-[0.6875rem]"
            >
              {minus(yFmt(v))}
            </text>
          </g>
        ))}
        {xt.map((v) => (
          <text
            key={`x${v}`}
            x={sx(v)}
            y={height - m.b + 16}
            textAnchor="middle"
            className="fill-dim font-mono text-[0.6875rem]"
          >
            {minus(xFmt(v))}
          </text>
        ))}
        <line
          x1={m.l}
          x2={W - m.r}
          y1={height - m.b}
          y2={height - m.b}
          stroke="var(--color-faint)"
          strokeWidth="1"
        />
        <text
          x={W - m.r}
          y={height - 4}
          textAnchor="end"
          className="fill-faint text-[0.7187rem]"
        >
          {xLabel}
        </text>
        <text x={m.l} y={m.t - 2} className="fill-faint text-[0.7187rem]" dy="-2">
          {yLabel}
        </text>
        {refs.map((r, i) =>
          r.axis === "y" ? (
            <g key={i}>
              <line
                x1={m.l}
                x2={W - m.r}
                y1={sy(r.value)}
                y2={sy(r.value)}
                stroke={r.color}
                strokeWidth="1.25"
                strokeDasharray={r.dash ? "5 4" : undefined}
              />
              {r.label && (
                <text
                  x={W - m.r}
                  y={sy(r.value) - 5}
                  textAnchor="end"
                  fill={r.color}
                  className="font-mono text-[0.6875rem]"
                >
                  {r.label}
                </text>
              )}
            </g>
          ) : (
            <g key={i}>
              <line
                y1={m.t}
                y2={height - m.b}
                x1={sx(r.value)}
                x2={sx(r.value)}
                stroke={r.color}
                strokeWidth="1.25"
                strokeDasharray={r.dash ? "5 4" : undefined}
              />
              {r.label && (
                <text
                  x={sx(r.value) + 5}
                  y={m.t + 9}
                  fill={r.color}
                  className="font-mono text-[0.6875rem]"
                >
                  {r.label}
                </text>
              )}
            </g>
          ),
        )}
        {series.map((s) => (
          <g key={s.id} opacity={s.opacity ?? 1}>
            <path
              d={path(s.points)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2}
              strokeDasharray={s.dash}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {s.dots &&
              s.points.map(
                (p, i) =>
                  p && (
                    <circle
                      key={i}
                      cx={sx(p[0])}
                      cy={sy(clampY(p[1]))}
                      r="2.6"
                      fill={s.color}
                    />
                  ),
              )}
          </g>
        ))}
        {children?.(sx, sy)}
        {markers.map((mk, i) => (
          <g key={i}>
            <circle
              cx={sx(mk.x)}
              cy={sy(clampY(mk.y))}
              r={mk.r ?? 4}
              fill={mk.hollow ? "var(--color-panel)" : mk.color}
              stroke={mk.color}
              strokeWidth="1.75"
            />
            {mk.label && (
              <text
                x={sx(mk.x) + 8}
                y={sy(clampY(mk.y)) - 8}
                fill={mk.color}
                className="font-mono text-[0.7187rem]"
                textAnchor={sx(mk.x) > W - 90 ? "end" : "start"}
                dx={sx(mk.x) > W - 90 ? -16 : 0}
              >
                {mk.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}
