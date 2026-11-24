import { OrbitControls } from "@react-three/drei"
import { useThree } from "@react-three/fiber"
import { useEffect, useMemo, useRef } from "react"
import * as THREE from "three"

// Fixed-size background stars on a far sphere.
export function Starfield({
  radius,
  count = 2500,
}: {
  radius: number
  count?: number
}) {
  const geo = useMemo(() => {
    let a = 7
    const rnd = () => {
      a = (a * 16807) % 2147483647
      return a / 2147483647
    }
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1,
        th = rnd() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      pos[i * 3] = radius * s * Math.cos(th)
      pos[i * 3 + 1] = radius * Math.abs(u)
      pos[i * 3 + 2] = radius * s * Math.sin(th)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3))
    return g
  }, [radius, count])
  return (
    <points geometry={geo}>
      <pointsMaterial
        color="#cfd6ea"
        size={1.4}
        sizeAttenuation={false}
        fog={false}
        transparent
        opacity={0.8}
      />
    </points>
  )
}

export type OrbitHandle = { target: THREE.Vector3; update: () => void }

export type View = {
  position: [number, number, number]
  target: [number, number, number]
}

// Views are framed for a landscape stage. On narrower stages the camera backs off along its line of
// sight so the same ground still fits horizontally (capped, so portrait phones do not zoom out absurdly).
export const fitFactor = (aspect: number) =>
  aspect >= 1.5 ? 1 : Math.min(1.7, 1.5 / Math.max(aspect, 0.5))

// Orbit controls that jump to `view` whenever its key changes.
export function Controls({
  view,
  viewKey,
  maxDistance,
  controlsRef,
}: {
  view: View
  viewKey: string
  maxDistance: number
  controlsRef: React.RefObject<OrbitHandle | null>
}) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const applied = useRef<string | null>(null)
  const apply = () => {
    const c = controlsRef.current
    if (!c) return
    const k = fitFactor(size.width / Math.max(1, size.height))
    const [tx, ty, tz] = view.target
    camera.position.set(
      tx + (view.position[0] - tx) * k,
      ty + (view.position[1] - ty) * k,
      tz + (view.position[2] - tz) * k,
    )
    c.target.set(tx, ty, tz)
    c.update()
    applied.current = viewKey
  }
  // Only re-run on explicit view changes, so the user's orbit is kept otherwise.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(apply, [viewKey])
  return (
    <OrbitControls
      // drei types the ref as the full three-stdlib class; only target and update are used here.
      // The controls can attach after the first effect, so the initial view is applied here too.
      ref={((c: OrbitHandle | null) => {
        controlsRef.current = c
        if (c && applied.current !== viewKey) apply()
      }) as never}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI * 0.49}
      maxDistance={maxDistance}
      minDistance={2}
    />
  )
}
