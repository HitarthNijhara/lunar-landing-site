import { useEffect, useRef, useState } from "react"

export type Seg = [text: string, className?: string]

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789<>/[]=+"
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * Text that resolves out of scrambled glyphs, left to right, the first time it is shown (or
 * whenever `play` changes). Styled runs are passed as segments so colours survive the effect.
 */
export function Decode({ segs, play = true, duration = 900 }: { segs: Seg[]; play?: boolean | number; duration?: number }) {
  const total = segs.reduce((n, [t]) => n + t.length, 0)
  const [shown, setShown] = useState(() => (reduced() ? total : 0))
  const [, tick] = useState(0)
  const raf = useRef(0)
  useEffect(() => {
    if (!play || reduced()) {
      setShown(total)
      return
    }
    const t0 = performance.now()
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration)
      setShown(Math.floor(k * total))
      tick((x) => x + 1)
      if (k < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [play, total, duration])

  let i = 0
  return (
    <span aria-label={segs.map(([t]) => t).join("")}>
      {segs.map(([t, cls], k) => (
        <span key={k} className={cls} aria-hidden>
          {Array.from(t).map((ch) => {
            const idx = i++
            if (idx < shown || ch === " ") return ch
            // characters just ahead of the cursor flicker; the rest wait as faint glyphs
            const near = idx - shown < 6
            return (
              <span key={idx} className={near ? "opacity-80" : "opacity-25"}>
                {GLYPHS[Math.floor(Math.random() * GLYPHS.length)]}
              </span>
            )
          })}
        </span>
      ))}
    </span>
  )
}
