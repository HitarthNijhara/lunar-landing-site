// The whole project in one place: the crater h(ρ) = −d(1 − ρ²/R²)ⁿ, its derivatives, the safe zones,
// the descent ODEs, the integrals and Euler's method. Every number shown in the app is computed here
// from the report's inputs (Group 45, FM116, Table 2), so moving a slider recomputes the whole chain.

export const DEG = Math.PI / 180

export type Inputs = {
  R: number // crater radius (m)
  d: number // crater depth (m)
  rho0: number // planned aim point (m)
  slopeDeg: number // landing slope limit
  rL: number // landing-zone radius (m)
  H: number // start of final descent (m)
  w0: number // downward speed at H (m/s)
  g: number // lunar gravity (m/s²)
  c: number // exhaust speed (m/s)
  m0: number // lander mass (kg)
  tiltDeg: number // thrust tilt limit
  fuelKg: number // fuel budget for this phase (kg)
  roverDeg: number // rover climb limit
  mr: number // rover mass (kg)
  mu: number // rolling resistance
}

export const REPORT: Inputs = {
  R: 200,
  d: 40,
  rho0: 120,
  slopeDeg: 10,
  rL: 10,
  H: 150,
  w0: 20,
  g: 1.62,
  c: 2943,
  m0: 1500,
  tiltDeg: 30,
  fuelKg: 40,
  roverDeg: 15,
  mr: 26,
  mu: 0.3,
}

export type N = 1 | 2 | 3
export const NS: N[] = [1, 2, 3]
export const CLASS: Record<N, string> = { 1: "C⁰", 2: "C¹", 3: "C²" }
export const N_COLOR: Record<N, string> = {
  1: "var(--color-n1)",
  2: "var(--color-n2)",
  3: "var(--color-n3)",
}
export const N_HEX: Record<N, string> = { 1: "#3f8fe0", 2: "#c763a6", 3: "#86a028" }

// ---------- surface and derivatives (Eqs. 15, 18, 19) ----------
const lam = (rho: number, R: number) => 1 - (rho * rho) / (R * R)

export function height(rho: number, n: N, R: number, d: number) {
  return rho >= R ? 0 : -d * lam(rho, R) ** n
}
/** h′(ρ) = tan θ, the steepness. Zero on the plain. */
export function slope(rho: number, n: N, R: number, d: number) {
  if (rho >= R) return 0
  return ((2 * d * n * rho) / (R * R)) * lam(rho, R) ** (n - 1)
}
/** h″(ρ), the radial curvature. */
export function curv(rho: number, n: N, R: number, d: number) {
  if (rho > R) return 0
  const l = lam(rho, R)
  const a = (2 * d * n) / (R * R)
  const t2 = n >= 2 ? 2 * (n - 1) * ((rho * rho) / (R * R)) * l ** (n - 2) : 0
  return a * (l ** (n - 1) - t2)
}
export const deg = (tan: number) => Math.atan(tan) / DEG

/** What jumps at ρ = R (Table 3). */
export function rimJumps(n: N, R: number, d: number) {
  return {
    slope: Math.abs(slope(R - 1e-9, n, R, d)),
    curv: Math.abs(curv(R, n, R, d)),
  }
}

/** Steepest point inside the bowl (Eq. 23, App. A.1). For n = 1 it is the rim itself. */
export function steepest(n: N, R: number, d: number) {
  const rho = n === 1 ? R : R / Math.sqrt(2 * n - 1)
  const t = n === 1 ? (2 * d) / R : slope(rho, n, R, d)
  return { rho, tan: t, deg: deg(t) }
}

function bisect(f: (x: number) => number, a: number, b: number) {
  let fa = f(a)
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2
    const fm = f(m)
    if (fa * fm <= 0) b = m
    else {
      a = m
      fa = fm
    }
  }
  return (a + b) / 2
}

export type Zones = {
  /** Ground with ρ in (lo, hi) is too steep. null = all ground safe. */
  unsafe: [number, number] | null
  floorEdge: number | null // safe floor is ρ ≤ floorEdge
  wallEdge: number | null // safe wall/plain is ρ ≥ wallEdge
  cornerAtRim: boolean // n = 1 rim corner
}

