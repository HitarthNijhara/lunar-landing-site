import { useLayoutEffect, useRef, useState } from "react"

export function useWidth<T extends HTMLElement>(initial = 400) {
  const ref = useRef<T>(null)
  const [w, setW] = useState(initial)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) =>
      setW(Math.max(120, e.contentRect.width)),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

// Root font size relative to 16px. The base size grows on wide screens (index.css), so text drawn
// in SVG user units can follow it.
export const rootScale = () =>
  typeof window === "undefined"
    ? 1
    : parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1
