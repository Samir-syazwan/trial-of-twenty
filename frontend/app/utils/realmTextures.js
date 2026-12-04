// Procedural surfaces for the realm: colour maps with matching normal maps,
// all tileable and drawn in code, so the game ships no picture files.
import * as THREE from 'three'

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Tileable value noise: the lattice wraps every `period` cells.
export function tileNoise(seed = 1) {
  const smooth = (t) => t * t * (3 - 2 * t)
  const noise = (x, y, period) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const w = (a) => ((a % period) + period) % period
    const a = hash2(w(xi), w(yi), seed)
    const b = hash2(w(xi + 1), w(yi), seed)
    const c = hash2(w(xi), w(yi + 1), seed)
    const d = hash2(w(xi + 1), w(yi + 1), seed)
    const u = smooth(xf)
    const v = smooth(yf)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  // u, v in 0..1; `base` cells across the texture at the first octave
  return (u, v, base = 4, octaves = 5, gain = 0.5) => {
    let sum = 0
    let amp = 1
    let norm = 0
    let period = base
    for (let o = 0; o < octaves; o++) {
      sum += noise(u * period, v * period, period) * amp
      norm += amp
      amp *= gain
      period *= 2
    }
    return sum / norm
  }
}

// Plain (non-tiling) noise for terrain and placement.
export function worldNoise(seed = 7) {
  const tn = tileNoise(seed)
  return (x, z, octaves = 4) => tn(x / 4096 + 0.5, z / 4096 + 0.5, 4096, octaves)
}

function surface(size, height, color, strength, repeat, seed) {
  const H = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = height(x / size, y / size)
  const colorCanvas = document.createElement('canvas')
  const normalCanvas = document.createElement('canvas')
  colorCanvas.width = colorCanvas.height = normalCanvas.width = normalCanvas.height = size
  const ci = colorCanvas.getContext('2d').createImageData(size, size)
  const ni = normalCanvas.getContext('2d').createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const h = H[i]
      const [r, g, b] = color(x / size, y / size, h)
      ci.data.set([r, g, b, 255], i * 4)
      const l = H[y * size + ((x - 1 + size) % size)]
      const rr = H[y * size + ((x + 1) % size)]
      const u = H[((y - 1 + size) % size) * size + x]
      const d = H[((y + 1) % size) * size + x]
      let nx = (l - rr) * strength
      let ny = (u - d) * strength
      const len = Math.hypot(nx, ny, 1)
      ni.data.set([((nx / len) * 0.5 + 0.5) * 255, ((ny / len) * 0.5 + 0.5) * 255, ((1 / len) * 0.5 + 0.5) * 255, 255], i * 4)
    }
  }
  colorCanvas.getContext('2d').putImageData(ci, 0, 0)
  normalCanvas.getContext('2d').putImageData(ni, 0, 0)
  const make = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat[0], repeat[1])
    t.anisotropy = 8
    return t
  }
  return { map: make(colorCanvas, true), normalMap: make(normalCanvas, false) }
}

const clamp = (v) => Math.max(0, Math.min(255, v))
const mix = (a, b, t) => a + (b - a) * t

export function groundSurface(repeat = 40) {
  const n = tileNoise(11)
  const m = tileNoise(12)
  return surface(512, (u, v) => {
    const big = n(u, v, 4, 5)
    const pebble = m(u, v, 64, 2) > 0.72 ? (m(u, v, 64, 2) - 0.72) * 3 : 0
    return big * 0.7 + pebble + n(u, v, 32, 3) * 0.2
  }, (u, v, h) => {
    const dryGrass = Math.max(0, Math.min(1, (m(u, v, 6, 4) - 0.45) * 3))
    const k = 0.75 + h * 0.5
    const r = mix(58, 66, dryGrass) * k
    const g = mix(48, 60, dryGrass) * k
    const b = mix(40, 38, dryGrass) * k
    return [clamp(r), clamp(g), clamp(b)]
  }, 6, [repeat, repeat])
}

