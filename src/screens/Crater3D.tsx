import { Canvas } from "@react-three/fiber"
import { useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { Badge, PageHeader, Panel, Segmented, Slider } from "../components/ui"
import { ModelSwitch, Transport, useClock } from "../components/viz"
import {
  CLASS,
  DEG,
  analyse,
  descent,
  divert,
  fmt,
  height,
  lateral,
  slope,
  vertical,
  type Inputs,
  type N,
} from "../model"
import { Controls, Starfield, type OrbitHandle } from "../sim/common"
import { NoWebGL, Safe3D } from "../components/Safe3D"
import { Lander, Rover } from "../sim/Vehicles"
import { useModel } from "../state"

const VEH = 6 // vehicles drawn 6x true size so they are visible on a 400 m crater
const DRIVE = 8 // seconds of rover animation

type Target = "floor" | "wall"

export function Crater3D() {
  const { n, x } = useModel()
  const a = analyse(n, x)
  const [ex, setEx] = useState(2)
  const [target, setTarget] = useState<Target>("floor")
  const [view, setView] = useState<"orbit" | "side" | "top">("orbit")
  const site = a.sites.find((s) => s.key === target) ?? a.sites[0]
  const ds = descent(x)
  const total = ds.T + DRIVE
  const clock = useClock(total, 1)
  const t = clock.t
  const dv = divert(site.D, x)
  const phase = t < ds.T ? "descent" : "rover"

  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="The crater in 3D"
        lede="The same h(x, y) as a real surface, coloured by the 10° test. Fly the lander from the aim point to a site, then drive the rover to the crater centre. Drag to orbit, scroll to zoom."
      >
        <div className="flex flex-col items-end gap-3">
          <ModelSwitch />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="relative overflow-hidden rounded-card border border-line bg-[#05070f] lg:col-span-9">
          <div className="h-[30rem] lg:h-[38rem]">
            <Safe3D fallback={<NoWebGL what="The 3D crater" />}>
            <Canvas camera={{ fov: 40, near: 1, far: 6000 }} dpr={[1, 2]}>
              <Scene n={n} x={x} ex={ex} siteRho={site.rho} t={t} T={ds.T} D={site.D} psi={dv.psi} view={view} />
            </Canvas>
            </Safe3D>
          </div>
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
            <span className="rounded-md bg-bg/80 px-2 py-1 font-mono text-xs backdrop-blur">
              {phase === "descent" ? `descent t = ${t.toFixed(1)} s` : `rover t = ${(t - ds.T).toFixed(1)} s`}
            </span>
            <span className="rounded-md bg-bg/80 px-2 py-1 text-xs text-dim backdrop-blur">
              height ×{ex}, vehicles ×{VEH}
            </span>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-3">
          <Panel title="Mission">
            <Segmented<Target>
              label="Landing site"
              full
              value={target}
              onChange={(v) => {
                setTarget(v)
                clock.reset()
              }}
              options={a.sites
                .filter((s) => s.key !== "aim")
                .map((s) => ({
                  value: s.key as Target,
                  label: n === 2 ? (s.key === "floor" ? "Site A" : "Site B") : s.label,
                }))}
            />
            <div className="mt-4">
              <Transport clock={clock} dur={total} />
            </div>
            <dl className="tnum mt-4 grid grid-cols-2 gap-y-1.5 font-mono text-xs">
              <dt className="font-sans text-dim">centre ρ</dt><dd className="text-right">{fmt(site.rho)} m</dd>
              <dt className="font-sans text-dim">diversion</dt><dd className="text-right">{fmt(site.D)} m</dd>
              <dt className="font-sans text-dim">tilt</dt><dd className={`text-right ${dv.psi > x.tiltDeg ? "text-red" : ""}`}>{fmt(dv.psi)}°</dd>
              <dt className="font-sans text-dim">fuel</dt><dd className="text-right">{fmt(dv.fuel, 2)} kg</dd>
              <dt className="font-sans text-dim">rover max</dt><dd className={`text-right ${site.rover.maxDeg > x.roverDeg ? "text-red" : ""}`}>{fmt(site.rover.maxDeg)}°</dd>
            </dl>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge tone={site.reachable ? "safe" : "unsafe"}>{site.reachable ? "reachable" : "over tilt limit"}</Badge>
              <Badge tone={site.rover.maxDeg <= x.roverDeg ? "safe" : "unsafe"}>rover {site.rover.maxDeg <= x.roverDeg ? "ok" : "too steep"}</Badge>
            </div>
          </Panel>
          <Panel title="View">
            <Segmented
              label="Camera"
              full
              value={view}
              onChange={setView}
              options={[
                { value: "orbit", label: "Orbit" },
                { value: "side", label: "Side" },
                { value: "top", label: "Top" },
              ]}
            />
            <div className="mt-4">
              <Slider label="Height exaggeration" value={ex} min={1} max={4} step={0.5} onChange={setEx} format={(v) => `×${v}`} />
            </div>
            <ul className="mt-4 space-y-1.5 text-xs text-dim">
              <li className="flex items-center gap-2"><span className="size-3 rounded bg-teal" /> slope ≤ {x.slopeDeg}°</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded bg-red" /> too steep</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-white" /> aim point ρ₀ = {x.rho0} m</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-[#9af5d2]" /> landing circle r_L = {x.rL} m</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-violet" /> crater centre, science target</li>
              <li className="flex items-center gap-2"><span className="h-0.5 w-3 bg-amber" /> descent path</li>
            </ul>
          </Panel>
          <p className="text-xs text-dim">{CLASS[n]} crater, R = {x.R} m, d = {x.d} m.</p>
        </div>
      </div>
    </div>
  )
}

const VIEWS = {
  orbit: { position: [300, 230, 340] as [number, number, number], target: [0, -20, 0] as [number, number, number] },
  side: { position: [60, 40, 560] as [number, number, number], target: [60, 20, 0] as [number, number, number] },
  top: { position: [0, 720, 1] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
}

function Scene({
  n, x, ex, siteRho, t, T, D, psi, view,
}: {
  n: N; x: Inputs; ex: number; siteRho: number; t: number; T: number; D: number; psi: number; view: keyof typeof VIEWS
}) {
  const controls = useRef<OrbitHandle | null>(null)
  const burn = useRef(1)
  const spin = useRef(0)
  const geo = useMemo(() => {
    const size = Math.max(600, x.R * 3)
    const g = new THREE.PlaneGeometry(size, size, 260, 260)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(pos.count * 3)
    const lim = Math.tan(x.slopeDeg * DEG)
    const safe = new THREE.Color("#2f9f78")
    const plain = new THREE.Color("#4a5470")
    const bad = new THREE.Color("#a8404f")
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const X = pos.getX(i), Z = pos.getZ(i)
      const r = Math.hypot(X, Z)
      pos.setY(i, height(r, n, x.R, x.d) * ex)
      const s = slope(r, n, x.R, x.d)
      const rim = n === 1 && Math.abs(r - x.R) < 3
      if (s > lim || rim) c.copy(bad)
      else if (r > x.R) c.copy(plain)
      else c.copy(safe).lerp(plain, 0.15)
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }, [n, x.R, x.d, x.slopeDeg, ex])

  const dir = siteRho < x.rho0 ? -1 : 1
  const groundSite = height(siteRho, n, x.R, x.d) * ex
  const rings = useMemo(() => {
    const z = analyse(n, x).z
    return (z.unsafe ?? []).map((r) => {
      const pts = Array.from({ length: 129 }, (_, i) => {
        const a = (i / 128) * Math.PI * 2
        return new THREE.Vector3(r * Math.cos(a), height(r, n, x.R, x.d) * ex + 0.6, r * Math.sin(a))
      })
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      return new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6 }))
    })
  }, [n, x, ex])
  const traj = useMemo(() => {
    const pts = Array.from({ length: 61 }, (_, i) => {
      const s = (i / 60) * T
      return new THREE.Vector3(x.rho0 + dir * lateral(s, D, T), groundSite + vertical(s, x), 0)
    })
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: psi > x.tiltDeg ? "#ff5d6c" : "#ff7a45" }),
    )
  }, [x, dir, D, T, groundSite, psi])

  // Mission state
  let lx: number, ly: number, tilt = 0, rx = siteRho, roverOn = false
  if (t < T) {
    lx = x.rho0 + dir * lateral(t, D, T)
    ly = groundSite + Math.max(0, vertical(t, x))
    tilt = (t < T / 2 ? 1 : -1) * dir * psi
    burn.current = 1.2
  } else {
    lx = x.rho0 + dir * D
    ly = groundSite
    burn.current = 0
    const f = Math.min(1, (t - T) / 8)
    rx = siteRho * (1 - f)
    roverOn = true
    spin.current = (siteRho * f) / (0.12 * VEH)
  }
  const ry = height(rx, n, x.R, x.d) * ex
  const rAng = Math.atan(slope(rx, n, x.R, x.d) * ex)

  return (
    <>
      <color attach="background" args={["#05070f"]} />
      <Starfield radius={3000} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-400, 300, 200]} intensity={2.2} />
      <hemisphereLight args={["#9fb4ff", "#1a1208", 0.4]} />
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0} flatShading={false} />
      </mesh>
      {rings.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
      {/* aim point */}
      <mesh position={[x.rho0, height(x.rho0, n, x.R, x.d) * ex + 1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5, 7, 40]} />
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
      </mesh>
      {/* landing circle at the site */}
      <mesh position={[siteRho, groundSite + 0.8, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[x.rL - 1, x.rL, 48]} />
        <meshBasicMaterial color="#9af5d2" side={THREE.DoubleSide} />
      </mesh>
      {/* trajectory */}
      <primitive object={traj} />
      <group position={[lx, ly, 0]} rotation={[0, 0, -tilt * DEG]} scale={VEH}>
        <Lander burnRef={burn} />
      </group>
      {roverOn && (
        <group position={[rx, ry, 8]} rotation={[0, Math.PI, -rAng]} scale={VEH}>
          <Rover spinRef={spin} />
        </group>
      )}
      {/* crater centre: the science target */}
      <mesh position={[0, -x.d * ex + 15, 0]}>
        <cylinderGeometry args={[1.2, 1.2, 30, 8]} />
        <meshBasicMaterial color="#8b7cff" />
      </mesh>
      <mesh position={[0, -x.d * ex + 32, 0]}>
        <sphereGeometry args={[4, 16, 12]} />
        <meshBasicMaterial color="#8b7cff" />
      </mesh>
      <Controls view={VIEWS[view]} viewKey={view} maxDistance={2000} controlsRef={controls} />
    </>
  )
}

