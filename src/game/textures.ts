import * as THREE from "three"

// Procedural, tileable lunar regolith: periodic value noise plus a scatter of small craters, drawn
// once into a canvas. Used as both the colour and the bump map of the game's ground.

function rng(seed: number) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

function periodicNoise(size: number, cells: number, seed: number) {
  const r = rng(seed)
  const g = Array.from({ length: cells * cells }, () => r())
  const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)]
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells
      const fy = (y / size) * cells
      const i = Math.floor(fx)
      const j = Math.floor(fy)
      const u = fx - i
      const v = fy - j
      const su = u * u * (3 - 2 * u)
      const sv = v * v * (3 - 2 * v)
      const a = at(i, j) + (at(i + 1, j) - at(i, j)) * su
      const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su
      out[y * size + x] = a + (b - a) * sv
    }
  }
  return out
}

export function regolith(size = 512, seed = 7) {
  const h = new Float32Array(size * size)
  const octaves: [number, number][] = [
    [4, 0.45],
    [8, 0.25],
    [16, 0.15],
    [32, 0.09],
    [64, 0.06],
  ]
  octaves.forEach(([c, w], k) => {
    const n = periodicNoise(size, c, seed + k * 101)
    for (let i = 0; i < h.length; i++) h[i] += n[i] * w
  })
  // craterlets, wrapped so the tile stays seamless
  const r = rng(seed + 999)
  for (let c = 0; c < 110; c++) {
    const cx = r() * size
    const cy = r() * size
    const rad = 2 + r() ** 4 * 70
    const depth = 0.08 + r() * 0.16
    const ext = Math.ceil(rad * 1.5)
    for (let dy = -ext; dy <= ext; dy++) {
      for (let dx = -ext; dx <= ext; dx++) {
        const q = Math.hypot(dx, dy) / rad
        if (q > 1.5) continue
        const x = (Math.floor(cx + dx) + size) % size
        const y = (Math.floor(cy + dy) + size) % size
        const d = q < 1 ? -depth * (1 - q * q) : depth * 0.35 * (1 - (q - 1) / 0.5) ** 2
        h[y * size + x] += d
      }
    }
  }
  // two wrapped box-blur passes so the bump map has no pixel steps up close
  for (let pass = 0; pass < 2; pass++) {
    const src = h.slice()
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let s = 0
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) s += src[((y + dy + size) % size) * size + ((x + dx + size) % size)]
        h[y * size + x] = s / 9
      }
    }
  }
  let lo = Infinity
  let hi = -Infinity
  for (const v of h) {
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  const col = document.createElement("canvas")
  col.width = col.height = size
  const bump = document.createElement("canvas")
  bump.width = bump.height = size
  const ci = col.getContext("2d")!.createImageData(size, size)
  const bi = bump.getContext("2d")!.createImageData(size, size)
  const sp = rng(seed + 3)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const v = (h[i] - lo) / (hi - lo)
      // slope-shaded so craterlets read even without lighting
      const vx = (h[y * size + ((x + 1) % size)] - h[i]) / (hi - lo)
      const shade = Math.max(0, Math.min(1, 0.5 + v * 0.3 - vx * 4))
      const speck = sp() < 0.02 ? 0.12 : 0
      const L = 70 + shade * 120 + speck * 255
      const o = i * 4
      ci.data[o] = L
      ci.data[o + 1] = L * 0.985
      ci.data[o + 2] = L * 0.96
      ci.data[o + 3] = 255
      bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = v * 255
      bi.data[o + 3] = 255
    }
  }
  col.getContext("2d")!.putImageData(ci, 0, 0)
  bump.getContext("2d")!.putImageData(bi, 0, 0)
  const map = new THREE.CanvasTexture(col)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.CanvasTexture(bump)
  for (const t of [map, bumpMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
  return { map, bumpMap }
}

/** A small stylised Earth for the sky: oceans, land and cloud bands from the same noise. */
export function earthTexture(size = 256) {
  const land = periodicNoise(size, 6, 11)
  const land2 = periodicNoise(size, 14, 12)
  const cloud = periodicNoise(size, 10, 13)
  const cloud2 = periodicNoise(size, 28, 14)
  const c = document.createElement("canvas")
  c.width = c.height = size
  const img = c.getContext("2d")!.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    const lat = Math.abs(y / size - 0.5) * 2
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const l = land[i] * 0.7 + land2[i] * 0.3
      const cl = cloud[i] * 0.6 + cloud2[i] * 0.4
      let r = 22, g = 62, b = 140
      if (l > 0.58) {
        r = 70 + l * 60; g = 95 + l * 40; b = 55
      }
      if (lat > 0.82) {
        r = g = b = 235
      }
      const w = Math.max(0, (cl - 0.55) * 2.6)
      const o = i * 4
      img.data[o] = r + (245 - r) * Math.min(1, w)
      img.data[o + 1] = g + (248 - g) * Math.min(1, w)
      img.data[o + 2] = b + (255 - b) * Math.min(1, w)
      img.data[o + 3] = 255
    }
  }
  c.getContext("2d")!.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Soft round sprite for dust and glows. */
export function glowTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const ctx = c.getContext("2d")!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

// ---------------------------------------------------------------------------------------------
// Realistic ground: the procedural regolith gives the fine grain and craterlets; a patch of NASA's
// LROC global albedo map, stretched over the whole terrain, gives the large-scale light and dark
// variation of real lunar ground so the tiling disappears.
// ---------------------------------------------------------------------------------------------

