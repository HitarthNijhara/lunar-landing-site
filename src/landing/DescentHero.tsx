import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber"
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing"
import { ToneMappingMode } from "postprocessing"
import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"
import { makeTerrain } from "../game/sim"
import { groundMaterial, rocks } from "../game/textures"
import { sfx } from "../sound"
import { REPORT, analyse, descent, divert, fmt, lateral, vertical } from "../model"
import { Starfield } from "../sim/common"
import { Lander } from "../sim/Vehicles"
import { MoonStill, Safe3D } from "../components/Safe3D"
import { Decode, type Seg } from "../components/Decode"

// A scroll-driven film: orbit → south pole → the report's crater → slope scan → the actual 15 s
// powered descent to Site A. Scroll position is mission time; nothing here is keyframed by hand
// except the camera, every number is the model's.

const base = import.meta.env.BASE_URL
const X = REPORT
const A2 = analyse(2, X)
const SITE_A = A2.sites.find((s) => s.key === "floor")!
const DS = descent(X)
const DV = divert(SITE_A.D, X)

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const SWAP = 0.46 // moon → crater cut (hidden by a fade to black)
const DESC0 = 0.68 // descent starts
const DESC1 = 0.97 // touchdown

function landerState(p: number) {
  const t = seg(p, DESC0, DESC1) * DS.T
  const gA = makeH(SITE_A.rho)
  const x = X.rho0 - lateral(t, SITE_A.D, DS.T)
  const y = gA + Math.max(0, vertical(t, X))
  const tilt = t <= 0 || t >= DS.T ? 0 : t < DS.T / 2 ? DV.psi : -DV.psi
  const vs = X.w0 - DS.q * t
  const fuel = X.m0 * (1 - Math.exp((-DV.a * t) / X.c))
  return { t, x, y, alt: Math.max(0, vertical(t, X)), tilt, vs, fuel, gA }
}
const terrain = makeTerrain(2, X)
function makeH(rho: number) {
  return terrain.h(rho, 0)
}

// ---------------------------------------------------------------------------------------------

function MoonStage({ pRef }: { pRef: React.RefObject<number> }) {
  const [color, height] = useLoader(THREE.TextureLoader, [`${base}textures/moon_color_2k.jpg`, `${base}textures/moon_height.jpg`])
  color.colorSpace = THREE.SRGBColorSpace
  color.anisotropy = 8
  const g = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  useFrame((s, dt) => {
    const p = pRef.current
    if (!g.current || !spin.current) return
    g.current.visible = p < SWAP
    const k = ease(seg(p, 0.14, 0.44))
    // tip the south pole toward the camera as we fall
    g.current.rotation.x = lerp(-0.42, -Math.PI / 2 + 0.32, k)
    g.current.rotation.z = lerp(-0.2, 0, k)
    spin.current.rotation.y += dt * 0.05 * (1 - k)
    if (ring.current) {
      const q = (s.clock.elapsedTime % 2) / 2
      ring.current.scale.setScalar(1 + q * 6)
      ;(ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - q) * (1 - k)
    }
  })
  const pole = new THREE.Vector3(0, -2.003, 0)
  return (
    <group ref={g}>
      <group ref={spin}>
        <mesh>
          <sphereGeometry args={[2, 256, 128]} />
          <meshStandardMaterial map={color} displacementMap={height} displacementScale={0.045} bumpMap={height} bumpScale={6} roughness={1} />
        </mesh>
      </group>
      <mesh ref={ring} position={pole} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.03, 0.04, 40]} />
        <meshBasicMaterial color="#7cf0c4" transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

