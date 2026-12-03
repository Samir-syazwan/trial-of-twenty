<script setup>
// The Oracle as a 3D hooded figure: it floats, watches the pointer, blinks,
// holds a glowing orb and reacts to the game (yes / no / maybe / hint, wins,
// deaths). mini = a close-up of the hood for small spots like the health bar.
// If WebGL is unavailable, the slot content (a flat fallback) is shown.
import * as THREE from 'three'

const props = defineProps({ mini: Boolean })
const host = ref(null)
const canvas = ref(null)
const failed = ref(false)

let renderer = null
let raf = 0
let last = 0
let alive = true
let reduced = false
let resizeObs = null
const disposables = []
const keep = (x) => (disposables.push(x), x)
const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
const mood = { kind: 'idle', t: 99 }
const rand = (a, b) => a + Math.random() * (b - a)

const ORB = { idle: 0xff4a20, yes: 0xfff0c0, no: 0xff1010, maybe: 0xb05aff, hint: 0xffc040, win: 0x553333, lose: 0xff0000 }

function build() {
  renderer = new THREE.WebGLRenderer({ canvas: canvas.value, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(props.mini ? 30 : 28, 1, 0.1, 50)
  if (props.mini) {
    camera.position.set(0, 2.02, 1.75)
    camera.lookAt(0, 2.0, 0)
  } else {
    camera.position.set(0, 1.5, 6.1)
    camera.lookAt(0, 1.33, 0)
  }

  scene.add(new THREE.HemisphereLight(0x8a4048, 0x0a0204, 1.1))
  const rimL = new THREE.DirectionalLight(0xff6a2a, 3)
  rimL.position.set(-3, 2.5, -2)
  const rimR = new THREE.DirectionalLight(0x8a4aff, 2.2)
  rimR.position.set(3, 2.5, -2)
  const fill = new THREE.DirectionalLight(0xffd0b0, 0.7)
  fill.position.set(0.5, 2, 4)
  scene.add(rimL, rimR, fill)

  const glowTex = keep(radialTexture())
  const oracle = new THREE.Group()
  scene.add(oracle)
  const body = new THREE.Group()
  oracle.add(body)

  // tattered robe (lathe profile with a ragged hem)
  const robeProfile = [[0.98, 0], [0.86, 0.25], [0.66, 0.75], [0.52, 1.25], [0.44, 1.55], [0.34, 1.72], [0.2, 1.8]].map(([r, y]) => new THREE.Vector2(r, y))
  const robeGeo = keep(new THREE.LatheGeometry(robeProfile, 48))
  const pos = robeGeo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.05) pos.setY(i, pos.getY(i) + rand(-0.16, 0.06))
  }
  robeGeo.computeVertexNormals()
  const robeMat = keep(new THREE.MeshStandardMaterial({ color: 0x2e0f16, roughness: 0.92, metalness: 0.05, side: THREE.DoubleSide }))
  body.add(new THREE.Mesh(robeGeo, robeMat))
  // gold trim bands
  const gold = keep(new THREE.MeshStandardMaterial({ color: 0xc9a227, emissive: 0x6b4a10, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.3 }))
  for (const [y, r] of [[0.32, 0.84], [1.2, 0.55]]) {
    const band = new THREE.Mesh(keep(new THREE.TorusGeometry(r, 0.018, 8, 64)), gold)
    band.rotation.x = Math.PI / 2
    band.position.y = y
    body.add(band)
  }

  // hood, open at the front, with darkness inside
  const head = new THREE.Group()
  head.position.y = 1.62
  body.add(head)
  const hoodProfile = [[0.36, 0], [0.45, 0.2], [0.47, 0.45], [0.4, 0.7], [0.24, 0.88], [0.06, 0.98], [0, 1.0]].map(([r, y]) => new THREE.Vector2(r, y))
  const hood = new THREE.Mesh(keep(new THREE.LatheGeometry(hoodProfile, 40, 0.72, Math.PI * 2 - 1.44)), robeMat)
  head.add(hood)
  const hoodRim = new THREE.Mesh(keep(new THREE.TorusGeometry(0.3, 0.016, 8, 40, Math.PI * 1.15)), gold)
  hoodRim.position.set(0, 0.42, 0.27)
  hoodRim.rotation.set(-0.2, 0, -Math.PI * 0.075) // arc centred over the top of the opening
  head.add(hoodRim)
  const voidM = new THREE.Mesh(keep(new THREE.SphereGeometry(0.33, 24, 16)), keep(new THREE.MeshBasicMaterial({ color: 0x000000 })))
  voidM.position.set(0, 0.4, 0.04)
  voidM.scale.set(1, 1.15, 0.85)
  head.add(voidM)

  const eyeMat = keep(new THREE.MeshBasicMaterial({ color: 0xffd090 }))
  const eyeGlowMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3a10, blending: THREE.AdditiveBlending, depthWrite: false }))
  const eyes = [-0.105, 0.105].map((x) => {
    const g = new THREE.Group()
    g.position.set(x, 0.4, 0.3)
    const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.034, 16, 12)), eyeMat)
    const glow = new THREE.Sprite(eyeGlowMat)
    glow.scale.setScalar(0.32)
    g.add(e, glow)
    head.add(g)
    return g
  })
  const faceLight = new THREE.PointLight(0xff5a20, 1.2, 1.5, 1.5)
  faceLight.position.set(0, 0.4, 0.45)
  head.add(faceLight)

  // sleeves reaching forward to cradle an orb
  const sleeveGeo = keep(new THREE.CylinderGeometry(0.075, 0.17, 1, 16, 1, true))
  const handMat = keep(new THREE.MeshStandardMaterial({ color: 0xc8b8a0, roughness: 0.6 }))
  const UP = new THREE.Vector3(0, 1, 0)
  for (const side of [-1, 1]) {
    const a = new THREE.Vector3(side * 0.38, 1.55, 0.02)
    const b = new THREE.Vector3(side * 0.16, 1.08, 0.5)
    const sleeve = new THREE.Mesh(sleeveGeo, robeMat)
    const d = new THREE.Vector3().subVectors(a, b)
    sleeve.position.addVectors(a, b).multiplyScalar(0.5)
    sleeve.quaternion.setFromUnitVectors(UP, d.clone().normalize())
    sleeve.scale.y = d.length()
    body.add(sleeve)
    for (let k = 0; k < 3; k++) {
      const finger = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.012, 0.009, 0.11, 6)), handMat)
      finger.position.set(side * (0.11 - k * 0.025), 1.02 + k * 0.025, 0.56 + k * 0.02)
      finger.rotation.set(0.4, 0, side * 0.9)
      body.add(finger)
    }
  }
  const orbMat = keep(new THREE.MeshBasicMaterial({ color: ORB.idle }))
  const orb = new THREE.Mesh(keep(new THREE.SphereGeometry(0.13, 32, 24)), orbMat)
  orb.position.set(0, 1.12, 0.62)
  const orbGlowMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: ORB.idle, blending: THREE.AdditiveBlending, depthWrite: false }))
  const orbGlow = new THREE.Sprite(orbGlowMat)
  orbGlow.position.copy(orb.position)
  const orbLight = new THREE.PointLight(ORB.idle, 2.5, 3, 1.5)
  orbLight.position.copy(orb.position)
  body.add(orb, orbGlow, orbLight)

  // amulet
  const amulet = new THREE.Mesh(keep(new THREE.TorusGeometry(0.075, 0.014, 8, 32)), gold)
  amulet.position.set(0, 1.42, 0.43)
  amulet.rotation.x = -0.35
  const gem = new THREE.Mesh(keep(new THREE.SphereGeometry(0.035, 12, 10)), keep(new THREE.MeshBasicMaterial({ color: 0xff2020 })))
  gem.position.copy(amulet.position)
  body.add(amulet, gem)

  // orbiting runes and red mist
  const fx = glowPoints(120, glowTex)
  scene.add(fx.points)
  const mist = Array.from({ length: 70 }, () => ({ a: rand(0, 6.3), r: rand(0.7, 1.25), y: rand(0, 0.6), v: rand(0.2, 0.6), s: rand(0.15, 0.4) }))

  const color = new THREE.Color()
  let blinkIn = rand(2, 5)
  let blink = 0
  let spin = 0

  function frame(dt, time) {
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4)
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4)
    mood.t += dt
    const k = mood.t < 1.6 ? 1 - mood.t / 1.6 : 0 // reaction strength, fades out
    const kind = mood.kind

    // float and watch the pointer
    let lift = Math.sin(time * 1.2) * 0.06
    let tiltX = -pointer.y * 0.2
    let tiltZ = Math.sin(time * 0.7) * 0.03
    if (kind === 'yes') tiltX -= 0.25 * k // recoils
    if (kind === 'no' || kind === 'wrong') tiltZ += Math.sin(time * 40) * 0.06 * k // cackles
    if (kind === 'maybe') tiltZ += 0.22 * k
    if (kind === 'lose') lift += 0.25 * Math.min(1, mood.t)
    if (kind === 'win') lift -= 0.35 * Math.min(1, mood.t / 1.5)
    oracle.position.y = lift
    body.rotation.y += (pointer.x * 0.45 - body.rotation.y) * Math.min(1, dt * 3)
    body.rotation.x = tiltX * 0.4
    body.rotation.z = tiltZ
    head.rotation.x = tiltX * 0.6
    head.rotation.y = pointer.x * 0.25

    // blink
    blinkIn -= dt
    if (blinkIn <= 0) {
      blink = 0.14
      blinkIn = rand(3, 7)
    }
    blink = Math.max(0, blink - dt)
    const open = blink > 0 ? 0.1 : 1
    let eyeSize = 1
    if (kind === 'lose') eyeSize = 1.8
    else if (kind === 'win') eyeSize = 0.55
    else if (kind === 'no' || kind === 'wrong') eyeSize = 1 + 0.6 * k
    else if (kind === 'yes') eyeSize = 1 + 0.4 * k
    for (const e of eyes) e.scale.set(eyeSize, eyeSize * open, eyeSize)
    eyeGlowMat.color.set(kind === 'yes' && k > 0 ? 0xffe0a0 : kind === 'win' ? 0x551010 : 0xff3a10)
    faceLight.intensity = 1.2 * eyeSize * (0.85 + Math.random() * 0.15)

    // orb colour and pulse
    const target = ORB[kind] ?? ORB.idle
    color.set(k > 0 || kind === 'win' || kind === 'lose' ? target : ORB.idle)
    orbMat.color.lerp(color, Math.min(1, dt * 6))
    orbGlowMat.color.copy(orbMat.color)
    orbLight.color.copy(orbMat.color)
    const pulse = 1 + Math.sin(time * 3) * 0.08 + (kind === 'hint' ? 0.8 * k : 0)
    orbGlow.scale.setScalar(0.75 * pulse)
    orbLight.intensity = (kind === 'win' ? 0.6 : 2.5) * pulse
    orb.position.y = 1.12 + Math.sin(time * 2.1) * 0.02

    spin += dt * (0.5 + (kind === 'hint' ? 3 * k : 0))
    amulet.rotation.z = Math.sin(time) * 0.2

    fx.begin()
    for (let i = 0; i < 10; i++) {
      const a = spin + (i / 10) * Math.PI * 2
      const c = orbMat.color
      fx.push(Math.cos(a) * 1.15, 0.85 + Math.sin(a * 2 + time) * 0.05 + lift, Math.sin(a) * 1.15, 0.12, c.r, c.g, c.b, 0.8)
    }
    for (const m of mist) {
      m.a += m.v * dt
      fx.push(Math.cos(m.a) * m.r, m.y + Math.sin(time + m.a) * 0.05, Math.sin(m.a) * m.r, m.s * 2.2, 0.55, 0.06, 0.06, 0.18)
    }
    fx.end()

    renderer.render(scene, camera)
  }

  function size() {
    const w = host.value.clientWidth || 1
    const h = host.value.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    fx.mat.uniforms.scale.value = (renderer.getPixelRatio() * h) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
  }

  return { frame, size, dispose: () => fx.dispose() }
}

