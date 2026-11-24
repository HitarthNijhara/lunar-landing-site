import { createContext, useContext, useId, useRef, type KeyboardEvent, type ReactNode } from "react"
import { Alert, Check, Cross } from "./icons"

/** Which screen is showing, so headers can print a mission-style section number. */
export const ScreenMeta = createContext<{ i: number; total: number; slides: string } | null>(null)

export function PageHeader({
  title,
  lede,
  children,
}: {
  title: string
  lede: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-b border-line pb-8">
      <div className="max-w-[64ch]">
        <h1 className="text-moon font-display text-[1.8rem] leading-[1.02] tracking-[-0.01em] text-balance sm:text-[2.52rem]">
          {title}
        </h1>
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-dim text-pretty">
          {lede}
        </p>
      </div>
      {children}
    </header>
  )
}

export function Panel({
  title,
  meta,
  children,
  className = "",
  flush,
}: {
  title?: ReactNode
  meta?: ReactNode
  children: ReactNode
  className?: string
  flush?: boolean
}) {
  return (
    <section
      className={`spot spot-border rounded-card border border-line bg-panel ${className}`}
    >
      {(title || meta) && (
        <header className="flex items-baseline justify-between gap-4 px-4 pt-3.5 pb-2">
          {title && (
            <h2 className="text-[0.8125rem] font-medium text-ink">{title}</h2>
          )}
          {meta && <div className="font-mono text-[0.75rem] text-dim">{meta}</div>}
        </header>
      )}
      <div className={flush ? "" : "px-4 pb-4"}>{children}</div>
    </section>
  )
}

export function Heading({
  children,
  aside,
}: {
  children: ReactNode
  aside?: ReactNode
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="text-[1.0625rem] font-semibold tracking-[-0.01em]">
        {children}
      </h2>
      {aside && <div className="text-xs text-dim">{aside}</div>}
    </div>
  )
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  hint,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  format?: (v: number) => string
  hint?: ReactNode
}) {
  const id = useId()
  const fill = ((value - min) / (max - min)) * 100
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[0.8125rem] text-dim">
          {label}
        </label>
        <output
          htmlFor={id}
          className="tnum rounded-md bg-raised px-2 py-0.5 font-mono text-xs text-ink"
        >
          {format ? format(value) : value}
        </output>
      </div>
      <div className="relative h-5">
        <div
          className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line"
          aria-hidden
        />
        <div
          className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-accent"
          style={{ width: `calc(${fill / 100} * (100% - 16px) + 8px)` }}
          aria-hidden
        />
        <input
          id={id}
          className="range absolute inset-0"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(+e.target.value)}
        />
      </div>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  )
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  full,
}: {
  label: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  full?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const idx = options.findIndex((o) => o.value === value)
  const onKey = (e: KeyboardEvent) => {
    const d =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0
    if (!d) return
    e.preventDefault()
    const next = (idx + d + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKey}
      className={`${
        full ? "flex w-full" : "inline-flex"
      } no-scrollbar max-w-full overflow-x-auto rounded-[10px] border border-line bg-bg p-0.5`}
    >
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el
            }}
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-[0.8125rem] whitespace-nowrap transition-colors duration-200 ${
              on
                ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line)]"
                : "text-dim hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export type Tone = "safe" | "caution" | "unsafe"
const toneStyle: Record<Tone, string> = {
  safe: "text-teal bg-teal/10",
  caution: "text-amber bg-amber/10",
  unsafe: "text-red bg-red/10",
}

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = tone === "safe" ? Check : tone === "caution" ? Alert : Cross
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${toneStyle[tone]}`}
    >
      <Icon width={12} height={12} />
      {children}
    </span>
  )
}

export function Readout({
  label,
  value,
  unit,
  tone,
  large,
}: {
  label: ReactNode
  value: ReactNode
  unit?: string
  tone?: Tone
  large?: boolean
}) {
  const color =
    tone === "unsafe"
      ? "text-red"
      : tone === "caution"
        ? "text-amber"
        : "text-ink"
  return (
    <div className="min-w-0">
      <div className="text-xs text-dim">{label}</div>
      <div
        className={`tnum mt-1 font-mono ${
          large ? "text-[1.625rem]" : "text-lg"
        } leading-none ${color}`}
      >
        {value}
        {unit && <span className="ml-1 text-xs text-dim">{unit}</span>}
      </div>
    </div>
  )
}

export function Formula({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <pre
      className={`overflow-x-auto rounded-[10px] bg-bg px-3.5 py-3 font-mono text-[0.8125rem] leading-[1.7] whitespace-pre text-ink no-scrollbar ${className}`}
    >
      {children}
    </pre>
  )
}

export function Key({
  color,
  shape = "square",
  dashed,
  label,
}: {
  color: string
  shape?: "square" | "line" | "ring" | "dot"
  dashed?: boolean
  label: ReactNode
}) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-dim">
      <svg width="18" height="10" aria-hidden>
        {shape === "square" && (
          <rect x="4" y="0.5" width="9" height="9" rx="2" fill={color} />
        )}
        {shape === "dot" && <circle cx="9" cy="5" r="3" fill={color} />}
        {shape === "ring" && (
          <ellipse
            cx="9"
            cy="5"
            rx="7.5"
            ry="4"
            fill="none"
            stroke={color}
            strokeWidth="1.5"
            strokeDasharray={dashed ? "3 2" : undefined}
          />
        )}
        {shape === "line" && (
          <line
            x1="1"
            x2="17"
            y1="5"
            y2="5"
            stroke={color}
            strokeWidth="2"
            strokeDasharray={dashed ? "3 2.5" : undefined}
          />
        )}
      </svg>
      {label}
    </span>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="text-[0.8125rem] leading-relaxed text-dim text-pretty">
      {children}
    </p>
  )
}