const overlayMat = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    uniforms: { uR: { value: 0 }, uA: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSafe;
      varying float vSafe;
      varying vec2 vXZ;
      void main() {
        vSafe = aSafe;
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uR;
      uniform float uA;
      varying float vSafe;
      varying vec2 vXZ;
      void main() {
        float d = length(vXZ);
        if (d > uR) discard;
        float rim = 1.0 - smoothstep(300.0, 370.0, d);
        vec3 c = mix(vec3(1.0, 0.31, 0.43), vec3(0.31, 0.82, 0.65), vSafe);
        float edge = smoothstep(uR - 14.0, uR, d);
        gl_FragColor = vec4(c + edge * 0.7, rim * uA * (0.32 + edge * 0.55));
      }`,
  })

function CraterStage({ pRef }: { pRef: React.RefObject<number> }) {
  const [macro] = useLoader(THREE.TextureLoader, [`${base}textures/moon_color_2k.jpg`])
  const mat = useMemo(() => groundMaterial({ macro, tile: 760 / 50, transparent: true, vertexColors: true, seed: 9 }), [macro])
  const boulders = useMemo(
    () => rocks(terrain.h, 650, 330, (x, z) => Math.hypot(x, z) < SITE_A.rho + 6 || Math.hypot(x - X.rho0, z) < 10, 21),
    [],
  )
  const SIZE = 760
  const RES = 230
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(SIZE, SIZE, RES, RES)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    const safe = new Float32Array(pos.count)
    const lim = Math.tan(X.slopeDeg * (Math.PI / 180))
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, terrain.h(x, z))
      const [gx, gz] = terrain.grad(x, z)
      safe[i] = Math.hypot(gx, gz) <= lim ? 1 : 0
    }
    const uv = g.attributes.uv as THREE.BufferAttribute
    void uv
    g.setAttribute("aSafe", new THREE.BufferAttribute(safe, 1))
    // fade the square's edges to black so the ground ends in a soft disc
    // RGBA vertex colours: alpha fades to 0 so stars show through past the edge
    const col = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i))
      const f = 1 - Math.min(1, Math.max(0, (r - 280) / 95))
      col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 0.35 + 0.65 * f
      col[i * 4 + 3] = f * f
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 4))
    g.computeVertexNormals()
    return g
  }, [])
  const ov = useMemo(overlayMat, [])
  const grp = useRef<THREE.Group>(null)
  const lander = useRef<THREE.Group>(null)
  const burn = useRef(0)
  const siteRing = useRef<THREE.Mesh>(null)
  const { full, done } = useMemo(() => {
    const pts = Array.from({ length: 90 }, (_, i) => {
      const s = landerState(DESC0 + (i / 89) * (DESC1 - DESC0))
      return new THREE.Vector3(s.x, s.y, 0)
    })
    const g1 = new THREE.BufferGeometry().setFromPoints(pts)
    const g2 = new THREE.BufferGeometry().setFromPoints(pts)
    return {
      full: new THREE.Line(g1, new THREE.LineDashedMaterial({ color: "#ffffff", transparent: true, opacity: 0.25, dashSize: 3, gapSize: 3 })),
      done: new THREE.Line(g2, new THREE.LineBasicMaterial({ color: "#ff7a45" })),
    }
  }, [])
  useEffect(() => {
    full.computeLineDistances()
  }, [full])

  useFrame((s) => {
    const p = pRef.current
    if (grp.current) grp.current.visible = p >= SWAP
    ov.uniforms.uR.value = lerp(0, 420, ease(seg(p, 0.53, 0.66)))
    ov.uniforms.uA.value = lerp(1, 0.55, seg(p, DESC0, DESC0 + 0.1))
    const L = landerState(p)
    if (lander.current) {
      lander.current.position.set(L.x, L.y, 0)
      lander.current.rotation.z = (L.tilt * Math.PI) / 180
    }
    burn.current = L.t > 0 && L.t < DS.T ? 1.3 : 0
    const prog = seg(p, DESC0, DESC1)
    done.geometry.setDrawRange(0, Math.max(0, Math.floor(prog * 90)))
    if (siteRing.current) {
      const m = siteRing.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.55 + 0.45 * Math.sin(s.clock.elapsedTime * 4) * (prog > 0.98 ? 1 : 0.3)
    }
  })

  return (
    <group ref={grp} visible={false}>
      <mesh geometry={geo} receiveShadow castShadow>
        <primitive object={mat} attach="material" />
      </mesh>
      <mesh geometry={geo} material={ov} renderOrder={1} />
      {/* aim point, Site A, Site B */}
      <mesh position={[X.rho0, makeH(X.rho0) + 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4, 5.2, 48]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh ref={siteRing} position={[SITE_A.rho, makeH(SITE_A.rho) + 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[X.rL - 1, X.rL, 64]} />
        <meshBasicMaterial color="#7cf0c4" transparent />
      </mesh>
      {A2.sites
        .filter((q) => q.key === "wall")
        .map((q) => (
          <mesh key={q.key} position={[q.rho, makeH(q.rho) + 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[X.rL - 1, X.rL, 64]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.5} />
          </mesh>
        ))}
      <primitive object={boulders} />
      <primitive object={full} />
      <primitive object={done} />
      <group ref={lander} scale={3}>
        <Lander burnRef={burn} />
        <pointLight position={[0, -0.8, 0]} color="#ffb35c" intensity={60} distance={30} decay={2} />
      </group>
    </group>
  )
}

function Rig({ pRef }: { pRef: React.RefObject<number> }) {
  const { camera } = useThree()
  const sun = useRef<THREE.DirectionalLight>(null)
  const look = useMemo(() => new THREE.Vector3(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const want = useMemo(() => new THREE.Vector3(), [])
  const wantLook = useMemo(() => new THREE.Vector3(), [])
  useFrame((state, dt) => {
    const p = pRef.current
    const cam = camera as THREE.PerspectiveCamera
    if (p < SWAP) {
      // orbit: the approach tracks the falling altitude from the first scroll. It barely moves at
      // first and gathers pace (a power curve), and a very slow drift keeps the Moon creeping closer
      // even while the page sits still.
      const a = seg(p, 0, SWAP - 0.01)
      const k = a ** 1.8
      const creep = 0.35 * (1 - Math.exp(-state.clock.elapsedTime / 45)) * (1 - k)
      cam.fov = 35
      cam.near = 0.01
      want.set(0, lerp(0, -0.75, k), lerp(7.4, 4.0, k) - creep)
      wantLook.set(0, lerp(0, -1.05, k), 0)
      // glide rather than jump when the scroll moves in steps
      const damp = 1 - Math.exp(-dt * 2.2)
      if (cam.position.distanceTo(want) > 20) {
        cam.position.copy(want)
        look.copy(wantLook)
      } else {
        cam.position.lerp(want, damp)
        look.lerp(wantLook, damp)
      }
      if (sun.current) {
        // sun high and to the side: the south pole sits in its own permanent shadow
        const kk = ease(seg(p, 0.12, 0.4))
        sun.current.position.set(lerp(-6, -4.5, kk), lerp(1.2, 4.2, kk), lerp(2.2, 0.6, kk))
        sun.current.intensity = 3.6
      }
    } else {
      cam.fov = 45
      cam.near = 0.5
      const L = landerState(p)
      const k3 = ease(seg(p, SWAP, DESC0))
      const P0 = tmp.set(lerp(520, 300, k3), lerp(1100, 300, k3), lerp(760, 330, k3))
      const T0x = lerp(0, 80, k3)
      if (p < DESC0) {
        cam.position.copy(P0)
        look.set(T0x, -15, 0)
      } else {
        const alt = L.alt
        const chase = new THREE.Vector3(L.x + 50 + alt * 0.55, L.y + 14 + alt * 0.35, 70 + alt * 0.5)
        const kb = ease(seg(p, DESC0, DESC0 + 0.07))
        cam.position.lerpVectors(P0, chase, kb)
        look.set(lerp(T0x, L.x, kb), lerp(-15, L.y - alt * 0.25, kb), 0)
      }
      if (sun.current) {
        sun.current.position.set(-420, 120, -300)
        sun.current.intensity = 3.2
      }
    }
    cam.updateProjectionMatrix()
    cam.lookAt(look)
  })
  return (
    <directionalLight
      ref={sun}
      color="#fff2e0"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-420}
      shadow-camera-right={420}
      shadow-camera-top={420}
      shadow-camera-bottom={-420}
      shadow-camera-near={10}
      shadow-camera-far={1600}
      shadow-bias={-0.0004}
      shadow-normalBias={0.8}
    />
  )
}

// ---------------------------------------------------------------------------------------------

type Cap = { a: number; b: number; title: Seg[]; mono?: boolean; body: React.ReactNode; cta?: boolean }

export default function DescentHero({ onPlay, onLearn }: { onPlay: () => void; onLearn: () => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const pRef = useRef(0)
  const [p, setP] = useState(0)
  const [live, setLive] = useState(true)

  useEffect(() => {
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = wrap.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const v = clamp(-r.top / (r.height - innerHeight))
        pRef.current = v
        setP(v)
        setLive(r.bottom > 0 && r.top < innerHeight)
      })
    }
    on()
    addEventListener("scroll", on, { passive: true })
    addEventListener("resize", on)
    return () => {
      removeEventListener("scroll", on)
      removeEventListener("resize", on)
      cancelAnimationFrame(raf)
    }
  }, [])

  const L = landerState(p)
  // altitude readout: log-scale fall from orbit, then the model's own y(t)
  let alt: string
  if (p < SWAP) {
    const km = Math.exp(lerp(Math.log(384400), Math.log(18), ease(seg(p, 0.02, SWAP))))
    alt = `${fmt(km, km < 100 ? 1 : 0)} km`
  } else if (p < DESC0) {
    const m = lerp(2400, X.H, ease(seg(p, SWAP, DESC0)))
    alt = `${fmt(m, 0)} m`
  } else alt = `${fmt(L.alt, 1)} m`

  const caps: Cap[] = [
    {
      a: -1, b: 0.12, 
      title: [["Where, "], ["and whether,", "text-accent"], [" we can land"]],
      body: "One crater, three ways to smooth its rim. Scroll to descend. Every number on the way down comes from our report's equations.",
      cta: true,
    },
    {
      a: 0.17, b: 0.4, 
      title: [["Permanent shadow, "], ["possible ice", "text-accent"]],
      body: "The lunar south pole, 89.9° S. Chandrayaan-3 landed near here in August 2023. Getting there was not the hard part. The ground was.",
    },
    {
      a: 0.49, b: 0.6, 
      title: [["h = −d(1 − ρ²/R²)ⁿ"]],
      mono: true,
      body: "One crater, 200 m across the radius and 40 m deep. n = 1, 2 or 3 gives a C⁰, C¹ or C² rim. Same size, same depth, different decision.",
    },
    {
      a: 0.6, b: 0.69, 
      title: [["Green passes 10°, "], ["red doesn't", "text-red"]],
      body: `The slope test tan θ = |∇h|, run over the whole crater. The aim point sits on a ${fmt(A2.steep.deg)}° wall, so the lander has to move.`,
    },
    {
      a: 0.71, b: 0.93, 
      title: [["Divert "], [`${fmt(SITE_A.D)} m`, "text-accent"], [" to Site A"]],
      body: `A ${fmt(DS.T, 0)} s powered descent. Speed up sideways for ${fmt(DS.T / 2)} s, brake for ${fmt(DS.T / 2)} s. Tilt ${fmt(DV.psi)}°, under the ${X.tiltDeg}° limit.`,
    },
    {
      a: 0.955, b: 2, 
      title: [["Touchdown, "], ["safe", "text-teal"]],
      body: `Site A on the crater floor. ${fmt(DV.fuel, 2)} kg of fuel, and a ${fmt(SITE_A.rover.maxDeg)}° rover route to the ice. Now try it yourself.`,
      cta: true,
    },
  ]
  const stages: [string, number][] = [
    ["orbit", 0],
    ["pole", 0.2],
    ["crater", 0.5],
    ["scan", 0.6],
    ["descent", DESC0],
    ["touchdown", DESC1],
  ]
  const fade = Math.max(0, 1 - Math.abs(p - SWAP) / 0.05)
  const stageNow = stages.reduce((k, [, at], i) => (p >= at ? i : k), 0)
  const lastStage = useRef(stageNow)
  useEffect(() => {
    if (stageNow !== lastStage.current) {
      lastStage.current = stageNow
      sfx.beep()
    }
  }, [stageNow])

  return (
    <div ref={wrap} className="relative h-[620vh]" style={{ marginTop: "-4rem" }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <Safe3D fallback={<MoonStill className="absolute inset-0" />}>
        <Canvas
          shadows
          frameloop={live ? "always" : "never"}
          dpr={[1, 1.75]}
          camera={{ position: [0, 0, 7.4], fov: 35, near: 0.01, far: 8000 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          className="absolute inset-0"
        >
          <color attach="background" args={["#030409"]} />
          <Starfield radius={3000} count={2600} />
          <ambientLight intensity={0.025} />
          <hemisphereLight args={["#6f86c4", "#1a160f", 0.15]} />
          <Rig pRef={pRef} />
          <Suspense fallback={null}>
            <MoonStage pRef={pRef} />
          </Suspense>
          <Suspense fallback={null}>
            <CraterStage pRef={pRef} />
          </Suspense>
          <EffectComposer multisampling={4}>
            <Bloom intensity={0.9} luminanceThreshold={0.85} luminanceSmoothing={0.15} mipmapBlur />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        </Canvas>
        </Safe3D>

        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(0,0,0,0.6))]" />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-r from-black/85 via-black/45 to-transparent md:w-[68%]" />
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[30%] bg-gradient-to-l from-black/55 to-transparent md:block" />
        {/* HUD: scan lines, corner brackets, reticle and sweep */}
        <div className="pointer-events-none absolute inset-0 opacity-60 mix-blend-overlay [background:repeating-linear-gradient(0deg,rgba(255,255,255,0.05)_0_1px,transparent_1px_3px)]" />
        <div className="pointer-events-none absolute inset-x-5 top-20 bottom-5 sm:inset-x-8 sm:top-24 sm:bottom-8" aria-hidden>
          {["top-0 left-0 border-t border-l", "top-0 right-0 border-t border-r", "bottom-0 left-0 border-b border-l", "bottom-0 right-0 border-b border-r"].map((c) => (
            <span key={c} className={`absolute size-6 border-white/35 ${c}`} />
          ))}
        </div>
        {p > SWAP && p < DESC0 + 0.05 && (
          <svg className="pointer-events-none absolute top-1/2 left-1/2 size-[min(46vh,46vw)] -translate-x-1/2 -translate-y-1/2 animate-[spin_40s_linear_infinite] opacity-40" viewBox="-50 -50 100 100" aria-hidden>
            <circle r="48" fill="none" stroke="white" strokeWidth="0.25" strokeDasharray="1 3" />
            <circle r="30" fill="none" stroke="white" strokeWidth="0.2" />
            {[0, 90, 180, 270].map((a) => (
              <line key={a} x1="0" y1="-48" x2="0" y2="-40" stroke="white" strokeWidth="0.5" transform={`rotate(${a})`} />
            ))}
          </svg>
        )}
        {p > 0.52 && p < 0.67 && (
          <div
            className="pointer-events-none absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-teal/15 to-transparent"
            style={{ top: `${seg(p, 0.53, 0.66) * 100}%` }}
          >
            <div className="absolute inset-x-0 top-1/2 h-px bg-teal/60" />
          </div>
        )}
        <div className="pointer-events-none absolute right-14 bottom-14 hidden text-right font-mono text-[0.6875rem] text-white/55 tnum md:block">
          <div>LAT {(-(80 + 9.9 * ease(seg(p, 0, 0.45)))).toFixed(2)}°</div>
          <div>LON {(12.4 * (1 - ease(seg(p, 0, 0.45)))).toFixed(2)}°</div>
          <div>T {p < DESC0 ? "−" + Math.max(0, (DESC0 - p) * 100).toFixed(1) : "+" + L.t.toFixed(1)} s</div>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: fade }} />

        {/* captions */}
        <div className="pointer-events-none absolute inset-0 mx-auto flex max-w-[90rem] items-end px-5 pt-24 pb-28 sm:px-8 md:items-center md:pb-0">
          <div className="relative w-full max-w-[42rem]">
            {caps.map((c, i) => {
              const o = clamp(Math.min((p - c.a) / 0.025, (c.b - p) / 0.025))
              if (o <= 0) return null
              return (
                <div key={i} className="absolute bottom-0 left-0 w-full md:top-1/2 md:bottom-auto md:-translate-y-1/2" style={{ opacity: o, transform: `translateY(${(1 - o) * 16}px)` }}>
                  {i === 0 ? (
                    <h1 className="text-moon hero-halo font-display text-[2.376rem] leading-[0.92] tracking-[-0.02em] text-balance sm:text-[3.78rem] lg:text-[4.68rem]">
                      <Decode segs={c.title} duration={1100} />
                    </h1>
                  ) : (
                    <h2 className={`text-moon hero-halo text-balance ${c.mono ? "font-mono text-[1.6rem] tracking-tight sm:text-[2.4rem]" : "font-display text-[2.016rem] leading-[0.95] tracking-[-0.015em] sm:text-[3.06rem]"}`}>
                      <Decode segs={c.title} />
                    </h2>
                  )}
                  <p className="mt-5 max-w-[42ch] text-[1.0625rem] leading-relaxed text-ink/75">{c.body}</p>
                  {c.cta && (
                    <div className="pointer-events-auto mt-7 flex flex-wrap gap-3">
                      <button onClick={onPlay} className="group inline-flex items-center gap-3 rounded-full bg-ink py-3 pr-3.5 pl-6 font-medium text-bg transition-transform hover:scale-[1.03]">
                        Fly the mission
                        <span className="grid size-7 place-items-center rounded-full bg-bg text-ink transition-transform group-hover:translate-x-0.5">→</span>
                      </button>
                      <button onClick={onLearn} className="rounded-full border border-white/20 bg-black/30 px-6 py-3 backdrop-blur transition-colors hover:border-white/50">
                        Walk through the maths
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* telemetry */}
        <div className="pointer-events-none absolute top-20 right-5 text-right sm:right-8 md:top-1/2 md:-translate-y-1/2">
          <div className="text-[0.75rem] text-faint">Altitude</div>
          <div className="tnum font-mono text-[1.6rem] leading-none sm:text-[2.25rem]">{alt}</div>
          <div className="mt-4 hidden space-y-2.5 md:block">
            {stages.map(([s, at], i) => {
              const next = stages[i + 1]?.[1] ?? 2
              const on = p >= at && p < next
              return (
                <div key={s} className={`flex items-center justify-end gap-3 text-[0.75rem] capitalize transition-colors ${on ? "text-ink" : p > at ? "text-dim" : "text-faint"}`}>
                  {s}
                  <span className={`block h-px transition-all duration-500 ${on ? "w-10 bg-accent" : "w-4 bg-current"}`} />
                </div>
              )
            })}
          </div>
          {p >= DESC0 && (
            <dl className="tnum mt-5 grid grid-cols-[auto_auto] justify-end gap-x-4 gap-y-1 font-mono text-[0.75rem]">
              <dt className="text-faint">t</dt>
              <dd>{L.t.toFixed(1)} s</dd>
              <dt className="text-faint">sink</dt>
              <dd>{Math.max(0, L.vs).toFixed(1)} m/s</dd>
              <dt className="text-faint">tilt</dt>
              <dd>{Math.abs(L.tilt).toFixed(1)}°</dd>
              <dt className="text-faint">fuel</dt>
              <dd>{L.fuel.toFixed(2)} kg</dd>
            </dl>
          )}
        </div>

        {p < 0.03 && (
          <div className="pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[0.75rem] text-dim">
            Scroll to descend
            <span className="block h-10 w-px animate-[drift_1.2s_ease-in-out_infinite_alternate] bg-dim" />
          </div>
        )}
      </div>
    </div>
  )
}
