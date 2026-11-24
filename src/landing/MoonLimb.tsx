import { Canvas, useFrame, useLoader } from "@react-three/fiber"
import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { Safe3D } from "../components/Safe3D"

// The Moon's limb rising out of the bottom of a card, rolling slowly towards the viewer. The
// sphere's poles are turned onto the x axis so the roll scrolls the equatorial band past the
// camera with no pole pinch, lit from behind so the edge glows.

const base = import.meta.env.BASE_URL
const R = 9.5

function Moon() {
  const [color, height] = useLoader(THREE.TextureLoader, [`${base}textures/moon_color_2k.jpg`, `${base}textures/moon_height.jpg`])
  color.colorSpace = THREE.SRGBColorSpace
  color.anisotropy = 8
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(R, 256, 128)
    g.rotateZ(Math.PI / 2)
    return g
  }, [])
  const m = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    if (m.current) m.current.rotation.x += dt * 0.035
  })
  return (
    <mesh ref={m} geometry={geo} position={[0, -R - 0.9, 0]} rotation={[0.4, 0, 0]}>
      <meshStandardMaterial map={color} displacementMap={height} displacementScale={0.12} bumpMap={height} bumpScale={3} roughness={1} metalness={0} />
    </mesh>
  )
}

export default function MoonLimb({ className = "", fallback }: { className?: string; fallback: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { rootMargin: "120px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={className}>
      <Safe3D fallback={fallback}>
        <Canvas
          frameloop={live ? "always" : "never"}
          dpr={[1, 1.75]}
          camera={{ position: [0, 0, 12], fov: 30 }}
          gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <ambientLight intensity={0.04} />
          {/* raking light from behind and above: a bright limb, a dark near side */}
          <directionalLight position={[-5, 7, -3]} intensity={3.4} color="#fff4e6" />
          <directionalLight position={[3, 2, 6]} intensity={0.35} color="#9fb2e6" />
          <Suspense fallback={null}>
            <Moon />
          </Suspense>
        </Canvas>
      </Safe3D>
    </div>
  )
}