export function groundMaterial(opts: {
  macro: THREE.Texture
  tile: number
  transparent?: boolean
  vertexColors?: boolean
  seed?: number
}) {
  const fine = regolith(1024, opts.seed ?? 7)
  fine.map.repeat.set(opts.tile, opts.tile)
  fine.bumpMap.repeat.set(opts.tile, opts.tile)
  opts.macro.colorSpace = THREE.SRGBColorSpace
  opts.macro.wrapS = opts.macro.wrapT = THREE.RepeatWrapping
  const m = new THREE.MeshStandardMaterial({
    map: fine.map,
    bumpMap: fine.bumpMap,
    bumpScale: 0.55,
    roughness: 1,
    metalness: 0,
    color: new THREE.Color("#e4e0d8"),
    vertexColors: !!opts.vertexColors,
    transparent: !!opts.transparent,
  })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.macroMap = { value: opts.macro }
    sh.vertexShader =
      "varying vec2 vMacroUv;\n" + sh.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n  vMacroUv = uv;")
    sh.fragmentShader =
      "uniform sampler2D macroMap;\nvarying vec2 vMacroUv;\n" +
      sh.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
  // second, rotated sample of the detail texture at another scale: no visible repeat at any distance
  vec3 t2 = texture2D(map, mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.37 + 0.13).rgb;
  diffuseColor.rgb *= mix(vec3(1.0), t2 / 0.24, 0.45);
  vec3 mac = texture2D(macroMap, vMacroUv * 0.16 + vec2(0.62, 0.30)).rgb;
  float L = dot(mac, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb *= vec3(1.0, 0.985, 0.95) * (0.3 + 1.55 * L);`,
      )
  }
  return m
}

/** Half-buried boulders, instanced. `avoid` keeps them off the marked landing zones. */
export function rocks(h: (x: number, z: number) => number, count: number, radius: number, avoid: (x: number, z: number) => boolean, seed = 3) {
  let a = seed
  const r = () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
  const geo = new THREE.IcosahedronGeometry(1, 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i)
    const k = 1 + 0.22 * Math.sin(v.x * 4.1 + v.y * 2.3) * Math.cos(v.z * 3.7 - v.x) + 0.12 * Math.sin(v.y * 9 + v.z * 7)
    v.multiplyScalar(k)
    pos.setXYZ(i, v.x, v.y * 0.72, v.z)
  }
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ color: "#8d8983", roughness: 1, metalness: 0, flatShading: true })
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const sc = new THREE.Vector3()
  const p = new THREE.Vector3()
  let n = 0
  for (let tries = 0; n < count && tries < count * 6; tries++) {
    const ang = r() * Math.PI * 2
    const rad = Math.sqrt(r()) * radius
    const x = Math.cos(ang) * rad
    const z = Math.sin(ang) * rad
    if (avoid(x, z)) continue
    const s = 0.18 + 1.5 * r() ** 4
    sc.set(s * (0.8 + r() * 0.5), s * (0.7 + r() * 0.5), s * (0.8 + r() * 0.5))
    e.set(r() * 6.28, r() * 6.28, r() * 6.28)
    q.setFromEuler(e)
    p.set(x, h(x, z) - s * 0.3, z)
    m.compose(p, q, sc)
    mesh.setMatrixAt(n++, m)
  }
  mesh.count = n
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

// Shared boulder geometry and material for streamed chunks.
let rockGeo: THREE.BufferGeometry | null = null
let rockMat: THREE.MeshStandardMaterial | null = null
function rockParts() {
  if (!rockGeo || !rockMat) {
    const g = new THREE.IcosahedronGeometry(1, 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i)
      const k = 1 + 0.24 * Math.sin(v.x * 4.1 + v.y * 2.3) * Math.cos(v.z * 3.7 - v.x) + 0.13 * Math.sin(v.y * 9 + v.z * 7)
      v.multiplyScalar(k)
      pos.setXYZ(i, v.x, v.y * 0.7, v.z)
    }
    g.computeVertexNormals()
    rockGeo = g
    rockMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 0, flatShading: true })
  }
  return { geo: rockGeo, mat: rockMat }
}

/** One instanced mesh for a chunk's boulders. Scale tracks each rock's collision size `s`. */
export function rockInstances(list: { x: number; z: number; y: number; s: number; rot: number }[]) {
  const { geo, mat } = rockParts()
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length))
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const sc = new THREE.Vector3()
  const p = new THREE.Vector3()
  const c = new THREE.Color()
  list.forEach((k, i) => {
    const w = Math.sin(k.rot * 12.9898) * 43758.5453
    const f = w - Math.floor(w)
    sc.set(k.s * (0.9 + f * 0.3), k.s * (0.75 + f * 0.35), k.s * (1.1 - f * 0.25))
    e.set(k.rot, k.rot * 2.3, k.rot * 0.7)
    q.setFromEuler(e)
    p.set(k.x, k.y - k.s * 0.28, k.z)
    m.compose(p, q, sc)
    mesh.setMatrixAt(i, m)
    // grey to faintly brown, with darker fresh blocks
    c.setRGB(0.5 + f * 0.14, 0.49 + f * 0.12, 0.46 + f * 0.1)
    mesh.setColorAt(i, c)
  })
  mesh.count = list.length
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}