/** Safe-zone boundaries: solve tan θ(ρ) = tan(limit), the report's trial-value tables. */
export function zones(n: N, R: number, d: number, slopeDeg: number): Zones {
  const lim = Math.tan(slopeDeg * DEG)
  const st = steepest(n, R, d)
  if (n === 1) {
    const b = (lim * R * R) / (2 * d)
    const jump = (2 * d) / R
    if (b >= R && jump <= lim)
      return { unsafe: null, floorEdge: null, wallEdge: null, cornerAtRim: false }
    // The rim corner cannot sit under a landing circle, so the unsafe band always reaches the rim.
    return { unsafe: [Math.min(b, R), R], floorEdge: Math.min(b, R), wallEdge: R, cornerAtRim: true }
  }
  if (st.tan <= lim) return { unsafe: null, floorEdge: null, wallEdge: null, cornerAtRim: false }
  const f = (r: number) => slope(r, n, R, d) - lim
  const a = bisect(f, 0, st.rho)
  const b = bisect(f, st.rho, R)
  return { unsafe: [a, b], floorEdge: a, wallEdge: b, cornerAtRim: false }
}

export type Site = {
  key: "floor" | "wall" | "aim"
  label: string
  rho: number
  D: number
}

/** Allowed site centres keep the whole rL circle on safe ground (Eqs. 29–31). */
export function sites(n: N, x: Inputs): Site[] {
  const z = zones(n, x.R, x.d, x.slopeDeg)
  if (!z.unsafe) return [{ key: "aim", label: "Aim point", rho: x.rho0, D: 0 }]
  const lo = z.unsafe[0] - x.rL
  const hi = z.unsafe[1] + x.rL
  if (x.rho0 <= lo || x.rho0 >= hi)
    return [{ key: "aim", label: "Aim point", rho: x.rho0, D: 0 }]
  const out: Site[] = []
  if (lo > 0) out.push({ key: "floor", label: "Floor", rho: lo, D: x.rho0 - lo })
  out.push({
    key: "wall",
    label: n === 1 ? "Plain" : hi < x.R ? "Upper wall" : "Plain",
    rho: hi,
    D: hi - x.rho0,
  })
  return out
}

/** Is a landing circle of radius rL centred at ρ entirely on safe ground? */
export function circleSafe(rho: number, n: N, x: Inputs) {
  const z = zones(n, x.R, x.d, x.slopeDeg)
  if (!z.unsafe) return true
  return rho + x.rL <= z.unsafe[0] || rho - x.rL >= z.unsafe[1]
}

// ---------- descent (Eqs. 40–49) ----------
export function descent(x: Inputs) {
  const q = (x.w0 * x.w0) / (2 * x.H)
  const T = x.w0 / q
  const ay = q + x.g
  const tFree = (-x.w0 + Math.sqrt(x.w0 * x.w0 + 2 * x.g * x.H)) / x.g
  const vImpact = x.w0 + x.g * tFree
  return { q, T, ay, tFree, vImpact }
}

export function divert(D: number, x: Inputs) {
  const { T, ay } = descent(x)
  const p = (4 * D) / (T * T)
  const a = Math.hypot(ay, p)
  const psi = Math.atan(p / ay) / DEG
  const k = (a * T) / x.c
  const fuel = x.m0 * (1 - Math.exp(-k))
  return { p, a, psi, k, fuel }
}

export function limits(x: Inputs) {
  const { T, ay } = descent(x)
  const tilt = (ay * Math.tan(x.tiltDeg * DEG) * T * T) / 4
  const kMax = -Math.log(1 - x.fuelKg / x.m0)
  const aMax = (kMax * x.c) / T
  const pMax = aMax > ay ? Math.sqrt(aMax * aMax - ay * ay) : 0
  const fuel = (pMax * T * T) / 4
  return { tilt, fuel, Dmax: Math.min(tilt, fuel), binding: tilt <= fuel ? "tilt" : "fuel" }
}