let scene3 = null

function loop(now) {
  if (!alive) return
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
  last = now
  scene3.frame(dt, now / 1000)
  raf = requestAnimationFrame(loop)
}

function onMove(e) {
  const r = host.value?.getBoundingClientRect()
  if (!r) return
  pointer.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)))
  pointer.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)))
}

const react = (kind) => () => { mood.kind = kind; mood.t = 0 }
const handlers = {
  'tq:fight': (e) => { mood.kind = e.detail; mood.t = 0 },
  'tq:hit': react('wrong'),
  'tq:celebrate': react('win'),
  'tq:death': react('lose'),
  'tq:reset': react('idle')
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    scene3 = build()
  } catch {
    failed.value = true
    return
  }
  scene3.size()
  resizeObs = new ResizeObserver(() => scene3?.size())
  resizeObs.observe(host.value)
  window.addEventListener('pointermove', onMove)
  for (const [n, fn] of Object.entries(handlers)) window.addEventListener(n, fn)
  if (reduced) scene3.frame(0, 0)
  else raf = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  alive = false
  cancelAnimationFrame(raf)
  resizeObs?.disconnect()
  window.removeEventListener('pointermove', onMove)
  for (const [n, fn] of Object.entries(handlers)) window.removeEventListener(n, fn)
  scene3?.dispose()
  for (const d of disposables) d.dispose?.()
  renderer?.dispose()
  renderer?.forceContextLoss?.()
})
</script>

<template>
  <div ref="host" class="oracle3d" :class="{ mini }" aria-hidden="true">
    <canvas v-show="!failed" ref="canvas" />
    <slot v-if="failed" />
  </div>
</template>

<style scoped>
.oracle3d { position: relative; display: inline-block; }
.oracle3d canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
</style>
