import { Component, type ReactNode } from "react"

/** True when the browser can create a WebGL context. Checked once. */
export const hasWebGL = (() => {
  if (typeof document === "undefined") return false
  try {
    const c = document.createElement("canvas")
    return !!(c.getContext("webgl2") || c.getContext("webgl"))
  } catch {
    return false
  }
})()

/** Renders `fallback` instead of crashing the page when a 3D view cannot start. */
export class Safe3D extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: !hasWebGL }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    /* the fallback explains it; nothing to report */
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** A still Moon drawn from the NASA texture, for when WebGL is unavailable. */
export function MoonStill({ className = "" }: { className?: string }) {
  return (
    <div className={`grid place-items-center ${className}`}>
      <div
        className="aspect-square w-[min(70vh,80vw)] rounded-full bg-cover bg-center shadow-[inset_-60px_-40px_120px_rgba(0,0,0,0.85)]"
        style={{ backgroundImage: `url(${import.meta.env.BASE_URL}textures/moon_color_2k.jpg)`, backgroundSize: "200% 100%" }}
      />
    </div>
  )
}

export function NoWebGL({ what }: { what: string }) {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-[34ch]">
        <p className="font-display text-[1.5rem] leading-tight">{what} needs WebGL.</p>
        <p className="mt-3 text-[0.9375rem] text-dim">Turn on hardware acceleration in your browser settings, or open this page in Chrome, Edge, Safari or Firefox.</p>
      </div>
    </div>
  )
}
