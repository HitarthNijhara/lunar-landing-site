// Game physics. The ground inside the crater is exactly the report's h(ρ) = −d(1 − ρ²/R²)ⁿ, so the
// landing test the player faces is the project's slope test; the plain outside gets small
// decorative craters so the world is not a billiard table.
import { DEG, height as modelH, type Inputs, type N } from "../model"

export const A_MAX = 5 // full-throttle thrust acceleration (m/s²), ~3 lunar g
export const LIM = {
  vSink: 3.5, // max vertical touchdown speed (m/s)
  vSide: 2.5, // max horizontal touchdown speed (m/s)
  attitude: 12, // max lander tilt at touchdown (°)
}
export const ROVER = {
  drive: 2.6, // m/s²
  vmax: 7, // m/s (time-lapsed: the real rover crawls at cm/s)
  gscale: 3, // slope pull exaggeration so slopes feel like slopes
  battery: 4000, // J of friction work
}
export const WORLD = 900 // m, side of the terrain square
export const LEG_TOL = 0.75 // ° of slope the legs absorb in the game (the maths pages use the strict limit)

function rng(seed: number) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

type Bowl = { x: number; z: number; r: number; dep: number }

export type Terrain = {
  n: N
  x: Inputs
  h: (X: number, Z: number) => number
  grad: (X: number, Z: number) => [number, number]
  slopeDeg: (X: number, Z: number) => number
  /** The project's test: is the whole r_L landing circle on ground ≤ the slope limit? */
  pad: (X: number, Z: number) => { ok: boolean; maxDeg: number; rim: boolean }
  ice: [number, number][]
}

export function makeTerrain(n: N, x: Inputs, seed = 45): Terrain {
  const r = rng(seed)
  const bowls: Bowl[] = []
  for (let i = 0; i < 70; i++) {
    const rad = x.R + 45 + r() * (WORLD / 2 - x.R - 40)
    const a = r() * Math.PI * 2
    const cr = 5 + r() ** 2 * 30
    bowls.push({ x: rad * Math.cos(a), z: rad * Math.sin(a), r: cr, dep: cr * (0.12 + r() * 0.1) })
  }
  const deco = (X: number, Z: number) => {
    let s = 0
    for (const b of bowls) {
      const dx = X - b.x
      const dz = Z - b.z
      const q2 = (dx * dx + dz * dz) / (b.r * b.r)
      if (q2 > 2.1) continue
      const q = Math.sqrt(q2)
      if (q < 1) s += -b.dep * (1 - q2) ** 2 + b.dep * 0.22
      else s += b.dep * 0.22 * (1 - (q - 1) / 0.45) ** 2 * (q < 1.45 ? 1 : 0)
    }
    // gentle swell so the horizon is not ruler-straight
    s += 1.2 * Math.sin(X * 0.011 + 1.3) * Math.cos(Z * 0.013 - 0.4)
    return s
  }
  const fade = (rho: number) => Math.min(1, Math.max(0, (rho - x.R - 20) / 30))
  const h = (X: number, Z: number) => {
    const rho = Math.hypot(X, Z)
    const f = fade(rho)
    return modelH(rho, n, x.R, x.d) + (f > 0 ? f * deco(X, Z) : 0)
  }
  const e = 0.25
  const grad = (X: number, Z: number): [number, number] => [
    (h(X + e, Z) - h(X - e, Z)) / (2 * e),
    (h(X, Z + e) - h(X, Z - e)) / (2 * e),
  ]
  const slopeDeg = (X: number, Z: number) => {
    const [a, b] = grad(X, Z)
    return Math.atan(Math.hypot(a, b)) / DEG
  }
  const pad = (X: number, Z: number) => {
    let maxDeg = slopeDeg(X, Z)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2
      for (const f of [0.5, 1]) {
        maxDeg = Math.max(maxDeg, slopeDeg(X + Math.cos(a) * x.rL * f, Z + Math.sin(a) * x.rL * f))
      }
    }
    const rho = Math.hypot(X, Z)
    // C⁰ rim: the slope is undefined on the corner, so no landing circle may straddle it
    const rim = n === 1 && Math.abs(rho - x.R) < x.rL
    return { ok: maxDeg <= x.slopeDeg + LEG_TOL && !rim, maxDeg, rim }
  }
  const ice: [number, number][] = []
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r() * 0.9
    const rad = 4 + r() * 11
    ice.push([rad * Math.cos(a), rad * Math.sin(a)])
  }
  return { n, x, h, grad, slopeDeg, pad, ice }
}

