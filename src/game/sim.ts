// Game physics. The ground inside the crater is exactly the report's h(ρ) = −d(1 − ρ²/R²)ⁿ, so the
// landing test the player faces is the project's slope test; beyond it the world is generated
// without end from a seed, with craters and solid boulders.
import { DEG, analyse, height as modelH, type Inputs, type N } from "../model"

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
export const WORLD = 900 // m, texture-mapping span (the terrain itself is unbounded)
export const LEG_TOL = 0.75 // ° of slope the legs absorb in the game (the maths pages use the strict limit)

// ---------------------------------------------------------------------------------------------
// Infinite terrain. The report's crater sits at the origin exactly as the model defines it; past
// its rim the ground is generated from a seed: rolling swells, craters of every age (fresh ones
// with sharp raised rims and bright ejecta, old softened ones, rare big ones with central peaks)
// and boulder fields. Everything is a pure function of (x, z, seed), so any spot can be rebuilt
// on demand as the player travels.
// ---------------------------------------------------------------------------------------------

export const CELL = 220 // crater cell size (m)
export const CHUNK = 160 // render / rock chunk size (m)

function hash3(a: number, b: number, c: number) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function rngFrom(u: number) {
  let a = Math.floor(u * 2147483645) + 1
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

export type Crater = { x: number; z: number; r: number; dep: number; rim: number; fresh: boolean; peak: number }
export type Rock = { x: number; z: number; y: number; s: number; rot: number }

export type Terrain = {
  n: N
  x: Inputs
  seed: number
  h: (X: number, Z: number) => number
  grad: (X: number, Z: number) => [number, number]
  slopeDeg: (X: number, Z: number) => number
  /** The project's test (whole r_L circle under the slope limit), plus boulders under the legs. */
  pad: (X: number, Z: number) => { ok: boolean; maxDeg: number; rim: boolean; rock: number }
  /** Craters whose influence reaches (X, Z). */
  cratersNear: (X: number, Z: number) => Crater[]
  /** Boulders of one render chunk. */
  rocksIn: (cx: number, cz: number) => Rock[]
  /** Boulders within `rad` of (X, Z). */
  rocksNear: (X: number, Z: number, rad: number) => Rock[]
  ice: [number, number][]
}

export function makeTerrain(n: N, x: Inputs, seed = 45): Terrain {
  const zones = analyse(n, x).sites
  const floor = zones.find((q) => q.key === "floor")
  const wall = zones.find((q) => q.key === "wall")
  const protectR = x.R + 30 // the report's crater stays exactly the model

  // ---- craters by cell ----
  const cellCache = new Map<string, Crater[]>()
  const cell = (ci: number, cj: number) => {
    const k = ci + "," + cj
    let list = cellCache.get(k)
    if (list) return list
    list = []
    const r = rngFrom(hash3(ci, cj, seed))
    const count = Math.floor(r() * 3.4) + (r() < 0.5 ? 1 : 0)
    for (let i = 0; i < count; i++) {
      const cx = (ci + r()) * CELL
      const cz = (cj + r()) * CELL
      const big = r() < 0.07
      const rad = big ? 55 + r() * 60 : 4 + r() ** 2.4 * 42
      const fresh = r() < 0.38
      const dep = rad * (fresh ? 0.2 + r() * 0.06 : 0.08 + r() * 0.06)
      const peak = big ? dep * (0.25 + r() * 0.2) : 0
      if (Math.hypot(cx, cz) < protectR + rad * 1.8) continue
      list.push({ x: cx, z: cz, r: rad, dep, rim: dep * (fresh ? 0.3 : 0.12), fresh, peak })
    }
    cellCache.set(k, list)
    return list
  }
  const cratersNear = (X: number, Z: number) => {
    const ci = Math.floor(X / CELL)
    const cj = Math.floor(Z / CELL)
    const out: Crater[] = []
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const c of cell(ci + a, cj + b)) if (Math.abs(X - c.x) < c.r * 1.8 && Math.abs(Z - c.z) < c.r * 1.8) out.push(c)
    return out
  }

  // ---- smooth value noise for the swells ----
  const vn = (X: number, Z: number, scale: number, salt: number) => {
    const fx = X / scale
    const fz = Z / scale
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const su = u * u * (3 - 2 * u)
    const sv = v * v * (3 - 2 * v)
    const g = (a: number, b: number) => hash3(i + a, j + b, seed * 31 + salt)
    const top = g(0, 0) + (g(1, 0) - g(0, 0)) * su
    const bot = g(0, 1) + (g(1, 1) - g(0, 1)) * su
    return top + (bot - top) * sv - 0.5
  }

  const craterH = (X: number, Z: number) => {
    let s = 0
    for (const c of cratersNear(X, Z)) {
      const q2 = ((X - c.x) ** 2 + (Z - c.z) ** 2) / (c.r * c.r)
      if (q2 > 3.2) continue
      const q = Math.sqrt(q2)
      if (q < 1) {
        // bowl, raised toward the rim, with an optional central peak
        s += -c.dep * (1 - q2) ** (c.fresh ? 1.4 : 2) + c.rim * q2 ** 3
        if (c.peak) s += c.peak * Math.max(0, 1 - q / 0.22) ** 2
      } else {
        // rim falling away into the ejecta blanket
        s += c.rim * Math.exp(-((q - 1) * (c.fresh ? 3.2 : 2.2)))
      }
    }
    return s
  }

  const fade = (rho: number) => Math.min(1, Math.max(0, (rho - x.R - 20) / 30))
  const h = (X: number, Z: number) => {
    const rho = Math.hypot(X, Z)
    const f = fade(rho)
    if (f <= 0) return modelH(rho, n, x.R, x.d)
    const swell = vn(X, Z, 320, 1) * 9 + vn(X, Z, 110, 2) * 2.6 + vn(X, Z, 38, 3) * 0.6
    return modelH(rho, n, x.R, x.d) + f * (swell + craterH(X, Z))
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

  // ---- boulders by chunk ----
  const keepClear = (X: number, Z: number) => {
    const rho = Math.hypot(X, Z)
    if (floor && rho < floor.rho + 6) return true
    if (wall && rho > wall.rho - 6 && rho < wall.rho + 24) return true
    return Math.hypot(X - x.rho0, Z) < 10
  }
  const rockCache = new Map<string, Rock[]>()
  const rocksIn = (cx: number, cz: number) => {
    const k = cx + "," + cz
    let list = rockCache.get(k)
    if (list) return list
    const out: Rock[] = []
    const r = rngFrom(hash3(cx, cz, seed * 7 + 3))
    const add = (X: number, Z: number, sz: number) => {
      const rot = r() * 6.28
      if (!keepClear(X, Z)) out.push({ x: X, z: Z, y: h(X, Z), s: sz, rot })
    }
    // scattered field
    const base = 18 + Math.floor(r() * 26)
    for (let i = 0; i < base; i++) add((cx + r()) * CHUNK, (cz + r()) * CHUNK, 0.15 + 1.4 * r() ** 5)
    // ejecta blocks thrown around fresh craters whose centre falls in this chunk
    for (const c of cratersNear((cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK)) {
      if (!c.fresh || Math.floor(c.x / CHUNK) !== cx || Math.floor(c.z / CHUNK) !== cz) continue
      const m = Math.min(60, Math.floor(c.r * 1.4))
      for (let i = 0; i < m; i++) {
        const a = r() * Math.PI * 2
        const d = c.r * (0.95 + r() ** 2 * 1.3)
        add(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, 0.2 + Math.min(2.6, c.r / 18) * r() ** 2.5)
      }
    }
    rockCache.set(k, out)
    return out
  }
  const rocksNear = (X: number, Z: number, rad: number) => {
    const out: Rock[] = []
    const c0 = Math.floor((X - rad - 3) / CHUNK)
    const c1 = Math.floor((X + rad + 3) / CHUNK)
    const d0 = Math.floor((Z - rad - 3) / CHUNK)
    const d1 = Math.floor((Z + rad + 3) / CHUNK)
    for (let i = c0; i <= c1; i++)
      for (let j = d0; j <= d1; j++)
        for (const k of rocksIn(i, j)) if (Math.hypot(k.x - X, k.z - Z) < rad + k.s) out.push(k)
    return out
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
    // boulders bigger than ~0.4 m inside the leg span tip the lander
    const rock = rocksNear(X, Z, 2.6).reduce((m, k) => (k.s > 0.4 ? Math.max(m, k.s) : m), 0)
    return { ok: maxDeg <= x.slopeDeg + LEG_TOL && !rim && rock === 0, maxDeg, rim, rock }
  }

  const ri = rngFrom(hash3(9, 9, seed))
  const ice: [number, number][] = []
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + ri() * 0.9
    const rad = 4 + ri() * 11
    ice.push([rad * Math.cos(a), rad * Math.sin(a)])
  }
  return { n, x, seed, h, grad, slopeDeg, pad, cratersNear, rocksIn, rocksNear, ice }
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
  rv: { x: number; z: number; hd: number; sp: number; Wf: number; dist: number; maxDeg: number; over: number; got: boolean[]; t: number; bumps: number }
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
    rv: { x: 0, z: 0, hd: Math.PI, sp: 0, Wf: 0, dist: 0, maxDeg: 0, over: 0, got: Array(ice).fill(false), t: 0, bumps: 0 },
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
    if (pad.rock > 0) why.push(`Came down on a ${pad.rock.toFixed(1)} m boulder. A leg landed on it and the lander tipped.`)
    if (!pad.ok && pad.rock === 0)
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
export const ROVER_R = 1.1 // m, collision radius of the (drawn ×1.6) rover

export function stepRover(g: Game, T: Terrain, inp: { drive: number; steer: number }, dt: number, onBump?: (strength: number) => void) {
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
  // boulders are solid: the rover is pushed back out and loses its speed
  let nx = r.x + dx
  let nz = r.z + dz
  for (const k of T.rocksNear(nx, nz, ROVER_R)) {
    if (k.s < 0.3) continue // pebbles roll under the wheels
    const min = ROVER_R + k.s * 0.85
    const ox = nx - k.x
    const oz = nz - k.z
    const d = Math.hypot(ox, oz) || 0.001
    if (d < min) {
      nx = k.x + (ox / d) * min
      nz = k.z + (oz / d) * min
      if (Math.abs(r.sp) > 0.6) onBump?.(Math.min(1, Math.abs(r.sp) / ROVER.vmax))
      r.sp *= -0.25
      r.bumps++
    }
  }
  dx = nx - r.x
  dz = nz - r.z
  const step = Math.hypot(dx, dz)
  r.x = nx
  r.z = nz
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
