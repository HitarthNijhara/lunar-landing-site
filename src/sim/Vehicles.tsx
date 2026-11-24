import { useFrame } from "@react-three/fiber"
import { forwardRef, useMemo, useRef } from "react"
import * as THREE from "three"

// Geometric models at true size in metres, with the origin on the ground under the vehicle.
// The lander's footpads sit on a 3 m span, the leg span L used by the report's bending limit.

const gold = new THREE.MeshStandardMaterial({
  color: "#c79a3c",
  metalness: 0.75,
  roughness: 0.38,
})
const silver = new THREE.MeshStandardMaterial({
  color: "#c9ced8",
  metalness: 0.8,
  roughness: 0.3,
})
const dark = new THREE.MeshStandardMaterial({
  color: "#2a2f3a",
  metalness: 0.5,
  roughness: 0.55,
})
const cell = new THREE.MeshStandardMaterial({
  color: "#1d2c5a",
  metalness: 0.4,
  roughness: 0.25,
  emissive: "#0b1430",
})
const white = new THREE.MeshStandardMaterial({
  color: "#e7e9ee",
  metalness: 0.1,
  roughness: 0.6,
})

const PAD_R = 1.5 // footpad radius from centre: 3 m span
const BODY_Y0 = 0.85
const BODY_H = 1.15
const BODY_R = 0.95

function Strut({
  a,
  b,
  r = 0.035,
}: {
  a: THREE.Vector3
  b: THREE.Vector3
  r?: number
}) {
  const { pos, quat, len } = useMemo(() => {
    const d = b.clone().sub(a)
    const len = d.length()
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      d.normalize(),
    )
    return { pos: a.clone().add(b).multiplyScalar(0.5), quat, len }
  }, [a, b])
  return (
    <mesh position={pos} quaternion={quat} material={silver} castShadow>
      <cylinderGeometry args={[r, r, len, 8]} />
    </mesh>
  )
}

function Leg({ angle }: { angle: number }) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const v = (r: number, y: number) => new THREE.Vector3(r * c, y, r * s)
  const pts = useMemo(
    () => ({
      pad: v(PAD_R, 0.09),
      top: v(BODY_R * 0.92, BODY_Y0 + 0.35),
      low: v(BODY_R * 0.8, BODY_Y0),
    }),
    [angle],
  )
  return (
    <group>
      <Strut a={pts.pad} b={pts.top} r={0.045} />
      <Strut a={pts.pad} b={pts.low} r={0.03} />
      <mesh
        position={[PAD_R * c, 0.03, PAD_R * s]}
        material={silver}
        castShadow
      >
        <cylinderGeometry args={[0.2, 0.24, 0.06, 16]} />
      </mesh>
    </group>
  )
}

// `burnRef` holds thrust as a multiple of lunar weight (0 = engine off); the flame scales with it.
export const Lander = forwardRef<THREE.Group, { burnRef: { current: number } }>(
  function Lander({ burnRef }, ref) {
    const flame = useRef<THREE.Group>(null)
    const light = useRef<THREE.PointLight>(null)
    useFrame(({ clock }) => {
      const b = burnRef.current
      const f = flame.current
      if (!f) return
      f.visible = b > 0.01
      const flick =
        0.88 +
        0.12 *
          Math.sin(clock.elapsedTime * 63) *
          Math.sin(clock.elapsedTime * 37)
      f.scale.set(1, b * flick, 1)
      if (light.current) light.current.intensity = b > 0.01 ? 18 * b * flick : 0
    })
    return (
      <group ref={ref}>
        {[45, 135, 225, 315].map((d) => (
          <Leg key={d} angle={(d * Math.PI) / 180} />
        ))}
        {/* Octagonal bus wrapped in gold foil */}
        <mesh
          position={[0, BODY_Y0 + BODY_H / 2, 0]}
          material={gold}
          castShadow
        >
          <cylinderGeometry args={[BODY_R, BODY_R, BODY_H, 8]} />
        </mesh>
        <mesh
          position={[0, BODY_Y0 + BODY_H + 0.03, 0]}
          material={silver}
          castShadow
        >
          <cylinderGeometry args={[BODY_R * 1.04, BODY_R * 1.04, 0.06, 8]} />
        </mesh>
        {/* Solar panel on one face */}
        <mesh
          position={[BODY_R * 0.93, BODY_Y0 + BODY_H / 2, 0]}
          rotation={[0, 0, 0]}
          material={cell}
        >
          <boxGeometry args={[0.03, BODY_H * 0.8, 0.7]} />
        </mesh>
        {/* Propellant tanks */}
        {[-0.4, 0.4].map((z) => (
          <mesh
            key={z}
            position={[-0.25, BODY_Y0 + BODY_H + 0.22, z]}
            material={white}
            castShadow
          >
            <sphereGeometry args={[0.2, 16, 12]} />
          </mesh>
        ))}
        {/* Antenna mast and dish */}
        <mesh position={[0.35, BODY_Y0 + BODY_H + 0.3, 0]} material={silver}>
          <cylinderGeometry args={[0.02, 0.02, 0.55, 6]} />
        </mesh>
        <mesh
          position={[0.35, BODY_Y0 + BODY_H + 0.6, 0]}
          rotation={[0, 0, -0.7]}
          material={white}
          castShadow
        >
          <sphereGeometry args={[0.24, 20, 8, 0, Math.PI * 2, 0, 0.9]} />
        </mesh>
        {/* Engine bell */}
        <mesh position={[0, BODY_Y0 - 0.17, 0]} material={dark}>
          <cylinderGeometry args={[0.13, 0.27, 0.34, 20, 1, true]} />
        </mesh>
        <group ref={flame} position={[0, BODY_Y0 - 0.34, 0]} visible={false}>
          {/* Cones point down from the nozzle exit; length scales with thrust */}
          <mesh position={[0, -0.9, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.26, 1.8, 20, 1, true]} />
            <meshBasicMaterial
              color="#ff9a3d"
              transparent
              opacity={0.55}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, -0.45, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.15, 0.9, 16, 1, true]} />
            <meshBasicMaterial
              color="#fff1c2"
              transparent
              opacity={0.9}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <pointLight
            ref={light}
            color="#ffb060"
            distance={14}
            decay={1.6}
            position={[0, -0.6, 0]}
          />
        </group>
      </group>
    )
  },
)

