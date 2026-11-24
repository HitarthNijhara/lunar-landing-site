import { useFrame, useLoader, useThree } from "@react-three/fiber"
import { useEffect, useMemo, useRef } from "react"
import * as THREE from "three"
import { analyse } from "../model"
import { Starfield } from "../sim/common"
import { Lander, Rover } from "../sim/Vehicles"
import { CHUNK, WORLD, stepLander, stepRover, type Game, type Terrain } from "./sim"
import { glowTexture, groundMaterial, rockInstances } from "./textures"
import { loop, sfx } from "../sound"

export type Keys = React.RefObject<Set<string>>
export type CamCtl = { drag: number; zoom: number }

const SUN = new THREE.Vector3(-0.78, 0.2, -0.6).normalize() // low south-pole sun
const CH_RES = 56 // grid cells per chunk side (~2.9 m)
const VIEW = 4 // chunks streamed around the player

type ChunkRec = { mesh: THREE.Mesh; rocks: THREE.InstancedMesh | null; slope: Float32Array; albedo: Float32Array; cx: number; cz: number }

function down(k: Set<string>, ...codes: string[]) {
  return codes.some((c) => k.has(c))
}

export function World({
  game,
  terrain: T,
  keys,
  cam,
  scan,
  phase,
  onPhase,
}: {
  game: React.RefObject<Game>
  terrain: Terrain
  keys: Keys
  cam: React.RefObject<CamCtl>
  scan: boolean
  phase: Game["phase"]
  onPhase: (p: Game["phase"]) => void
}) {
  const { scene } = useThree()
  const base = import.meta.env.BASE_URL
  const [macro, earth] = useLoader(THREE.TextureLoader, [`${base}textures/moon_color_2k.jpg`, `${base}textures/earth.jpg`])
  earth.colorSpace = THREE.SRGBColorSpace
  const groundMat = useMemo(() => groundMaterial({ macro, tile: WORLD / 80, vertexColors: true }), [macro])
  const glow = useMemo(() => glowTexture(), [])
  const sunGlow = useMemo(() => glowTexture("rgba(255,244,220,1)", "rgba(255,200,140,0)"), [])

  // ---------- ground: streamed chunks ----------
  const ground = useRef<THREE.Group>(null)
  const chunks = useRef(new Map<string, ChunkRec>())
  const roverMode = phase === "rover" || phase === "done"
  const tint = useRef({ scan, roverMode })
  tint.current = { scan, roverMode }

  // fresh crater rims and rays are brighter; old crater floors a touch darker
  const albedo = (X: number, Z: number) => {
    let a =
      0.84 +
      0.08 * Math.sin(X * 0.021 + Math.cos(Z * 0.017) * 2) * Math.cos(Z * 0.019) +
      0.05 * Math.sin(X * 0.063 + Z * 0.041) * Math.sin(Z * 0.057 - X * 0.02)
    for (const c of T.cratersNear(X, Z)) {
      const q = Math.hypot(X - c.x, Z - c.z) / c.r
      if (c.fresh) {
        if (q > 0.85 && q < 2.6) a += 0.22 * Math.exp(-(q - 0.95) * 1.8) * (0.75 + 0.25 * Math.sin(Math.atan2(Z - c.z, X - c.x) * 9))
      } else if (q < 1) a -= 0.05 * (1 - q)
    }
    return a
  }
  const paint = (rec: ChunkRec) => {
    const col = rec.mesh.geometry.attributes.color as THREE.BufferAttribute
    const { scan: sc, roverMode: rm } = tint.current
    const lim = Math.tan((rm ? T.x.roverDeg : T.x.slopeDeg) * (Math.PI / 180))
    for (let i = 0; i < rec.slope.length; i++) {
      const a = rec.albedo[i]
      if (!sc) col.setXYZ(i, a, a * 0.99, a * 0.97)
      else if (rec.slope[i] > lim) col.setXYZ(i, 1.25, 0.42, 0.45)
      else col.setXYZ(i, 0.6, 1.15, 0.85)
    }
    col.needsUpdate = true
  }
  const build = (cx: number, cz: number): ChunkRec => {
    const N = CH_RES + 1
    const step = CHUNK / CH_RES
    const x0 = cx * CHUNK
    const z0 = cz * CHUNK
    // heights with a one-sample border so normals and slopes match across chunk seams
    const G = new Float32Array((N + 2) * (N + 2))
    for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) G[(j + 1) * (N + 2) + (i + 1)] = T.h(x0 + i * step, z0 + j * step)
    const at = (i: number, j: number) => G[(j + 1) * (N + 2) + (i + 1)]
    const pos = new Float32Array(N * N * 3)
    const nor = new Float32Array(N * N * 3)
    const uv = new Float32Array(N * N * 2)
    const slope = new Float32Array(N * N)
    const alb = new Float32Array(N * N)
    const rimBand = T.n === 1
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i
        const X = x0 + i * step
        const Z = z0 + j * step
        const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * step)
        const gz = (at(i, j + 1) - at(i, j - 1)) / (2 * step)
        pos.set([X, at(i, j), Z], k * 3)
        const l = Math.hypot(gx, 1, gz)
        nor.set([-gx / l, 1 / l, -gz / l], k * 3)
        uv.set([X / WORLD, Z / WORLD], k * 2)
        slope[k] = rimBand && Math.abs(Math.hypot(X, Z) - T.x.R) < 3 ? 99 : Math.hypot(gx, gz)
        alb[k] = albedo(X, Z)
      }
    }
    const idx: number[] = []
    for (let j = 0; j < CH_RES; j++)
      for (let i = 0; i < CH_RES; i++) {
        const a0 = j * N + i
        idx.push(a0, a0 + N, a0 + 1, a0 + 1, a0 + N, a0 + N + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3))
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3))
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * N * 3), 3))
    g.setIndex(idx)
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, groundMat)
    mesh.receiveShadow = true
    mesh.castShadow = true
    const list = T.rocksIn(cx, cz)
    const rk = list.length ? rockInstances(list) : null
    const rec: ChunkRec = { mesh, rocks: rk, slope, albedo: alb, cx, cz }
    paint(rec)
    return rec
  }
  const disposeRec = (rec: ChunkRec) => {
    ground.current?.remove(rec.mesh)
    rec.mesh.geometry.dispose()
    if (rec.rocks) {
      ground.current?.remove(rec.rocks)
      rec.rocks.dispose()
    }
  }
  // new terrain (seed or model change): drop everything
  useEffect(() => {
    const map = chunks.current
    return () => {
      map.forEach(disposeRec)
      map.clear()
    }
  }, [T]) // eslint-disable-line react-hooks/exhaustive-deps
  // scanner on/off or rover mode: repaint what is loaded
  useEffect(() => {
    chunks.current.forEach(paint)
  }, [scan, roverMode]) // eslint-disable-line react-hooks/exhaustive-deps
  const stream = (fx: number, fz: number, budget: number) => {
    const g = ground.current
    if (!g) return
    const ci = Math.floor(fx / CHUNK)
    const cj = Math.floor(fz / CHUNK)
    const want: [number, number, number][] = []
    for (let a = -VIEW; a <= VIEW; a++)
      for (let b = -VIEW; b <= VIEW; b++) if (a * a + b * b <= VIEW * VIEW + 1) want.push([ci + a, cj + b, a * a + b * b])
    want.sort((p, q) => p[2] - q[2])
    let made = 0
    for (const [cx, cz] of want) {
      const key = cx + "," + cz
      if (chunks.current.has(key)) continue
      const rec = build(cx, cz)
      chunks.current.set(key, rec)
      g.add(rec.mesh)
      if (rec.rocks) g.add(rec.rocks)
      if (++made >= budget) break
    }
    chunks.current.forEach((rec, key) => {
      if ((rec.cx - ci) ** 2 + (rec.cz - cj) ** 2 > (VIEW + 1.5) ** 2) {
        disposeRec(rec)
        chunks.current.delete(key)
      }
    })
  }

  // ---------- markers ----------
  // a flat ring bent onto the terrain, so zone markings follow the crater floor
  const drape = useMemo(() => {
    const cache = new Map<string, THREE.BufferGeometry>()
    return (inner: number, outer: number, lift: number) => {
      const key = `${inner}|${outer}|${lift}`
      let g = cache.get(key)
      if (!g) {
        g = new THREE.RingGeometry(inner, outer, 160, Math.max(1, Math.ceil((outer - inner) / 2)))
        g.rotateX(-Math.PI / 2)
        const pos = g.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) pos.setY(i, T.h(pos.getX(i), pos.getZ(i)) + lift)
        cache.set(key, g)
      }
      return g
    }
  }, [T])
  const zoneRings = useMemo(() => {
    const a = analyse(T.n, T.x)
    const out: { key: string; inner: number; outer: number; ok: boolean; beacon: number }[] = []
    for (const s of a.sites) {
      if (s.key === "floor")
        out.push({ key: "floor", inner: 0, outer: s.rho, ok: s.reachable, beacon: s.rho * 0.6 })
      if (s.key === "wall")
        out.push({ key: "wall", inner: s.rho, outer: s.rho + 18, ok: s.reachable, beacon: s.rho + 9 })
    }
    return out
  }, [T])



  // ---------- sound ----------
  const engine = useMemo(() => loop("engine"), [])
  const motor = useMemo(() => loop("motor"), [])
  useEffect(
    () => () => {
      engine.stop()
      motor.stop()
    },
    [engine, motor],
  )
  const gotRef = useRef(0)

  // ---------- refs ----------
  const lander = useRef<THREE.Group>(null)
  const burn = useRef(0)
  const rover = useRef<THREE.Group>(null)
  const spin = useRef(0)
  const radar = useRef<THREE.Mesh>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const plume = useRef<THREE.PointLight>(null)
  const ice = useRef<(THREE.Group | null)[]>([])
  const trail = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 4000), 3))
    g.setDrawRange(0, 0)
    return g
  }, [])
  const trailN = useRef(0)
  const trailLine = useMemo(
    () => new THREE.Line(trail, new THREE.LineBasicMaterial({ color: "#8b7cff", transparent: true, opacity: 0.8 })),
    [trail],
  )
  const headlight = useRef<THREE.SpotLight>(null)
  const lastPhase = useRef(game.current.phase)

  // dust
  const DUST = 500
  const dust = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DUST * 3).fill(-999), 3))
    return { g, v: new Float32Array(DUST * 3), life: new Float32Array(DUST), next: 0 }
  }, [])

  useEffect(() => {
    scene.fog = new THREE.Fog("#03040a", 300, 610) // the streamed edge melts into the dark
    return () => {
      scene.fog = null
    }
  }, [scene])

  const tmp = useMemo(
    () => ({
      q: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      v: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      look: new THREE.Vector3(),
      camPos: new THREE.Vector3(),
      camLook: new THREE.Vector3(),
    }),
    [],
  )

  useFrame((state, rawDt) => {
    const g = game.current
    const k = keys.current
    const dt = Math.min(rawDt, 1 / 30)
    const c = cam.current

    // ---------- step ----------
    if (g.phase === "descent") {
      const yawF = [-Math.cos(g.yaw), -Math.sin(g.yaw)]
      const yawR = [Math.sin(g.yaw), -Math.cos(g.yaw)]
      const iy = (down(k, "KeyW", "ArrowUp") ? 1 : 0) - (down(k, "KeyS", "ArrowDown") ? 1 : 0)
      const ix = (down(k, "KeyD", "ArrowRight") ? 1 : 0) - (down(k, "KeyA", "ArrowLeft") ? 1 : 0)
      const thrust = down(k, "Space", "Thrust") ? 1 : 0
      const assist = down(k, "ShiftLeft", "ShiftRight", "Assist")
      stepLander(g, T, { fx: yawF[0] * iy + yawR[0] * ix, fz: yawF[1] * iy + yawR[1] * ix, thrust, assist }, dt)
    } else if (g.phase === "rover") {
      const drive = (down(k, "KeyW", "ArrowUp") ? 1 : 0) - (down(k, "KeyS", "ArrowDown") ? 1 : 0)
      const steer = (down(k, "KeyD", "ArrowRight") ? 1 : 0) - (down(k, "KeyA", "ArrowLeft") ? 1 : 0)
      stepRover(g, T, { drive, steer }, dt, (k) => sfx.bump(k))
      spin.current += (g.rv.sp * dt) / 0.12
      // breadcrumb trail
      const n = trailN.current
      const pos = trail.attributes.position as THREE.BufferAttribute
      const lx = n ? pos.getX(n - 1) : 1e9
      const lz = n ? pos.getZ(n - 1) : 1e9
      if (n < 4000 && Math.hypot(g.rv.x - lx, g.rv.z - lz) > 0.8) {
        pos.setXYZ(n, g.rv.x, T.h(g.rv.x, g.rv.z) + 0.08, g.rv.z)
        trailN.current = n + 1
        trail.setDrawRange(0, n + 1)
        pos.needsUpdate = true
      }
    }
    if (g.phase !== lastPhase.current) {
      lastPhase.current = g.phase
      if (g.phase === "landed") {
        sfx.touchdown()
        setTimeout(sfx.success, 260)
      }
      if (g.phase === "crashed") sfx.crash()
      if (g.phase === "done") sfx.success()
      onPhase(g.phase)
    }

    // engine roar follows the throttle, the rover motor follows its speed
    engine.set(g.phase === "descent" ? g.burn : 0)
    motor.set(g.phase === "rover" ? Math.min(1, Math.abs(g.rv.sp) / 5) : 0)
    const got = g.rv.got.filter(Boolean).length
    if (got > gotRef.current) sfx.pickup()
    gotRef.current = got

    // ---------- lander pose ----------
    const L = lander.current
    if (L) {
      L.position.set(g.p[0], g.p[1], g.p[2])
      const a = Math.hypot(g.tilt[0], g.tilt[1])
      const s = a > 1e-6 ? Math.sin(a) / a : 0
      tmp.v.set(g.tilt[0] * s, Math.cos(a), g.tilt[1] * s).normalize()
      if (g.phase === "crashed") tmp.v.set(0.55, 0.6, 0.3).normalize()
      tmp.q.setFromUnitVectors(tmp.up, tmp.v)
      L.quaternion.slerp(tmp.q, g.phase === "crashed" ? 0.06 : 1)
      burn.current = g.burn * 1.3
    }
    if (plume.current) plume.current.intensity = g.burn * 400
    if (spot.current) {
      spot.current.intensity = g.phase === "descent" ? 2500 : 0
      spot.current.target.position.set(g.p[0], g.p[1] - 20, g.p[2])
      spot.current.target.updateMatrixWorld()
    }

    // radar ring: the project's landing test, live under the lander
    const rd = radar.current
    if (rd) {
      const show = g.phase === "descent" || g.phase === "count" || g.phase === "brief"
      rd.visible = show
      if (show) {
        const gy = T.h(g.p[0], g.p[2])
        rd.position.set(g.p[0], gy + 0.25, g.p[2])
        const ok = T.pad(g.p[0], g.p[2]).ok
        ;(rd.material as THREE.MeshBasicMaterial).color.set(ok ? "#7cf0c4" : "#ff5d6c")
        const agl = g.p[1] - gy
        ;(rd.material as THREE.MeshBasicMaterial).opacity = Math.min(0.9, 0.35 + 30 / Math.max(agl, 1))
      }
    }

    // ---------- dust ----------
    const agl = g.p[1] - T.h(g.p[0], g.p[2])
    const dp = dust.g.attributes.position as THREE.BufferAttribute
    if (g.burn > 0 && agl < 35) {
      const spawn = Math.floor(g.burn * (1 - agl / 35) * 14)
      for (let s = 0; s < spawn; s++) {
        const i = dust.next
        dust.next = (dust.next + 1) % DUST
        const ang = Math.random() * Math.PI * 2
        const sp = 10 + Math.random() * 18
        const gx = g.p[0] + Math.cos(ang) * 1.5
        const gz = g.p[2] + Math.sin(ang) * 1.5
        dp.setXYZ(i, gx, T.h(gx, gz) + 0.3, gz)
        dust.v[i * 3] = Math.cos(ang) * sp
        dust.v[i * 3 + 1] = 0.6 + Math.random() * 2
        dust.v[i * 3 + 2] = Math.sin(ang) * sp
        dust.life[i] = 1.4 + Math.random()
      }
    }
    for (let i = 0; i < DUST; i++) {
      if (dust.life[i] <= 0) continue
      dust.life[i] -= dt
      // no air: dust flies on ballistic arcs, no billowing
      dust.v[i * 3 + 1] -= T.x.g * dt
      dp.setXYZ(
        i,
        dp.getX(i) + dust.v[i * 3] * dt,
        dp.getY(i) + dust.v[i * 3 + 1] * dt,
        dp.getZ(i) + dust.v[i * 3 + 2] * dt,
      )
      if (dust.life[i] <= 0) dp.setXYZ(i, 0, -999, 0)
    }
    dp.needsUpdate = true

    // ---------- rover pose ----------
    const R = rover.current
    if (R) {
      R.visible = g.phase === "rover" || g.phase === "done"
      const r = g.rv
      const [gx, gz] = T.grad(r.x, r.z)
      const up = tmp.v.set(-gx, 1, -gz).normalize()
      const fwd = new THREE.Vector3(Math.cos(r.hd), 0, Math.sin(r.hd))
      fwd.addScaledVector(up, -fwd.dot(up)).normalize()
      const side = new THREE.Vector3().crossVectors(fwd, up)
      tmp.m.makeBasis(fwd, up, side)
      R.quaternion.setFromRotationMatrix(tmp.m)
      R.position.set(r.x, T.h(r.x, r.z), r.z)
      const H = headlight.current
      if (H) {
        H.target.position.set(r.x + Math.cos(r.hd) * 8, T.h(r.x, r.z), r.z + Math.sin(r.hd) * 8)
        H.target.updateMatrixWorld()
      }
    }

    // ice
    const t = state.clock.elapsedTime
    T.ice.forEach(([ix, iz], i) => {
      const o = ice.current[i]
      if (!o) return
      const got = g.rv.got[i]
      o.visible = !got
      o.position.set(ix, T.h(ix, iz) + 0.9 + Math.sin(t * 2 + i) * 0.18, iz)
      o.rotation.y = t * 0.8 + i
    })

    // ---------- camera ----------
    const camera = state.camera
    const focus = tmp.look
    let dist = 38
    let height = 15
    let yaw = g.yaw
    if (g.phase === "rover" || g.phase === "done") {
      focus.set(g.rv.x, T.h(g.rv.x, g.rv.z) + 1, g.rv.z)
      dist = 9
      height = 4
      yaw = g.rv.hd + Math.PI + c.drag
    } else if (g.phase === "brief" || g.phase === "count") {
      focus.set(g.p[0] * 0.55, 10, 0)
      dist = 330
      height = 170
      yaw = g.yaw + t * 0.05
    } else {
      // high up, pull back to show the crater; near the ground, close in on the legs
      const agl = Math.max(0, g.p[1] - T.h(g.p[0], g.p[2]))
      focus.set(g.p[0], g.p[1] - agl * 0.18, g.p[2])
      dist = 24 + agl * 0.38
      height = 7 + agl * 0.22
      if (g.phase !== "descent") {
        yaw = g.yaw + t * 0.12
        dist = 30
        height = 10
      }
    }
    dist *= c.zoom
    height *= c.zoom
    tmp.camPos.set(focus.x + Math.cos(yaw) * dist, focus.y + height, focus.z + Math.sin(yaw) * dist)
    // keep the camera above ground
    const ch = T.h(tmp.camPos.x, tmp.camPos.z) + 2
    if (tmp.camPos.y < ch) tmp.camPos.y = ch
    const lerp = g.phase === "brief" ? 0.02 : 1 - Math.exp(-dt * 4)
    camera.position.lerp(tmp.camPos, lerp)
    tmp.camLook.lerp(focus, lerp * 1.5)
    camera.lookAt(tmp.camLook)

    // stream terrain around whatever we are looking at (more chunks per frame while the world fills in)
    stream(focus.x, focus.z, chunks.current.size < 12 ? 6 : 2)

    // sun shadow box follows whatever we are looking at
    const S = sun.current
    if (S) {
      S.position.copy(focus).addScaledVector(SUN, 500)
      S.target.position.copy(focus)
      S.target.updateMatrixWorld()
    }
  })

  const earthPos = useMemo(() => new THREE.Vector3(0.55, 0.16, 0.82).normalize().multiplyScalar(2600), [])
  const sunPos = useMemo(() => SUN.clone().multiplyScalar(2800), [])

  return (
    <>
      <color attach="background" args={["#03040a"]} />
      <Starfield radius={3200} count={3000} />
      {/* Earth hangs low over the south-pole horizon */}
      <mesh position={earthPos} rotation={[0.3, 2.2, 0.2]}>
        <sphereGeometry args={[70, 48, 32]} />
        <meshStandardMaterial map={earth} roughness={0.75} metalness={0} fog={false} />
      </mesh>
      <sprite position={earthPos} scale={[230, 230, 1]}>
        <spriteMaterial map={glow} color="#5aa0ff" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <sprite position={sunPos} scale={[420, 420, 1]}>
        <spriteMaterial map={sunGlow} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>

      <ambientLight intensity={0.025} />
      {/* no air: hard sun, black shadows, a faint blue fill from earthshine */}
      <hemisphereLight args={["#6f86c4", "#1a160f", 0.16]} />
      <directionalLight
        ref={sun}
        intensity={3.8}
        color="#fff6ea"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-160}
        shadow-camera-right={160}
        shadow-camera-top={160}
        shadow-camera-bottom={-160}
        shadow-camera-near={10}
        shadow-camera-far={1200}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
      />

      <group ref={ground} />

      {/* aim point and candidate sites */}
      <group position={[T.x.rho0, T.h(T.x.rho0, 0) + 0.2, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.2, 4, 48]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.7} />
        </mesh>
      </group>
      {/* allowed landing zones: every centre inside lands the whole circle on safe ground */}
      {zoneRings.map((zr) => (
        <group key={zr.key}>
          <mesh geometry={drape(zr.inner, zr.outer, 0.3)}>
            <meshBasicMaterial color={zr.ok ? "#4fd1a5" : "#ff4f6d"} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          {[zr.inner, zr.outer].filter((r) => r > 0.5).map((r) => (
            <mesh key={r} geometry={drape(r - 0.4, r, 0.35)}>
              <meshBasicMaterial color={zr.ok ? "#7cf0c4" : "#ff4f6d"} transparent opacity={0.9} side={THREE.DoubleSide} />
            </mesh>
          ))}
          <mesh position={[zr.beacon, T.h(zr.beacon, 0) + 40, 0]}>
            <cylinderGeometry args={[0.5, 0.5, 80, 8, 1, true]} />
            <meshBasicMaterial color={zr.ok ? "#7cf0c4" : "#ff4f6d"} transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      ))}

      <mesh ref={radar} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[T.x.rL - 0.5, T.x.rL, 64]} />
        <meshBasicMaterial color="#7cf0c4" transparent opacity={0.8} depthWrite={false} />
      </mesh>

      <group ref={lander}>
        <Lander burnRef={burn} />
        <pointLight ref={plume} position={[0, -0.6, 0]} color="#ffb35c" distance={40} decay={2} intensity={0} />
        <spotLight ref={spot} position={[0, 0.2, 0]} angle={0.5} penumbra={0.6} distance={220} decay={2} color="#dfe8ff" />
      </group>

      <group ref={rover} visible={false} scale={1.6}>
        <Rover spinRef={spin} />
        <spotLight ref={headlight} position={[0.5, 0.6, 0]} angle={0.6} penumbra={0.7} distance={40} decay={1.5} intensity={60} color="#e6eeff" />
      </group>
      <primitive object={trailLine} />

      {T.ice.map((_, i) => (
        <group key={i} ref={(o) => { ice.current[i] = o }}>
          <mesh>
            <octahedronGeometry args={[0.55, 0]} />
            <meshStandardMaterial color="#bff4ff" emissive="#59d8ff" emissiveIntensity={2.2} roughness={0.15} metalness={0.1} />
          </mesh>
          <sprite scale={[4, 4, 1]}>
            <spriteMaterial map={glow} color="#59d8ff" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <pointLight color="#59d8ff" intensity={30} distance={14} decay={2} />
        </group>
      ))}

      <points geometry={dust.g}>
        <pointsMaterial map={glow} color="#d9d2c4" size={1.6} transparent opacity={0.7} depthWrite={false} sizeAttenuation />
      </points>
    </>
  )
}