/** Lateral position during the bang-bang manoeuvre (Eq. 44). */
export function lateral(t: number, D: number, T: number) {
  const p = (4 * D) / (T * T)
  if (t <= T / 2) return 0.5 * p * t * t
  const r = T - Math.min(t, T)
  return D - 0.5 * p * r * r
}
export function vertical(t: number, x: Inputs) {
  const { q } = descent(x)
  return x.H - x.w0 * t + 0.5 * q * t * t
}
export function freeFall(t: number, x: Inputs) {
  return x.H - x.w0 * t - 0.5 * x.g * t * t
}

// ---------- Euler (Section 5) ----------
export function euler(dt: number, x: Inputs) {
  const { q, T } = descent(x)
  const steps = Math.round(T / dt)
  let y = x.H
  let v = -x.w0
  const pts: [number, number][] = [[0, y]]
  for (let i = 0; i < steps; i++) {
    y += v * dt
    v += q * dt
    pts.push([(i + 1) * dt, y])
  }
  return { pts, yN: y, err: 0.5 * x.w0 * dt }
}
export function eulerFuel(dt: number, D: number, x: Inputs) {
  const { T } = descent(x)
  const { a } = divert(D, x)
  const N = Math.round(T / dt)
  return x.m0 * (1 - (1 - (a * dt) / x.c) ** N)
}

// ---------- integrals (Eqs. 32–39) ----------
export const volume = (n: N, R: number, d: number) => (Math.PI * R * R * d) / (n + 1)

/** Exact surface area by numerical quadrature of Eq. 34, and the two-term series of Eq. 35. */
export function area(n: N, R: number, d: number) {
  let s = 0
  const M = 2000
  for (let i = 0; i < M; i++) {
    const r = ((i + 0.5) / M) * R
    s += Math.sqrt(1 + slope(r, n, R, d) ** 2) * r
  }
  const exact = 2 * Math.PI * s * (R / M)
  let s2 = 0
  for (let i = 0; i < M; i++) {
    const r = ((i + 0.5) / M) * R
    s2 += r * slope(r, n, R, d) ** 2
  }
  const series = Math.PI * R * R + Math.PI * s2 * (R / M)
  return { exact, series, flat: Math.PI * R * R }
}

/** Soil cut to level a pad of radius rL on a plane of slope σ (Eq. 36). */
export const padCut = (sigma: number, rL: number) => (2 * sigma * rL ** 3) / 3

export function rover(rhoE: number, n: N, x: Inputs) {
  const M = 800
  let L = 0
  let maxT = 0
  for (let i = 0; i < M; i++) {
    const r = ((i + 0.5) / M) * rhoE
    const t = slope(r, n, x.R, x.d)
    L += Math.sqrt(1 + t * t)
    maxT = Math.max(maxT, t)
  }
  maxT = Math.max(maxT, slope(rhoE, n, x.R, x.d))
  L *= rhoE / M
  const F = x.mu * x.mr * x.g
  const drop = height(rhoE, n, x.R, x.d) - height(0, n, x.R, x.d)
  return {
    L,
    maxDeg: deg(maxT),
    Wf: F * rhoE,
    Wg: x.mr * x.g * drop,
    drop,
    F,
  }
}

/** Everything about one model, for tables and the sidebar. */
export function analyse(n: N, x: Inputs) {
  const z = zones(n, x.R, x.d, x.slopeDeg)
  const lim = limits(x)
  const ss = sites(n, x).map((s) => {
    const dv = divert(s.D, x)
    return {
      ...s,
      ...dv,
      reachable: s.D <= lim.Dmax + 1e-9,
      tiltOk: dv.psi <= x.tiltDeg + 1e-9,
      fuelOk: dv.fuel <= x.fuelKg,
      rover: rover(s.rho, n, x),
    }
  })
  return { n, z, sites: ss, steep: steepest(n, x.R, x.d), lim }
}

export const fmt = (v: number, d = 1) =>
  v
    .toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })
    .replace("-", "−")