export function stoneSurface(repeat = [1, 1], rows = 6, cols = 4) {
  const n = tileNoise(21)
  return surface(512, (u, v) => {
    const row = Math.floor(v * rows)
    const shift = (row % 2) * 0.5
    const cu = u * cols + shift
    const fu = cu - Math.floor(cu)
    const fv = v * rows - row
    const edge = Math.min(fu, 1 - fu, fv * (cols / rows) * 1.6, (1 - fv) * (cols / rows) * 1.6)
    const mortar = Math.min(1, edge * 18)
    return mortar * (0.8 + n(u, v, 16, 4) * 0.4) + n(u, v, 64, 2) * 0.08
  }, (u, v, h) => {
    const row = Math.floor(v * rows)
    const col = Math.floor(u * cols + (row % 2) * 0.5)
    const tint = hash2(col, row, 3) * 0.25
    const lichen = Math.max(0, n(u, v, 8, 3) - 0.62) * 2.2
    const k = 0.45 + h * 0.6 + tint
    return [clamp(mix(98, 70, lichen) * k), clamp(mix(92, 84, lichen) * k), clamp(mix(88, 58, lichen) * k)]
  }, 9, repeat)
}

export function rockSurface(repeat = [2, 2]) {
  const n = tileNoise(31)
  return surface(512, (u, v) => {
    const f = n(u, v, 4, 6)
    const ridge = 1 - Math.abs(n(u, v, 8, 3) * 2 - 1)
    return f * 0.8 + Math.pow(ridge, 6) * -0.5
  }, (u, v, h) => {
    const k = 0.5 + h * 0.6
    const moss = Math.max(0, n(u, v, 6, 3) - 0.6) * 1.8
    return [clamp(mix(84, 52, moss) * k), clamp(mix(78, 62, moss) * k), clamp(mix(74, 44, moss) * k)]
  }, 7, repeat)
}

export function barkSurface() {
  const n = tileNoise(41)
  return surface(256, (u, v) => {
    const streak = n(u, v * 0.125, 16, 3)
    return Math.pow(streak, 1.6) + n(u, v, 32, 2) * 0.15
  }, (u, v, h) => {
    const k = 0.35 + h * 0.6
    return [clamp(62 * k), clamp(50 * k), clamp(42 * k)]
  }, 10, [2, 3])
}

export function clothSurface(r, g, b) {
  const n = tileNoise(51)
  return surface(256, (u, v) => {
    const weave = (Math.sin(u * Math.PI * 2 * 64) * Math.sin(v * Math.PI * 2 * 64)) * 0.15
    return weave + n(u, v, 8, 4) * 0.6
  }, (u, v, h) => {
    const k = 0.7 + h * 0.5
    return [clamp(r * k), clamp(g * k), clamp(b * k)]
  }, 3, [3, 3])
}

export function softSprite(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,.35)', size = 128) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, inner)
  grad.addColorStop(0.3, mid)
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// A flame: bright core, orange body and a soft tip, used on additive sprites.
export function flameSprite() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 92, 2, 32, 74, 60)
  grad.addColorStop(0, 'rgba(255,250,220,1)')
  grad.addColorStop(0.2, 'rgba(255,190,80,.95)')
  grad.addColorStop(0.5, 'rgba(255,90,20,.55)')
  grad.addColorStop(1, 'rgba(120,20,0,0)')
  g.fillStyle = grad
  g.beginPath()
  g.moveTo(32, 2)
  g.bezierCurveTo(56, 50, 62, 90, 32, 126)
  g.bezierCurveTo(2, 90, 8, 50, 32, 2)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function moonTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const n = tileNoise(61)
  const img = g.createImageData(256, 256)
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = (x - 128) / 120
      const dy = (y - 128) / 120
      const r = Math.hypot(dx, dy)
      const i = (y * 256 + x) * 4
      if (r > 1) { img.data.set([0, 0, 0, 0], i); continue }
      const mare = n(x / 256, y / 256, 3, 5)
      const limb = Math.sqrt(1 - r * r) * 0.35 + 0.65
      const v = (200 + (mare - 0.5) * 120) * limb
      img.data.set([clamp(v * 1.02), clamp(v), clamp(v * 0.94), 255 * Math.min(1, (1 - r) * 40)], i)
    }
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