export const WHEEL_R = 0.12
const WHEEL_X = [-0.36, 0, 0.36]
const WHEEL_Z = 0.42

// The outer group sits on the axle; the inner group (forwarded) spins about the axle.
const Wheel = forwardRef<THREE.Group, { x: number; z: number }>(function Wheel(
  { x, z },
  ref,
) {
  return (
    <group position={[x, WHEEL_R, z]}>
      <group ref={ref}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={silver} castShadow>
          <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.09, 18]} />
        </mesh>
        {/* Grousers make the rotation visible */}
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0]}
              rotation={[0, 0, a]}
              material={dark}
            >
              <boxGeometry args={[0.025, 0.035, 0.1]} />
            </mesh>
          )
        })}
      </group>
    </group>
  )
})

// Six-wheeled rocker-bogie rover, about 0.9 m long. Local +X is forward.
export const Rover = forwardRef<THREE.Group, { spinRef: { current: number } }>(
  function Rover({ spinRef }, ref) {
    const wheels = useRef<(THREE.Group | null)[]>([])
    useFrame(() => {
      for (const w of wheels.current) if (w) w.rotation.z = -spinRef.current
    })
    return (
      <group ref={ref}>
        {WHEEL_X.flatMap((x, i) =>
          [-WHEEL_Z, WHEEL_Z].map((z, k) => (
            <Wheel
              key={`${x}${z}`}
              x={x}
              z={z}
              ref={(g) => {
                wheels.current[i * 2 + k] = g
              }}
            />
          )),
        )}
        {/* Rocker-bogie arms */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh
              position={[0, 0.27, s * 0.37]}
              rotation={[0, 0, 0.08]}
              material={silver}
            >
              <boxGeometry args={[0.8, 0.03, 0.03]} />
            </mesh>
            {WHEEL_X.map((x) => (
              <mesh key={x} position={[x, 0.19, s * 0.37]} material={silver}>
                <boxGeometry args={[0.025, 0.16, 0.025]} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Chassis */}
        <mesh position={[0, 0.38, 0]} material={gold} castShadow>
          <boxGeometry args={[0.78, 0.2, 0.6]} />
        </mesh>
        {/* Solar panel tilted on its hinge */}
        <group position={[-0.39, 0.49, 0]} rotation={[0, 0, -0.5]}>
          <mesh position={[0.36, 0, 0]} material={cell} castShadow>
            <boxGeometry args={[0.72, 0.02, 0.62]} />
          </mesh>
        </group>
        {/* Navigation camera mast */}
        <mesh position={[0.3, 0.6, 0]} material={silver}>
          <cylinderGeometry args={[0.015, 0.015, 0.25, 6]} />
        </mesh>
        <mesh position={[0.32, 0.74, 0]} material={dark} castShadow>
          <boxGeometry args={[0.07, 0.06, 0.18]} />
        </mesh>
      </group>
    )
  },
)