// ---------------------------------------------------------------------------------------------

export type Phase = "brief" | "count" | "descent" | "landed" | "crashed" | "rover" | "done"

export type Game = {
  phase: Phase
  t: number
  // lander
  p: [number, number, number]
  v: [number, number, number]
  tilt: [number, number] // tilt vector (x, z) in radians
  mass: number
  burn: number // 0..1 throttle actually applied
  // camera
  yaw: number
  // touchdown report
  td?: {
    vSink: number
    vSide: number
    att: number
    pad: { ok: boolean; maxDeg: number; rim: boolean }
    rho: number
    fuel: number
    why: string[]
  }
  // rover
  rv: { x: number; z: number; hd: number; sp: number; Wf: number; dist: number; maxDeg: number; over: number; got: boolean[]; t: number }
  msg: string
}

export function newGame(x: Inputs, ice: number): Game {
  return {
    phase: "brief",
    t: 0,
    p: [x.rho0, x.H, 0],
    v: [0, -x.w0, 0],
    tilt: [0, 0],
    mass: x.m0,
    burn: 0,
    yaw: 0,
    rv: { x: 0, z: 0, hd: Math.PI, sp: 0, Wf: 0, dist: 0, maxDeg: 0, over: 0, got: Array(ice).fill(false), t: 0 },
    msg: "",
  }
}

export type Input = { fx: number; fz: number; thrust: number; assist?: boolean }

/** Lander: thrust along the tilted axis; mass follows dm/dt = −(a/c)m, the report's Eq. 47. */
export function stepLander(g: Game, T: Terrain, inp: Input, dt: number) {
  const x = T.x
  const fuelLeft = x.fuelKg - (x.m0 - g.mass)
  const maxT = x.tiltDeg * DEG
  // attitude follows the stick with a short lag; the tilt is clamped at the report's 30° limit
  let tx = inp.fx * maxT
  let tz = inp.fz * maxT
  const m = Math.hypot(tx, tz)
  if (m > maxT) {
    tx *= maxT / m
    tz *= maxT / m
  }
  const k = 1 - Math.exp(-dt * 3)
  g.tilt[0] += (tx - g.tilt[0]) * k
  g.tilt[1] += (tz - g.tilt[1]) * k
  const ang = Math.hypot(g.tilt[0], g.tilt[1])
  let thr = inp.thrust
  if (inp.assist) {
    // auto-descent: throttle to hold a sink rate that shrinks with altitude (fast high, ~1.5 m/s at contact)
    const agl = g.p[1] - T.h(g.p[0], g.p[2])
    const vt = -(1.4 + Math.max(0, agl) * 0.09)
    const ayWant = x.g + 1.8 * (vt - g.v[1])
    thr = Math.max(thr, Math.min(1, Math.max(0, ayWant / Math.max(0.3, Math.cos(ang)) / A_MAX)))
  }
  g.burn = fuelLeft > 0 ? thr : 0
  const a = A_MAX * g.burn
  const s = ang > 1e-6 ? Math.sin(ang) / ang : 1
  const ax = a * g.tilt[0] * s
  const az = a * g.tilt[1] * s
  const ay = a * Math.cos(ang) - x.g
  g.v[0] += ax * dt
  g.v[1] += ay * dt
  g.v[2] += az * dt
  g.p[0] += g.v[0] * dt
  g.p[1] += g.v[1] * dt
  g.p[2] += g.v[2] * dt
  if (a > 0) g.mass *= Math.exp((-a * dt) / x.c)
  g.t += dt

  const gy = T.h(g.p[0], g.p[2])
  if (g.p[1] <= gy) {
    g.p[1] = gy
    const vSink = -g.v[1]
    const vSide = Math.hypot(g.v[0], g.v[2])
    const att = ang / DEG
    const pad = T.pad(g.p[0], g.p[2])
    const why: string[] = []
    if (vSink > LIM.vSink) why.push(`Hit the ground at ${vSink.toFixed(1)} m/s. The legs survive ${LIM.vSink} m/s.`)
    if (vSide > LIM.vSide) why.push(`Still sliding sideways at ${vSide.toFixed(1)} m/s (max ${LIM.vSide}).`)
    if (att > LIM.attitude) why.push(`Touched down tilted ${att.toFixed(0)}°. Level out before contact.`)
    if (!pad.ok)
      why.push(
        pad.rim
          ? "The landing circle straddles the C⁰ rim corner, where the slope is undefined."
          : `Ground under the ${x.rL} m landing circle reaches ${pad.maxDeg.toFixed(1)}°, over the ${x.slopeDeg}° limit.`,
      )
    g.td = { vSink, vSide, att, pad, rho: Math.hypot(g.p[0], g.p[2]), fuel: x.m0 - g.mass, why }
    g.v = [0, 0, 0]
    g.burn = 0
    g.phase = why.length ? "crashed" : "landed"
  }
}

