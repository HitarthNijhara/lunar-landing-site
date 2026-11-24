import { useEffect, useRef } from "react"

// Custom cursor: a moon-white dot on the pointer, an orbit ring that follows with easing, and a
// soft glow. Fine pointers only; touch screens keep their default behaviour.
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    document.documentElement.classList.add("has-cursor")
    let x = innerWidth / 2
    let y = innerHeight / 2
    let rx = x
    let ry = y
    let scale = 1
    let target = 1
    let shown = false
    let hidden = false
    let raf = 0
    const move = (e: PointerEvent) => {
      x = e.clientX
      y = e.clientY
      if (!shown) {
        rx = x
        ry = y
        shown = true
        dot.current?.classList.add("opacity-100")
        ring.current?.classList.add("opacity-100")
      }
      const el = e.target as HTMLElement
      const interactive = !!el.closest("button, a, [role=slider], [role=option], [role=radio], input[type=range], label, summary")
      // let the native caret show in text fields, and keep the game view uncluttered
      hidden = !!el.closest("input[type=text], input:not([type]), textarea, canvas")
      target = interactive ? 1.7 : 1
      ring.current?.toggleAttribute("data-hot", interactive)
    }
    const down = () => (target *= 0.75)
    const up = () => (target = ring.current?.hasAttribute("data-hot") ? 1.7 : 1)
    const leave = () => {
      dot.current?.classList.remove("opacity-100")
      ring.current?.classList.remove("opacity-100")
      shown = false
    }
    const loop = () => {
      const k = reduce ? 1 : 0.16
      rx += (x - rx) * k
      ry += (y - ry) * k
      scale += (target - scale) * 0.18
      if (dot.current) {
        dot.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
        dot.current.style.visibility = hidden ? "hidden" : "visible"
      }
      if (ring.current) {
        ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%) scale(${scale})`
        ring.current.style.visibility = hidden ? "hidden" : "visible"
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    addEventListener("pointermove", move, { passive: true })
    addEventListener("pointerdown", down)
    addEventListener("pointerup", up)
    document.addEventListener("pointerleave", leave)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener("pointermove", move)
      removeEventListener("pointerdown", down)
      removeEventListener("pointerup", up)
      document.removeEventListener("pointerleave", leave)
      document.documentElement.classList.remove("has-cursor")
    }
  }, [])
  return (
    <>
      <div
        ref={ring}
        aria-hidden
        className="cursor-ring pointer-events-none fixed top-0 left-0 z-[200] size-8 rounded-full border border-white/45 opacity-0 transition-[opacity,background-color,border-color] duration-300"
      />
      <div
        ref={dot}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-[201] size-[6px] rounded-full bg-ink opacity-0 shadow-[0_0_10px_2px_rgba(255,240,220,0.55)] transition-opacity duration-300"
      />
    </>
  )
}
