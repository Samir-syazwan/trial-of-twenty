// The walk-around realm: a moonlit plateau ringed by hills, with seven spirit
// shrines, the Oracle's altar in the centre and a hidden relic. The player walks
// a robed wanderer in third person. Vue owns the rules; this file draws and moves.
//
// Realism comes from: moonlight with soft shadows, a lantern and fire light,
// physically based materials with procedural normal maps, rolling terrain with
// wind-blown grass, fog that matches the sky, bloom, film grain and a vignette.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  worldNoise, groundSurface, stoneSurface, rockSurface, barkSurface, clothSurface,
  softSprite, flameSprite, moonTexture
} from './realmTextures.js'

export const SHRINE_NAMES = ['Ash', 'Bone', 'Ember', 'Mist', 'Thorn', 'Moon', 'Veil']
export const SHRINE_CHARGES = 3
const WORLD_R = 33
const SHRINE_R = 20
const TALK_R = 3.4
const PLAYER_R = 0.4
const SPIRIT = new THREE.Color(0x9fe6ff)
const SPENT = new THREE.Color(0x1b1d22)

function rng(seedText) {
  let h = 2166136261
  for (const ch of String(seedText)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Film look: vignette, slight colour grade and moving grain (after tone mapping).
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.9 }, uDanger: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uDanger; varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float vig = smoothstep(0.85, 0.2, length(d * vec2(1.0, 1.15)) * uVignette);
      c.rgb *= mix(0.35, 1.0, vig);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.06, 0.98, 0.92), 0.5);
      c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.299, 0.587, 0.114))), 0.12);
      c.rgb += (rand(vUv * 1000.0 + uTime) - 0.5) * 0.035;
      c.rgb = mix(c.rgb, c.rgb * vec3(1.25, 0.6, 0.6), uDanger * (1.0 - vig) * 0.8);
      gl_FragColor = c;
    }`
}

export function createRealm(canvas, { seed = 'realm', still = false } = {}) {
  const rand = rng(seed)
  const noise = worldNoise(5)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  const FOG = new THREE.Color(0x1d1a24)
  scene.background = FOG
  scene.fog = new THREE.FogExp2(FOG, 0.021)
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 600)

  const disposables = []
  const keep = (x) => { disposables.push(x); return x }
  const glowTex = keep(softSprite())
  const glowMat = (color, opacity = 1) => keep(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }))

  // ---------- surfaces ----------
  const groundS = groundSurface(48)
  const stoneS = stoneSurface([1, 1])
  const stoneWide = stoneSurface([3, 1], 4, 6)
  const rockS = rockSurface([1.5, 1.5])
  const barkS = barkSurface()
  const robeS = clothSurface(92, 22, 28)
  const darkClothS = clothSurface(34, 26, 28)
  ;[groundS, stoneS, stoneWide, rockS, barkS, robeS, darkClothS].forEach((s) => { keep(s.map); keep(s.normalMap) })
  const pbr = (s, extra = {}) => keep(new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: 0.92, metalness: 0, ...extra }))
  const stoneMat = pbr(stoneS, { normalScale: new THREE.Vector2(1.2, 1.2) })
  const stoneWideMat = pbr(stoneWide, { normalScale: new THREE.Vector2(1.2, 1.2) })
  const rockMat = pbr(rockS, { normalScale: new THREE.Vector2(1.4, 1.4) })
  const barkMat = pbr(barkS, { normalScale: new THREE.Vector2(1.5, 1.5) })

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight(0x5a6a96, 0x16110e, 0.55))
  const moon = new THREE.DirectionalLight(0xb4c4ff, 1.35)
  moon.castShadow = true
  moon.shadow.mapSize.set(2048, 2048)
  Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 140 })
  moon.shadow.bias = -0.0004
  moon.shadow.normalBias = 0.03
  scene.add(moon, moon.target)
  const MOON_DIR = new THREE.Vector3(-0.55, 0.62, -0.56).normalize()

  // ---------- sky ----------
  const skyMat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uMoon: { value: MOON_DIR } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uMoon; varying vec3 vDir;
      void main(){
        float y = vDir.y;
        vec3 top = vec3(0.012, 0.018, 0.045);
        vec3 mid = vec3(0.05, 0.055, 0.1);
        vec3 horizon = vec3(0.17, 0.11, 0.13);
        vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.18, y));
        c = mix(c, top, smoothstep(0.18, 0.8, y));
        float m = max(dot(vDir, uMoon), 0.0);
        c += vec3(0.5, 0.55, 0.7) * pow(m, 60.0) * 0.6 + vec3(0.25, 0.28, 0.4) * pow(m, 6.0) * 0.18;
        gl_FragColor = vec4(c, 1.0);
      }`
  }))
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(400, 32, 16)), skyMat)
  scene.add(sky)
  // thin clouds drifting across the moon (a dome inside the stars and the moon, drawn after them)
  const cloudMat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uMoon: { value: MOON_DIR }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uMoon; uniform float uTime; varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++){ s += vnoise(p) * a; p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){
        if (vDir.y < 0.02) discard;
        vec2 p = vDir.xz / (vDir.y + 0.15) * 1.6 + vec2(uTime * 0.012, uTime * 0.005);
        float d = fbm(p) - 0.42 + fbm(p * 3.1 - uTime * 0.01) * 0.18;
        float a = smoothstep(0.0, 0.32, d) * smoothstep(0.02, 0.25, vDir.y) * 0.85;
        float m = max(dot(vDir, uMoon), 0.0);
        vec3 base = vec3(0.07, 0.07, 0.1);
        vec3 lit = vec3(0.55, 0.58, 0.7) * (pow(m, 18.0) * 1.2 + pow(m, 4.0) * 0.25) * (1.0 - smoothstep(0.1, 0.5, d) * 0.6);
        gl_FragColor = vec4(base + lit, a);
      }`
  }))
  const clouds = new THREE.Mesh(keep(new THREE.SphereGeometry(340, 32, 16)), cloudMat)
  clouds.renderOrder = 2
  const STAR_N = 1800
  const starGeo = keep(new THREE.BufferGeometry())
  const starPos = new Float32Array(STAR_N * 3)
  const starCol = new Float32Array(STAR_N * 3)
  for (let i = 0; i < STAR_N; i++) {
    const a = rand() * Math.PI * 2
    const y = 0.08 + Math.pow(rand(), 0.7) * 0.92
    const r = Math.sqrt(1 - y * y)
    starPos.set([Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380], i * 3)
    const b = 0.3 + Math.pow(rand(), 3) * 1.2
    const warm = rand()
    starCol.set([b * (0.85 + warm * 0.2), b * 0.9, b * (1.05 - warm * 0.2)], i * 3)
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3))
  const stars = new THREE.Points(starGeo, keep(new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true })))
  scene.add(stars)
  const moonDisc = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(moonTexture()), fog: false, depthWrite: false })))
  moonDisc.scale.set(26, 26, 1)
  const moonHalo = new THREE.Sprite(glowMat(0x8090c0, 0.35))
  moonHalo.material.fog = false
  moonHalo.scale.set(120, 120, 1)
  moonDisc.renderOrder = 1
  moonHalo.renderOrder = 1
  scene.add(moonHalo, moonDisc, clouds)
  {
    const seg = 220
    const pos = []
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const h = 18 + noise(Math.cos(a) * 40 + 50, Math.sin(a) * 40 + 50, 5) * 70
      pos.push(Math.cos(a) * 300, -10, Math.sin(a) * 300, Math.cos(a) * 300, h, Math.sin(a) * 300)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    const idx = []
    for (let i = 0; i < seg; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    geo.setIndex(idx)
    scene.add(new THREE.Mesh(keep(geo), keep(new THREE.MeshBasicMaterial({ color: 0x0b0c14, side: THREE.DoubleSide, fog: false }))))
  }

  // ---------- terrain ----------
  function heightAt(x, z) {
    const r = Math.hypot(x, z)
    let h = (noise(x * 0.07 + 100, z * 0.07 + 100, 4) - 0.5) * 1.1 + (noise(x * 0.3 + 200, z * 0.3 + 200, 2) - 0.5) * 0.18
    h *= smoothstep(5.5, 11, r)
    const rim = Math.pow(smoothstep(30, 52, r), 1.4) * (9 + noise(x * 0.04 + 300, z * 0.04 + 300, 4) * 22)
    return h + rim
  }
  {
    const geo = new THREE.PlaneGeometry(180, 180, 200, 200)
    geo.rotateX(-Math.PI / 2)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)))
    geo.computeVertexNormals()
    const nrm = geo.attributes.normal
    const colors = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const r = Math.hypot(x, z)
      const slope = 1 - nrm.getY(i)
      const path = Math.max(1 - Math.abs(r - SHRINE_R) / 1.4, 0) * 0.5 + (r < 6.5 ? 0.35 : 0)
      const patch = noise(x * 0.15 + 400, z * 0.15 + 400, 3)
      const rock = smoothstep(0.18, 0.45, slope)
      const k = 1 - path * 0.35
      const c0 = (0.95 + patch * 0.2) * k
      const c1 = (0.95 + patch * 0.15) * k
      const c2 = 0.9 * k
      colors.set([c0 * (1 - rock) + 0.85 * rock, c1 * (1 - rock) + 0.85 * rock, c2 * (1 - rock) + 0.9 * rock], i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const ground = new THREE.Mesh(keep(geo), keep(new THREE.MeshStandardMaterial({ map: groundS.map, normalMap: groundS.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, roughness: 0.97 })))
    ground.receiveShadow = true
    scene.add(ground)
  }

  const obstacles = []
  const place = (obj, x, z, sink = 0) => { obj.position.set(x, heightAt(x, z) - sink, z); return obj }
  const shadowy = (obj) => { obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } }); return obj }

  // ---------- fire ----------
  const flameTex = keep(flameSprite())
  const fires = []
  function fire(parent, x, y, z, scale = 1) {
    const group = new THREE.Group()
    group.position.set(x, y, z)
    const layers = [0xffffff, 0xffc070, 0xff7a30].map((c, i) => {
      const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: flameTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })))
      s.center.set(0.5, 0.05)
      s.scale.set(0.35 * scale * (1 + i * 0.35), 0.8 * scale * (1 + i * 0.25), 1)
      group.add(s)
      return s
    })
    const halo = new THREE.Sprite(glowMat(0xff7a30, 0.35))
    halo.scale.set(2.4 * scale, 2.4 * scale, 1)
    halo.position.y = 0.3 * scale
    group.add(halo)
    parent.add(group)
    fires.push({ layers, halo, scale, phase: rand() * 10 })
    return group
  }

  // ---------- the altar and the Oracle ----------
  const altar = new THREE.Group()
  ;[[3.6, 0.32], [2.8, 0.32], [2.0, 0.32]].forEach(([r, h], i) => {
    const step = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r + 0.1, h, 8)), stoneWideMat)
    step.position.y = h / 2 + i * h - 0.08
    altar.add(step)
  })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26
    const h = 3.2 + rand() * 1.4
    const geo = keep(new THREE.BoxGeometry(0.8, h, 0.45, 2, 6, 2))
    const pos = geo.attributes.position
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k)
      pos.setX(k, pos.getX(k) * (1 - (y / h + 0.5) * 0.25) + (rand() - 0.5) * 0.05)
      pos.setZ(k, pos.getZ(k) + (rand() - 0.5) * 0.05)
    }
    geo.computeVertexNormals()
    const mono = new THREE.Mesh(geo, stoneMat)
    mono.position.set(Math.sin(a) * 5.4, h / 2 - 0.2, Math.cos(a) * 5.4)
    mono.rotation.set((rand() - 0.5) * 0.12, a, (rand() - 0.5) * 0.12)
    altar.add(mono)
    obstacles.push({ x: mono.position.x, z: mono.position.z, r: 0.55 })
  }
  const brazierMat = keep(new THREE.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.8, roughness: 0.45 }))
  const coalMat = keep(new THREE.MeshBasicMaterial({ color: 0xff5a10 }))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const g = new THREE.Group()
    const leg = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.09, 1.1, 8)), brazierMat)
    leg.position.y = 0.55
    const bowl = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.42, 0.22, 0.28, 16, 1, true)), brazierMat)
    bowl.position.y = 1.2
    const coals = new THREE.Mesh(keep(new THREE.CircleGeometry(0.38, 16)), coalMat)
    coals.rotation.x = -Math.PI / 2
    coals.position.y = 1.28
    g.add(leg, bowl, coals)
    g.position.set(Math.sin(a) * 2.9, 0.86, Math.cos(a) * 2.9)
    fire(g, 0, 1.28, 0, 0.9)
    altar.add(g)
  }
  const oracle = new THREE.Group()
  const oracleRobeGeo = keep(new THREE.LatheGeometry([[0.95, 0], [0.8, 0.4], [0.6, 1.1], [0.45, 1.8], [0.38, 2.2], [0.22, 2.38], [0.01, 2.42]].map(([x, y]) => new THREE.Vector2(x, y)), 40))
  const oracleRobeBase = oracleRobeGeo.attributes.position.array.slice()
  {
    const oracleCloth = pbr(darkClothS, { color: 0x6a5a66, side: THREE.DoubleSide })
    const robe = new THREE.Mesh(oracleRobeGeo, oracleCloth)
    const hood = new THREE.Mesh(keep(new THREE.SphereGeometry(0.44, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62)), oracleCloth)
    hood.position.y = 2.4
    hood.scale.set(1, 1.15, 1.1)
    const face = new THREE.Mesh(keep(new THREE.SphereGeometry(0.3, 24, 16)), keep(new THREE.MeshBasicMaterial({ color: 0x000000 })))
    face.position.set(0, 2.42, 0.14)
    oracle.add(robe, hood, face)
  }
  const eyeMat = keep(new THREE.MeshBasicMaterial({ color: 0xff7a30 }))
  const oracleEyes = [-0.1, 0.1].map((x) => {
    const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.035, 12, 8)), eyeMat)
    e.position.set(x, 2.47, 0.42)
    const glow = new THREE.Sprite(glowMat(0xff4a18, 0.9))
    glow.scale.set(0.3, 0.3, 1)
    e.add(glow)
    oracle.add(e)
    return { e, glow }
  })
  oracle.position.y = 0.95
  altar.add(oracle)
  const altarLight = new THREE.PointLight(0xff7a3a, 26, 16, 1.7)
  altarLight.position.y = 2.6
  altar.add(altarLight)
  const runeRing = new THREE.Mesh(keep(new THREE.RingGeometry(3.75, 3.9, 64)), keep(new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.25, depthWrite: false })))
  runeRing.rotation.x = -Math.PI / 2
  runeRing.position.y = 0.04
  altar.add(runeRing)
  shadowy(altar)
  runeRing.castShadow = false
  scene.add(altar)
  obstacles.push({ x: 0, z: 0, r: 3.6 })

  // ---------- shrines ----------
  const pillarGeo = keep(new THREE.CylinderGeometry(0.26, 0.32, 3.1, 8))
  const lintelGeo = keep(new THREE.BoxGeometry(2.6, 0.42, 0.7))
  const baseGeo = keep(new THREE.CylinderGeometry(1.45, 1.65, 0.45, 10))
  const orbGeo = keep(new THREE.SphereGeometry(0.34, 32, 24))
  const pipGeo = keep(new THREE.SphereGeometry(0.075, 12, 8))
  const haloGeo = keep(new THREE.RingGeometry(TALK_R - 0.12, TALK_R, 64))
  const shrines = SHRINE_NAMES.map((name, i) => {
    const a = (i / SHRINE_NAMES.length) * Math.PI * 2 + 0.25 + (rand() - 0.5) * 0.22
    const r = SHRINE_R + (rand() - 0.5) * 3
    const g = new THREE.Group()
    place(g, Math.sin(a) * r, Math.cos(a) * r, 0.05)
    g.rotation.y = a + Math.PI
    const base = new THREE.Mesh(baseGeo, stoneMat)
    base.position.y = 0.2
    const left = new THREE.Mesh(pillarGeo, stoneMat)
    left.position.set(-1.0, 1.95, 0)
    left.rotation.z = (rand() - 0.5) * 0.05
    const right = new THREE.Mesh(pillarGeo, stoneMat)
    right.position.set(1.0, 1.95, 0)
    right.rotation.z = (rand() - 0.5) * 0.05
    const lintel = new THREE.Mesh(lintelGeo, stoneMat)
    lintel.position.y = 3.65
    lintel.rotation.z = (rand() - 0.5) * 0.04
    const orbMat = keep(new THREE.MeshStandardMaterial({ color: 0x0a1a20, emissive: SPIRIT.clone(), emissiveIntensity: 2.4, roughness: 0.2 }))
    const orb = new THREE.Mesh(orbGeo, orbMat)
    orb.position.y = 2.1
    const glow = new THREE.Sprite(glowMat(0x4ab8ff, 0.6))
    glow.scale.set(2.6, 2.6, 1)
    glow.position.y = 2.1
    const pips = [0, 1, 2].map((k) => {
      const p = new THREE.Mesh(pipGeo, keep(new THREE.MeshStandardMaterial({ color: 0x0a1a20, emissive: SPIRIT.clone(), emissiveIntensity: 2 })))
      p.position.set((k - 1) * 0.36, 0.47, 1.3)
      g.add(p)
      return p
    })
    const halo = new THREE.Mesh(haloGeo, keep(new THREE.MeshBasicMaterial({ color: SPIRIT, transparent: true, opacity: 0, depthWrite: false })))
    halo.rotation.x = -Math.PI / 2
    halo.position.y = 0.08
    g.add(base, left, right, lintel, orb, glow, halo)
    shadowy(g)
    orb.castShadow = false
    halo.castShadow = false
    scene.add(g)
    obstacles.push({ x: g.position.x, z: g.position.z, r: 1.65 })
    return { name, group: g, orb, orbMat, glow, pips, halo, charges: SHRINE_CHARGES, flash: 0, flashColor: new THREE.Color(), phase: rand() * 6 }
  })
  const shrineLight = new THREE.PointLight(0x7ad0ff, 0, 11, 1.8)
  scene.add(shrineLight)

  // ---------- the relic (the hint) ----------
  const relicAngle = rand() * Math.PI * 2
  const relicR = 25 + rand() * 4
  const relic = new THREE.Group()
  place(relic, Math.sin(relicAngle) * relicR, Math.cos(relicAngle) * relicR)
  const gold = keep(new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 1, roughness: 0.28, emissive: 0x3a2400, emissiveIntensity: 0.6 }))
  const chalicePts = [[0.001, 0], [0.26, 0], [0.26, 0.03], [0.08, 0.08], [0.05, 0.3], [0.08, 0.36], [0.3, 0.5], [0.34, 0.75], [0.31, 0.76], [0.27, 0.52], [0.001, 0.42]].map(([x, y]) => new THREE.Vector2(x, y))
  const chalice = new THREE.Mesh(keep(new THREE.LatheGeometry(chalicePts, 40)), gold)
  chalice.position.y = 0.92
  const plinth = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.45, 0.55, 0.92, 8)), stoneMat)
  plinth.position.y = 0.42
  const relicGlow = new THREE.Sprite(glowMat(0xffc860, 0.7))
  relicGlow.scale.set(2.2, 2.2, 1)
  relicGlow.position.y = 1.4
  const beamMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){ float edge = pow(sin(vUv.x * 3.14159), 2.0); float fade = pow(1.0 - vUv.y, 1.6);
        float shimmer = 0.75 + 0.25 * sin(vUv.y * 40.0 - uTime * 3.0);
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.4) * edge * fade * shimmer * 0.55, 1.0); }`
  }))
  const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.6, 0.6, 46, 24, 1, true)), beamMat)
  beam.position.y = 23.5
  const relicLight = new THREE.PointLight(0xffc060, 8, 9, 1.8)
  relicLight.position.y = 1.6
  relic.add(plinth, chalice, relicGlow, beam, relicLight)
  shadowy(relic)
  beam.castShadow = false
  relic.visible = false
  scene.add(relic)
  const relicObstacle = { x: relic.position.x, z: relic.position.z, r: 0.6 }

  // ---------- scenery ----------
  const clearOf = (x, z, gap) => {
    if (Math.hypot(x, z) < 7.5) return false
    if (Math.hypot(x, z - 13) < 6) return false // keep the start and the first camera view open
    if (Math.hypot(x - relic.position.x, z - relic.position.z) < 3) return false
    return obstacles.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + gap)
  }
  function treeGeometry(r) {
    const parts = []
    const up = new THREE.Vector3(0, 1, 0)
    const branch = (start, dir, len, radius, depth) => {
      const geo = new THREE.CylinderGeometry(radius * 0.62, radius, len, 7, 3)
      geo.translate(0, len / 2, 0)
      const pos = geo.attributes.position
      for (let k = 0; k < pos.count; k++) pos.setX(k, pos.getX(k) + Math.sin((pos.getY(k) / len) * 3 + depth) * radius * 0.4)
      geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir))
      geo.translate(start.x, start.y, start.z)
      parts.push(geo)
      if (depth <= 0 || radius < 0.025) return
      const end = start.clone().addScaledVector(dir, len)
      const kids = depth > 2 ? 2 : 2 + Math.floor(r() * 2)
      for (let c = 0; c < kids; c++) {
        const d = dir.clone()
        d.x += (r() - 0.5) * 1.3
        d.z += (r() - 0.5) * 1.3
        d.y += 0.15 + r() * 0.2
        d.normalize()
        branch(end, d, len * (0.6 + r() * 0.2), radius * 0.62, depth - 1)
      }
    }
    branch(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), 2.2 + r() * 1.2, 0.26 + r() * 0.08, 4)
    const flat = parts.map((g) => g.toNonIndexed())
    const merged = mergeGeometries(flat, false)
    parts.forEach((g) => g.dispose())
    flat.forEach((g) => g.dispose())
    merged.computeVertexNormals()
    return keep(merged)
  }
  const treeGeos = [0, 1, 2, 3].map(() => treeGeometry(rand))
  for (let n = 0, tries = 0; n < 22 && tries < 500; tries++) {
    const a = rand() * Math.PI * 2
    const r = 9 + rand() * (WORLD_R - 6)
    const x = Math.sin(a) * r
    const z = Math.cos(a) * r
    if (Math.abs(r - SHRINE_R) < 2.6 || !clearOf(x, z, 2.5)) continue
    const tree = new THREE.Mesh(treeGeos[n % treeGeos.length], barkMat)
    place(tree, x, z)
    tree.rotation.y = rand() * Math.PI * 2
    tree.scale.setScalar(0.9 + rand() * 0.6)
    tree.castShadow = true
    tree.receiveShadow = true
    scene.add(tree)
    if (r < WORLD_R + 1) obstacles.push({ x, z, r: 0.4 })
    n++
  }
  function rockGeometry(k) {
    const geo = new THREE.IcosahedronGeometry(1, 3)
    const pos = geo.attributes.position
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      v.multiplyScalar(0.75 + noise(v.x * 1.8 + k * 13 + 500, v.z * 1.8 + v.y * 2.1 + 500, 3) * 0.55)
      v.y = v.y < 0 ? v.y * 0.5 : v.y * 0.8
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    geo.computeVertexNormals()
    return keep(geo)
  }
  const rockGeos = [0, 1, 2].map(rockGeometry)
  for (let n = 0, tries = 0; n < 46 && tries < 700; tries++) {
    const a = rand() * Math.PI * 2
    const r = 7 + rand() * (WORLD_R + 7)
    const x = Math.sin(a) * r
    const z = Math.cos(a) * r
    const s = r > WORLD_R ? 1.5 + rand() * 3 : 0.35 + rand() * 1.1
    if (Math.abs(r - SHRINE_R) < 2 || !clearOf(x, z, s + 1.4)) continue
    const rock = new THREE.Mesh(rockGeos[n % 3], rockMat)
    place(rock, x, z, s * 0.15)
    rock.scale.set(s * (0.8 + rand() * 0.6), s * (0.6 + rand() * 0.5), s)
    rock.rotation.y = rand() * Math.PI * 2
    rock.castShadow = true
    rock.receiveShadow = true
    scene.add(rock)
    if (s > 0.6 && r < WORLD_R + 2) obstacles.push({ x, z, r: s * 0.85 })
    n++
  }

  // ---------- grass: thousands of instanced blades swaying in the wind ----------
  const windUniform = { value: 0 }
  {
    const pts = []
    const uvs = []
    const nrms = []
    for (let k = 0; k <= 4; k++) {
      const t = k / 4
      const w = 0.045 * (1 - t * 0.95)
      const bend = t * t * 0.12
      pts.push(-w, t, bend, w, t, bend)
      uvs.push(0, t, 1, t)
      nrms.push(0, 1, 0, 0, 1, 0)
    }
    const idx = []
    for (let k = 0; k < 4; k++) { const b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) }
    const blade = keep(new THREE.BufferGeometry())
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    blade.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(nrms, 3))
    blade.setIndex(idx)
    const mat = keep(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }))
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = windUniform
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying float vBladeY;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vBladeY = position.y;
          vec4 bladeRoot = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float gust = sin(uWind * 1.3 + bladeRoot.x * 0.21 + bladeRoot.z * 0.17) * 0.6 + sin(uWind * 2.9 + bladeRoot.x * 0.8) * 0.2;
          transformed.x += gust * position.y * position.y * 0.35;
          transformed.z += gust * position.y * position.y * 0.15;`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vBladeY;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.45, 1.15, vBladeY);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal); // both sides of a blade face the sky')
    }
    const COUNT = 16000
    const grass = new THREE.InstancedMesh(blade, mat, COUNT)
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const col = new THREE.Color()
    const at = new THREE.Vector3()
    const sc = new THREE.Vector3()
    let n = 0
    for (let tries = 0; n < COUNT && tries < COUNT * 4; tries++) {
      const a = rand() * Math.PI * 2
      const r = 4.2 + Math.sqrt(rand()) * (WORLD_R + 6)
      const x = Math.sin(a) * r
      const z = Math.cos(a) * r
      const clump = noise(x * 0.2 + 600, z * 0.2 + 600, 3)
      if (clump < 0.42 && rand() < 0.8) continue
      if (Math.abs(r - SHRINE_R) < 0.9 && rand() < 0.85) continue
      if (obstacles.some((o) => o.r > 1 && Math.hypot(x - o.x, z - o.z) < o.r + 0.1)) continue
      const h = (0.22 + rand() * 0.4) * (0.6 + clump * 0.8)
      e.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4)
      q.setFromEuler(e)
      m4.compose(at.set(x, heightAt(x, z) - 0.02, z), q, sc.set(1 + rand() * 0.6, h, 1))
      grass.setMatrixAt(n, m4)
      col.setHSL(0.13 + rand() * 0.07, 0.3 + rand() * 0.2, 0.26 + rand() * 0.14)
      grass.setColorAt(n, col)
      n++
    }
    grass.count = n
    grass.receiveShadow = true
    scene.add(grass)
  }

  // ---------- drifting ground mist, embers and moths ----------
  const mistTex = keep(softSprite('rgba(255,255,255,.55)', 'rgba(255,255,255,.18)', 128))
  const mists = []
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: mistTex, color: 0x8a8aa6, transparent: true, opacity: 0.09 + rand() * 0.08, depthWrite: false })))
    const a = rand() * Math.PI * 2
    const r = 6 + rand() * (WORLD_R - 4)
    s.position.set(Math.sin(a) * r, 0, Math.cos(a) * r)
    s.position.y = heightAt(s.position.x, s.position.z) + 0.6 + rand() * 0.6
    s.scale.set(9 + rand() * 8, 2.5 + rand() * 1.5, 1)
    scene.add(s)
    mists.push({ s, speed: 0.15 + rand() * 0.25, phase: rand() * 6 })
  }
  const MOTES = 220
  const moteGeo = keep(new THREE.BufferGeometry())
  const motePos = new Float32Array(MOTES * 3)
  const moteSpeed = new Float32Array(MOTES)
  const resetMote = (i) => {
    const a = rand() * Math.PI * 2
    const r = rand() < 0.5 ? 2.5 + rand() * 1.2 : 6 + rand() * 24
    motePos.set([Math.sin(a) * r, 0.5 + rand() * 1.5, Math.cos(a) * r], i * 3)
    moteSpeed[i] = 0.2 + rand() * 0.6
  }
  for (let i = 0; i < MOTES; i++) { resetMote(i); motePos[i * 3 + 1] += rand() * 6 }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
  scene.add(new THREE.Points(moteGeo, keep(new THREE.PointsMaterial({ map: glowTex, color: 0xffa060, size: 0.12, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))))

  // ---------- the wanderer ----------
  const player = new THREE.Group()
  const body = new THREE.Group()
  player.add(body)
  const robeMat = pbr(robeS, { side: THREE.DoubleSide, roughness: 0.85 })
  const darkMat = pbr(darkClothS, { roughness: 0.9 })
  const leather = keep(new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.7 }))
  const brass = keep(new THREE.MeshStandardMaterial({ color: 0xb08a40, metalness: 1, roughness: 0.35 }))
  const skin = keep(new THREE.MeshStandardMaterial({ color: 0x8a6a58, roughness: 0.75 }))
  const limb = (len, r1, r2, mat) => {
    const pivot = new THREE.Group()
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(r1, r2, len, 12)), mat)
    m.position.y = -len / 2
    pivot.add(m)
    return pivot
  }
  const legL = limb(0.82, 0.075, 0.06, darkMat)
  const legR = limb(0.82, 0.075, 0.06, darkMat)
  legL.position.set(-0.12, 0.9, 0)
  legR.position.set(0.12, 0.9, 0)
  ;[legL, legR].forEach((leg) => {
    const boot = new THREE.Mesh(keep(new THREE.BoxGeometry(0.13, 0.12, 0.26)), leather)
    boot.position.set(0, -0.82, 0.05)
    leg.add(boot)
  })
  const robeGeo = keep(new THREE.LatheGeometry([[0.41, 0.14], [0.34, 0.5], [0.27, 0.9], [0.24, 1.1], [0.27, 1.35], [0.25, 1.55], [0.17, 1.62]].map(([x, y]) => new THREE.Vector2(x, y)), 36))
  const robe = new THREE.Mesh(robeGeo, robeMat)
  const robeBase = robeGeo.attributes.position.array.slice()
  const belt = new THREE.Mesh(keep(new THREE.TorusGeometry(0.245, 0.025, 8, 28)), leather)
  belt.rotation.x = Math.PI / 2
  belt.position.y = 1.08
  const buckle = new THREE.Mesh(keep(new THREE.BoxGeometry(0.07, 0.06, 0.02)), brass)
  buckle.position.set(0, 1.08, 0.25)
  const arm = (side) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.3, 1.52, 0)
    const sleeve = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.07, 0.12, 0.62, 12, 1, true)), robeMat)
    sleeve.position.y = -0.31
    const hand = new THREE.Mesh(keep(new THREE.SphereGeometry(0.05, 12, 8)), skin)
    hand.position.y = -0.66
    hand.scale.set(1, 1.3, 0.8)
    pivot.add(sleeve, hand)
    return pivot
  }
  const armL = arm(-1)
  const armR = arm(1)
  const head = new THREE.Mesh(keep(new THREE.SphereGeometry(0.13, 20, 16)), skin)
  head.position.set(0, 1.78, 0.02)
  head.scale.set(0.95, 1.08, 1)
  const hood = new THREE.Mesh(keep(new THREE.SphereGeometry(0.19, 28, 20, Math.PI * 0.62, Math.PI * 1.76)), robeMat)
  hood.position.set(0, 1.8, -0.01)
  hood.scale.set(1, 1.18, 1.12)
  const hoodTip = new THREE.Mesh(keep(new THREE.ConeGeometry(0.12, 0.26, 16)), robeMat)
  hoodTip.position.set(0, 1.97, -0.1)
  hoodTip.rotation.x = -0.6
  const shade = new THREE.Mesh(keep(new THREE.SphereGeometry(0.135, 16, 12)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 })))
  shade.position.set(0, 1.82, 0.04)
  const capeGeo = keep(new THREE.PlaneGeometry(0.56, 1.25, 4, 10))
  for (let i = 0; i < capeGeo.attributes.position.count; i++) {
    const y = capeGeo.attributes.position.getY(i)
    capeGeo.attributes.position.setX(i, capeGeo.attributes.position.getX(i) * (1.3 - ((y + 0.625) / 1.25) * 0.55))
  }
  const cape = new THREE.Mesh(capeGeo, pbr(darkClothS, { color: 0x8a3038, side: THREE.DoubleSide }))
  cape.position.set(0, 1.0, -0.27)
  const capeBase = capeGeo.attributes.position.array.slice()
  const lantern = new THREE.Group()
  lantern.position.set(0, -0.76, 0.03)
  const cage = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.07, 0.15, 6, 1, true)), keep(new THREE.MeshStandardMaterial({ color: 0x2a2018, metalness: 0.9, roughness: 0.4, wireframe: true })))
  const cap = new THREE.Mesh(keep(new THREE.ConeGeometry(0.075, 0.06, 6)), brass)
  cap.position.y = 0.105
  const flameCore = new THREE.Mesh(keep(new THREE.SphereGeometry(0.03, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: 0xffd9a0 })))
  const lanternGlow = new THREE.Sprite(glowMat(0xffa050, 0.75))
  lanternGlow.scale.set(0.8, 0.8, 1)
  lantern.add(cage, cap, flameCore, lanternGlow)
  armR.add(lantern)
  body.add(legL, legR, robe, belt, buckle, armL, armR, head, hood, hoodTip, shade, cape)
  shadowy(body)
  shade.castShadow = false
  cage.castShadow = false
  const lanternLight = new THREE.PointLight(0xffa860, 14, 15, 1.6)
  player.add(lanternLight)
  scene.add(player)

  player.position.set(0, heightAt(0, 10), 10)
  let heading = Math.PI
  let camYaw = 0
  let walkPhase = 0
  let lastFoot = 0
  let speedNow = 0
  let time = 0
  let talkTarget = null
  let relicState = 'hidden'
  let oracleMood = 0
  let oracleFlash = new THREE.Color(0xff4a18)
  let danger = 0
  const camPos = new THREE.Vector3(0, 5, 18)
  const camLook = new THREE.Vector3(0, 1.6, 10)
  const tmp = new THREE.Vector3()
  const color = new THREE.Color()

  // ---------- post-processing ----------
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.78)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const film = new ShaderPass(FilmShader)
  composer.addPass(film)

  function targetOf(near) {
    if (!near) return null
    if (near.type === 'shrine') return shrines[near.index].group.position
    if (near.type === 'relic') return relic.position
    return altar.position
  }

  function findNear() {
    const p = player.position
    let best = null
    let bestD = Infinity
    const consider = (type, index, pos, reach) => {
      const d = Math.hypot(p.x - pos.x, p.z - pos.z)
      if (d < reach && d < bestD) { best = { type, index }; bestD = d }
    }
    shrines.forEach((s, i) => consider('shrine', i, s.group.position, TALK_R))
    consider('altar', 0, altar.position, 5.8)
    if (relicState === 'ready') consider('relic', 0, relic.position, 2.6)
    return best
  }

  function collide() {
    const p = player.position
    const list = relicState === 'ready' ? [...obstacles, relicObstacle] : obstacles
    for (const o of list) {
      const dx = p.x - o.x
      const dz = p.z - o.z
      const d = Math.hypot(dx, dz)
      const min = o.r + PLAYER_R
      if (d < min && d > 0.0001) {
        p.x = o.x + (dx / d) * min
        p.z = o.z + (dz / d) * min
      }
    }
    const r = Math.hypot(p.x, p.z)
    if (r > WORLD_R) { p.x *= WORLD_R / r; p.z *= WORLD_R / r }
  }

  // drop the picture quality once if the computer cannot keep up
  let perfFrames = 0
  let perfTime = 0
  let lowered = false
  function watchSpeed(dt) {
    if (lowered) return
    perfFrames++
    perfTime += dt
    if (perfFrames === 120) {
      if (perfTime / perfFrames > 1 / 28) {
        lowered = true
        renderer.setPixelRatio(1)
        composer.setPixelRatio(1)
        bloom.strength = 0.6
      }
      perfFrames = 0
      perfTime = 0
    }
  }

  function update(rawDt, input = {}) {
    const dt = Math.min(rawDt, 0.05)
    time += dt
    watchSpeed(rawDt)
    // ----- move -----
    const f = (input.forward ? 1 : 0) - (input.back ? 1 : 0)
    const s = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    camYaw += (input.turn || 0) * dt * 2.2
    let moving = false
    if (!talkTarget && (f || s)) {
      const fx = -Math.sin(camYaw)
      const fz = -Math.cos(camYaw)
      const rx = Math.cos(camYaw)
      const rz = -Math.sin(camYaw)
      let dx = fx * f + rx * s
      let dz = fz * f + rz * s
      const len = Math.hypot(dx, dz)
      dx /= len
      dz /= len
      const speed = input.run ? 6.2 : 3.4
      speedNow += (speed - speedNow) * Math.min(1, dt * 6)
      player.position.x += dx * speedNow * dt
      player.position.z += dz * speedNow * dt
      const want = Math.atan2(dx, dz)
      let diff = want - heading
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      heading += diff * Math.min(1, dt * 10)
      moving = true
      if (f > 0 && !s && !input.dragging) {
        let cd = heading + Math.PI - camYaw
        cd = Math.atan2(Math.sin(cd), Math.cos(cd))
        camYaw += cd * Math.min(1, dt * 1.2)
      }
    } else {
      speedNow += (0 - speedNow) * Math.min(1, dt * 9)
    }
    collide()
    player.position.y += (heightAt(player.position.x, player.position.z) - player.position.y) * Math.min(1, dt * 14)
    if (talkTarget) {
      const t = targetOf(talkTarget)
      const want = Math.atan2(t.x - player.position.x, t.z - player.position.z)
      let diff = want - heading
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      heading += diff * Math.min(1, dt * 7)
    }
    body.rotation.y = heading

    // ----- walking: legs, arms, a slight bob and lean; the robe and cloak sway -----
    const stride = Math.min(1.4, speedNow / 3.4)
    walkPhase += dt * (3 + speedNow * 1.9)
    const foot = Math.floor(walkPhase / Math.PI) // a foot lands twice per stride
    const stepped = foot !== lastFoot && moving && speedNow > 0.8
    lastFoot = foot
    const swing = Math.sin(walkPhase) * 0.55 * Math.min(1, stride)
    legL.rotation.x = swing
    legR.rotation.x = -swing
    armL.rotation.x = -swing * 0.7
    armL.rotation.z = -0.08
    armR.rotation.x = swing * 0.35 - 0.12
    armR.rotation.z = 0.1
    lantern.rotation.x = -armR.rotation.x + Math.sin(time * 2.2) * 0.05 + swing * 0.15
    body.position.y = Math.abs(Math.cos(walkPhase)) * 0.045 * Math.min(1, stride) + Math.sin(time * 1.8) * 0.006
    body.rotation.x = moving ? stride * 0.06 : 0
    const rp = robeGeo.attributes.position
    for (let i = 0; i < rp.count; i++) {
      const y = robeBase[i * 3 + 1]
      const k = Math.max(0, (0.95 - y) / 0.8)
      rp.array[i * 3 + 2] = robeBase[i * 3 + 2] - k * k * stride * 0.12 + Math.sin(walkPhase * 2 + robeBase[i * 3] * 6) * 0.015 * k * stride
      rp.array[i * 3] = robeBase[i * 3] * (1 + Math.sin(walkPhase) * 0.05 * k * stride * Math.sign(robeBase[i * 3]))
    }
    rp.needsUpdate = true
    const cp = capeGeo.attributes.position
    for (let i = 0; i < cp.count; i++) {
      const k = (0.625 - capeBase[i * 3 + 1]) / 1.25
      cp.array[i * 3 + 2] = capeBase[i * 3 + 2] - k * k * (0.15 + stride * 0.45) + Math.sin(time * 4 + k * 5 + capeBase[i * 3] * 4) * 0.03 * k
    }
    cp.needsUpdate = true
    const flick = 0.88 + Math.sin(time * 13) * 0.06 + Math.sin(time * 7.3 + 1) * 0.06
    lantern.getWorldPosition(tmp)
    lanternLight.position.copy(tmp).sub(player.position)
    lanternLight.position.y += 0.1
    lanternLight.intensity = 14 * flick
    lanternGlow.material.opacity = 0.65 * flick

    // ----- shrines -----
    const near = findNear()
    shrineLight.intensity = 0
    shrines.forEach((sh, i) => {
      const alive = sh.charges > 0
      const isNear = near?.type === 'shrine' && near.index === i
      const bob = Math.sin(time * 1.5 + sh.phase) * 0.1
      sh.orb.position.y = 2.1 + bob
      sh.glow.position.y = 2.1 + bob
      const strength = alive ? 0.5 + 0.5 * (sh.charges / SHRINE_CHARGES) : 0
      sh.flash = Math.max(0, sh.flash - dt * 1.2)
      color.copy(alive ? SPIRIT : SPENT).lerp(sh.flashColor, sh.flash)
      sh.orbMat.emissive.copy(color)
      sh.orbMat.emissiveIntensity = (alive ? 1.2 + strength * 1.6 : 0.05) + sh.flash * 3
      sh.glow.material.color.copy(color)
      sh.glow.material.opacity = Math.max(strength * (0.45 + Math.sin(time * 2.4 + sh.phase) * 0.1), sh.flash * 0.9)
      const sc = (1.8 + strength * 1.4) * (1 + sh.flash * 0.6)
      sh.glow.scale.set(sc, sc, 1)
      sh.pips.forEach((p, k) => {
        p.material.emissive.copy(k < sh.charges ? SPIRIT : SPENT)
        p.material.emissiveIntensity = k < sh.charges ? 2 : 0
      })
      sh.halo.material.opacity += ((isNear ? (alive ? 0.45 : 0.15) : 0) - sh.halo.material.opacity) * Math.min(1, dt * 6)
      sh.halo.material.color.copy(alive ? SPIRIT : SPENT)
      if (isNear && alive) {
        shrineLight.position.set(sh.group.position.x, sh.group.position.y + 2.2, sh.group.position.z)
        shrineLight.color.copy(color)
        shrineLight.intensity = 10 + sh.flash * 30
      }
    })

    // ----- the Oracle -----
    const toPlayer = Math.atan2(player.position.x, player.position.z)
    let od = toPlayer - oracle.rotation.y
    od = Math.atan2(Math.sin(od), Math.cos(od))
    oracle.rotation.y += od * Math.min(1, dt * 1.6)
    oracle.position.y = 1.05 + Math.sin(time * 1.1) * 0.12
    const ro = oracleRobeGeo.attributes.position
    for (let i = 0; i < ro.count; i++) {
      const y = oracleRobeBase[i * 3 + 1]
      const k = Math.max(0, 1 - y / 1.2)
      const ang = Math.atan2(oracleRobeBase[i * 3 + 2], oracleRobeBase[i * 3])
      const w = 1 + Math.sin(ang * 5 + time * 1.7) * 0.06 * k
      ro.array[i * 3] = oracleRobeBase[i * 3] * w
      ro.array[i * 3 + 2] = oracleRobeBase[i * 3 + 2] * w
      ro.array[i * 3 + 1] = y + Math.sin(ang * 7 + time * 2.3) * 0.05 * k
    }
    ro.needsUpdate = true
    oracleMood = Math.max(0, oracleMood - dt * 0.8)
    color.set(0xff6a20).lerp(oracleFlash, oracleMood)
    eyeMat.color.copy(color)
    oracleEyes.forEach(({ glow }) => {
      glow.material.color.copy(color)
      const k = 0.3 * (1 + oracleMood * 1.2)
      glow.scale.set(k, k, 1)
    })
    altarLight.intensity = 22 + Math.sin(time * 9) * 2.5 + Math.sin(time * 5.7) * 2 + oracleMood * 40
    altarLight.color.set(0xff7a3a).lerp(oracleFlash, oracleMood * 0.7)
    runeRing.material.opacity = 0.18 + Math.sin(time * 2) * 0.06 + (near?.type === 'altar' ? 0.35 : 0)

    // ----- fire, wind, mist, motes -----
    fires.forEach((fl, i) => {
      fl.layers.forEach((l, k) => {
        const n1 = Math.sin(time * (9 + k * 3) + fl.phase + k) * 0.5 + Math.sin(time * (15 + k * 5) + fl.phase * 2) * 0.5
        l.scale.y = 0.8 * fl.scale * (1 + k * 0.25) * (1 + n1 * 0.18)
        l.scale.x = 0.35 * fl.scale * (1 + k * 0.35) * (1 - n1 * 0.08)
        l.material.rotation = Math.sin(time * 3 + fl.phase + k) * 0.08
      })
      fl.halo.material.opacity = 0.3 + Math.sin(time * 11 + i) * 0.05
    })
    windUniform.value = still ? 0 : time
    if (!still) {
      mists.forEach((m) => {
        m.s.position.x += Math.sin(time * 0.1 + m.phase) * m.speed * dt
        m.s.material.rotation = Math.sin(time * 0.05 + m.phase) * 0.2
      })
      for (let i = 0; i < MOTES; i++) {
        motePos[i * 3 + 1] += moteSpeed[i] * dt
        motePos[i * 3] += Math.sin(time * 1.3 + i) * dt * 0.25
        motePos[i * 3 + 2] += Math.cos(time * 1.1 + i) * dt * 0.25
        if (motePos[i * 3 + 1] > 7) resetMote(i)
      }
      moteGeo.attributes.position.needsUpdate = true
    }

    // ----- the relic -----
    if (relic.visible) {
      chalice.rotation.y += dt * 0.6
      beamMat.uniforms.uTime.value = time
      relicGlow.material.opacity = 0.55 + Math.sin(time * 3) * 0.15
      relicLight.intensity = 7 + Math.sin(time * 3) * 1.5
    }

    // ----- camera -----
    const p = player.position
    let dist = 6.2
    let height = 2.9
    const look = new THREE.Vector3(p.x, p.y + 1.55, p.z)
    let yaw = camYaw
    if (talkTarget) {
      const t = targetOf(talkTarget)
      yaw = Math.atan2(p.x - t.x, p.z - t.z) + 0.55
      look.set((p.x + t.x) / 2, Math.max(p.y, t.y) + 1.8, (p.z + t.z) / 2)
      dist = 5.6
      height = 2.0
    }
    for (let step = 1; step <= 12; step++) { // pull in when a shrine or the altar is in the way
      const d = (dist * step) / 12
      const cx = look.x + Math.sin(yaw) * d
      const cz = look.z + Math.cos(yaw) * d
      if (obstacles.some((o) => o.r >= 1.5 && Math.hypot(cx - o.x, cz - o.z) < o.r + 0.7)) {
        const k = Math.max(2.2, d - dist / 12) / dist
        dist *= k
        height = 1.2 + (height - 1.2) * (0.6 + 0.4 * k) + (1 - k) * 1.5
        break
      }
    }
    const want = new THREE.Vector3(look.x + Math.sin(yaw) * dist, look.y + height - 1.2, look.z + Math.cos(yaw) * dist)
    want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.6)
    camPos.lerp(want, Math.min(1, dt * (talkTarget ? 3 : 6)))
    camLook.lerp(look, Math.min(1, dt * 8))
    camera.position.copy(camPos)
    camera.lookAt(camLook)

    // the moon's shadow box follows the player; the sky stays centred on the camera
    moon.target.position.copy(p)
    moon.position.copy(MOON_DIR).multiplyScalar(60).add(p)
    sky.position.copy(camera.position)
    clouds.position.copy(camera.position)
    cloudMat.uniforms.uTime.value = still ? 0 : time
    stars.position.copy(camera.position)
    moonDisc.position.copy(MOON_DIR).multiplyScalar(360).add(camera.position)
    moonHalo.position.copy(moonDisc.position)

    film.uniforms.uTime.value = time
    film.uniforms.uDanger.value += (danger - film.uniforms.uDanger.value) * Math.min(1, dt * 2)
    if (!renderer.getContext().isContextLost()) composer.render(dt)
    return { near, x: p.x, z: p.z, heading, camYaw, stepped, speed: speedNow, fireDist: Math.hypot(p.x, p.z) }
  }

  function setState({ charges, relic: rs } = {}) {
    if (charges) charges.forEach((c, i) => { if (shrines[i]) shrines[i].charges = c })
    if (rs) {
      relicState = rs
      relic.visible = rs === 'ready'
    }
  }

  // An answer arrives: the shrine (or the Oracle) flashes its colour.
  function pulse(target, kind) {
    const c = kind === 'yes' ? 0xffd070 : kind === 'no' ? 0xff3030 : kind === 'win' ? 0xffffff : kind === 'wrong' ? 0xff3030 : 0xb48aff
    if (target?.type === 'shrine' && shrines[target.index]) {
      shrines[target.index].flash = 1
      shrines[target.index].flashColor.set(c)
    } else {
      oracleMood = 1
      oracleFlash = new THREE.Color(c)
    }
  }

  function setDanger(level) { danger = Math.max(0, Math.min(1, level || 0)) }
  function setTalking(target) { talkTarget = target || null }
  function rotate(dx) { camYaw -= dx * 0.006 }

  function resize(w, h) {
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
    camera.aspect = w / Math.max(1, h)
    camera.updateProjectionMatrix()
  }

  const layout = {
    radius: WORLD_R,
    altar: { x: 0, z: 0 },
    relic: { x: relic.position.x, z: relic.position.z },
    shrines: shrines.map((s) => ({ name: s.name, x: s.group.position.x, z: s.group.position.z }))
  }

  function dispose() {
    disposables.forEach((d) => d.dispose?.())
    scene.traverse((o) => {
      if (o.geometry && !disposables.includes(o.geometry)) o.geometry.dispose?.()
      if (o.material && !disposables.includes(o.material)) o.material.dispose?.()
    })
    bloom.dispose?.()
    composer.dispose?.()
    renderer.dispose()
    renderer.forceContextLoss?.() // give the WebGL context back to the browser at once
  }

  return { update, setState, pulse, setTalking, setDanger, rotate, resize, dispose, layout }
}