/** Rover: friction work W_f = μ m g × distance (report Eq. 38); slopes over the limit lose traction. */
export function stepRover(g: Game, T: Terrain, inp: { drive: number; steer: number }, dt: number) {
  const x = T.x
  const r = g.rv
  const battery = ROVER.battery - r.Wf
  const drive = battery > 0 ? inp.drive : 0
  const [gx, gz] = T.grad(r.x, r.z)
  const fx = Math.cos(r.hd)
  const fz = Math.sin(r.hd)
  const along = gx * fx + gz * fz // tan of grade along the heading
  const sl = Math.atan(Math.hypot(gx, gz)) / DEG
  const slip = sl > x.roverDeg
  r.maxDeg = Math.max(r.maxDeg, sl)
  if (slip) r.over += dt
  const pull = x.g * ROVER.gscale * Math.sin(Math.atan(along))
  let acc = drive * ROVER.drive * (slip ? 0.6 : 1) - pull
  // rolling resistance
  acc -= Math.sign(r.sp) * Math.min(Math.abs(r.sp) / dt, 0.6)
  r.sp = Math.max(-ROVER.vmax * 0.5, Math.min(ROVER.vmax, r.sp + acc * dt))
  r.hd += inp.steer * dt * (1.4 - Math.min(0.8, Math.abs(r.sp) / 10)) * (slip ? 0.4 : 1) * (r.sp < 0 ? -1 : 1)
  let dx = fx * r.sp * dt
  let dz = fz * r.sp * dt
  if (slip) {
    // past the climb limit the wheels lose grip and the rover slides down the fall line
    const gm = Math.hypot(gx, gz) || 1
    const sv = x.g * ROVER.gscale * 0.2 * (sl - x.roverDeg) / 5
    dx -= (gx / gm) * sv * dt
    dz -= (gz / gm) * sv * dt
  }
  const step = Math.hypot(dx, dz)
  r.x += dx
  r.z += dz
  r.dist += step
  r.Wf += x.mu * x.mr * x.g * step
  r.t += dt
  T.ice.forEach(([ix, iz], i) => {
    if (!r.got[i] && Math.hypot(r.x - ix, r.z - iz) < 3) r.got[i] = true
  })
  if (r.got.every(Boolean) || ROVER.battery - r.Wf <= 0) g.phase = "done"
}

export function grade(g: Game, x: Inputs) {
  const td = g.td
  if (!td) return { score: 0, letter: "–" }
  const soft = Math.max(0, LIM.vSink - td.vSink) * 120
  const fuel = Math.max(0, x.fuelKg - td.fuel) * 18
  const sci = Math.max(0, x.R - td.rho) * 2
  const ice = g.rv.got.filter(Boolean).length * 250
  const slipPen = Math.min(400, g.rv.over * 40)
  const score = Math.round(400 + soft + fuel + sci + ice - slipPen)
  const letter = score > 1900 ? "S" : score > 1500 ? "A" : score > 1100 ? "B" : "C"
  return { score, letter }
}
