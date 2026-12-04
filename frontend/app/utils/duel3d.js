// 3D view of a duel made with createDuel(). The duel engine still runs the
// fight (poses, hits, camera moves); this file turns its skeletons, particles
// and camera into a lit three.js scene.
//
//   const view = createDuelView(canvas, duel, { stage: true })
//   view.resize(w, h) after duel.layout(...)
//   each frame: duel.update(dt); view.render()
//
// stage: true  -> full 3D arena (stone floor, pillars, torches, fog, shadows)
// stage: false -> transparent layer, so a painted background shows behind it
import * as THREE from 'three'
import { buildArenaWorld } from './arena3d'

const UP = new THREE.Vector3(0, 1, 0)
const LOOK = {
  fire: { body: 0x6a2a16, back: 0x40180c, trim: 0xff7a2a, extra: 0xd9c9a0, cloth: 0x3a0606, blade: 0xffb050, eyes: 0xffc060, light: 0xff7a30 },
  ice: { body: 0x2c4c72, back: 0x1a2e4c, trim: 0x8fe3ff, extra: 0x23446a, cloth: 0x0f2238, blade: 0xc8f6ff, eyes: 0xa8f2ff, light: 0x6fc8ff }
}
const RING_RGB = (rgb) => rgb.split(',').map((n) => Number(n) / 255)

export function radialTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,.4)') {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, inner)
  grad.addColorStop(0.35, mid)
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function stoneTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#2a1a1a'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const v = 20 + Math.random() * 40
    g.fillStyle = `rgba(${v + 10},${v * 0.7},${v * 0.7},${Math.random() * 0.5})`
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4)
  }
  g.strokeStyle = 'rgba(0,0,0,.85)'
  g.lineWidth = 4
  for (let i = 0; i <= 256; i += 128) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke()
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke()
  }
  // a few blood stains
  for (let i = 0; i < 3; i++) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    const grad = g.createRadialGradient(x, y, 0, x, y, 30)
    grad.addColorStop(0, 'rgba(90,0,6,.6)')
    grad.addColorStop(1, 'rgba(90,0,6,0)')
    g.fillStyle = grad
    g.fillRect(x - 30, y - 30, 60, 60)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(14, 14)
  t.anisotropy = 4
  return t
}

// Additive glowing points with per-point size (world units) and colour.
export function glowPoints(max, map) {
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array(max * 3)
  const size = new Float32Array(max)
  const tint = new Float32Array(max * 4)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage))
  geo.setDrawRange(0, 0)
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, scale: { value: 500 } },
    vertexShader: `
      attribute float size;
      attribute vec4 tint;
      uniform float scale;
      varying vec4 vTint;
      void main() {
        vTint = tint;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec4 vTint;
      void main() {
        float a = texture2D(map, gl_PointCoord).a;
        gl_FragColor = vec4(vTint.rgb * vTint.a * a, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  let n = 0
  return {
    points,
    mat,
    begin() { n = 0 },
    push(x, y, z, s, r, g, b, a) {
      if (n >= max) return
      pos[n * 3] = x
      pos[n * 3 + 1] = y
      pos[n * 3 + 2] = z
      size[n] = s
      tint[n * 4] = r
      tint[n * 4 + 1] = g
      tint[n * 4 + 2] = b
      tint[n * 4 + 3] = a
      n++
    },
    end() {
      geo.setDrawRange(0, n)
      geo.attributes.position.needsUpdate = true
      geo.attributes.size.needsUpdate = true
      geo.attributes.tint.needsUpdate = true
    },
    dispose() { geo.dispose(); mat.dispose() }
  }
}

export function createDuelView(canvas, duel, opts = {}) {
  const world = !!opts.world
  const stage = !!opts.stage
  const opaque = stage || world
  const mood = { death: 0 }
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !opaque, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  renderer.setClearColor(0x000000, opaque ? 1 : 0)
  if (opaque) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
  }

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, world ? 10 : 5, world ? 90000 : 8000)
  const disposables = []
  const keep = (x) => (disposables.push(x), x)
  const glowTex = keep(radialTexture())
  let W = 1
  let H = 1

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x8a5058, 0x100406, stage ? 1.1 : 1.3))
  const key = new THREE.DirectionalLight(0xffe2c4, stage ? 1.8 : 2)
  key.position.set(120, 520, 620)
  scene.add(key)
  const rimFire = new THREE.DirectionalLight(0xff7a30, 3.2)
  rimFire.position.set(-500, 220, -380)
  scene.add(rimFire)
  const rimIce = new THREE.DirectionalLight(0x7fd0ff, 3.2)
  rimIce.position.set(500, 220, -380)
  scene.add(rimIce)
  if (opaque) {
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -700, right: 700, top: 700, bottom: -200, near: 50, far: 2000 })
    key.shadow.bias = -0.0015
  }

  // ---------- arena ----------
  const torches = []
  let embers = null
  if (stage) {
    scene.background = new THREE.Color(0x070206)
    scene.fog = new THREE.FogExp2(0x14040a, 0.00075)
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(5000, 5000)), keep(new THREE.MeshStandardMaterial({ map: keep(stoneTexture()), color: 0x8a6a6a, roughness: 0.88, metalness: 0.1 })))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)
    // glowing summoning circle under the fighters
    const circleMat = keep(new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))
    for (const [r1, r2] of [[230, 236], [200, 203], [120, 122]]) {
      const ring = new THREE.Mesh(keep(new THREE.RingGeometry(r1, r2, 96)), circleMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.6
      scene.add(ring)
    }
    const stone = keep(new THREE.MeshStandardMaterial({ color: 0x3a2626, roughness: 0.9, metalness: 0.05 }))
    const pillarGeo = keep(new THREE.CylinderGeometry(38, 46, 900, 18))
    const capGeo = keep(new THREE.BoxGeometry(120, 34, 120))
    for (const [x, z] of [[-420, -430], [420, -430], [-880, -620], [880, -620], [-1350, -820], [1350, -820], [-200, -1100], [200, -1100]]) {
      const p = new THREE.Mesh(pillarGeo, stone)
      p.position.set(x, 450, z)
      p.castShadow = true
      p.receiveShadow = true
      scene.add(p)
      const cap = new THREE.Mesh(capGeo, stone)
      cap.position.set(x, 20, z)
      scene.add(cap)
    }
    // torches on the front pillars
    const flameMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, blending: THREE.AdditiveBlending, depthWrite: false }))
    const coreMat = keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe0a0, blending: THREE.AdditiveBlending, depthWrite: false }))
    for (const [x, z] of [[-420, -380], [420, -380], [-880, -570], [880, -570]]) {
      const light = new THREE.PointLight(0xff7a30, 260, 1100, 1)
      light.position.set(x, 300, z + 20)
      scene.add(light)
      const flame = new THREE.Sprite(flameMat)
      flame.position.set(x, 300, z + 8)
      const core = new THREE.Sprite(coreMat)
      core.position.set(x, 296, z + 10)
      scene.add(flame, core)
      torches.push({ light, flame, core, seed: Math.random() * 10 })
    }
    // a dim blood-moon glow far behind
    const moon = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xa01810, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })))
    moon.position.set(420, 900, -2600)
    moon.scale.set(1400, 1400, 1)
    scene.add(moon)
    embers = glowPoints(140, glowTex)
    embers.seeds = Array.from({ length: 140 }, () => ({ x: (Math.random() - 0.5) * 2000, z: -900 + Math.random() * 1100, y: Math.random() * 700, v: 20 + Math.random() * 50, s: 3 + Math.random() * 5, ph: Math.random() * 6 }))
    scene.add(embers.points)
  }

  const land = world ? buildArenaWorld(scene, { glowTex, glowPoints, stoneTexture, radialTexture, keep, mood }) : null

  // ---------- fighters ----------
  const geo = {
    sphere: keep(new THREE.SphereGeometry(1, 18, 14)),
    cone: keep(new THREE.ConeGeometry(1, 1, 14)),
    box: keep(new THREE.BoxGeometry(1, 1, 1))
  }
  const tapered = (rTop, rBottom, open = false) => keep(new THREE.CylinderGeometry(rTop, rBottom, 1, 14, 1, open))
  const dirV = new THREE.Vector3()

  function place(mesh, a, b) {
    dirV.subVectors(b, a)
    const len = Math.max(dirV.length(), 0.001)
    mesh.position.addVectors(a, b).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(UP, dirV.divideScalar(len))
    mesh.scale.y = len
  }

  function buildFighter(kind) {
    const c = LOOK[kind]
    const group = new THREE.Group()
    const body = keep(new THREE.MeshStandardMaterial({ color: c.body, roughness: 0.5, metalness: 0.5 }))
    const back = keep(new THREE.MeshStandardMaterial({ color: c.back, roughness: 0.55, metalness: 0.45 }))
    const trim = keep(new THREE.MeshStandardMaterial({ color: c.trim, emissive: c.trim, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.6 }))
    const extra = keep(new THREE.MeshStandardMaterial({ color: c.extra, roughness: 0.45, metalness: 0.3 }))
    const cloth = keep(new THREE.MeshStandardMaterial({ color: c.cloth, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }))
    const glow = keep(new THREE.MeshBasicMaterial({ color: c.blade }))
    const eyes = keep(new THREE.MeshBasicMaterial({ color: c.eyes }))
    const mesh = (g, m, shadow = true) => {
      const o = new THREE.Mesh(g, m)
      o.castShadow = shadow && opaque
      group.add(o)
      return o
    }
    const ball = (r, m) => {
      const o = mesh(geo.sphere, m)
      o.scale.setScalar(r)
      return o
    }
    const f = {
      kind,
      group,
      mats: [body, back],
      torso: mesh(tapered(16, 11), body),
      pelvis: ball(10, body),
      chest: ball(3.2, trim),
      padF: ball(8, kind === 'fire' ? trim : body),
      padB: ball(8, back),
      head: new THREE.Group(),
      legs: [],
      arms: [],
      light: new THREE.PointLight(c.light, 90, 420, 1)
    }
    f.padF.scale.set(8, 6, 8)
    f.padB.scale.set(8, 6, 8)
    for (const [front, m] of [[true, body], [false, back]]) {
      f.legs.push({ front, thigh: mesh(tapered(9, 7), m), shin: mesh(tapered(7, 5), m), knee: ball(7.2, m), foot: ball(1, m) })
      f.arms.push({ front, upper: mesh(tapered(6.6, 5.4), m), fore: mesh(tapered(5.4, 4.4), m), elbow: ball(5.8, m), hand: ball(5.2, front ? trim : m) })
    }
    // head with an elemental helm
    const skull = new THREE.Mesh(geo.sphere, body)
    skull.scale.setScalar(11)
    skull.castShadow = opaque
    f.head.add(skull)
    for (const z of [-3.6, 3.6]) {
      const e = new THREE.Mesh(geo.sphere, eyes)
      e.scale.set(1.6, 1.2, 1.6)
      e.position.set(8.4, 1.5, z)
      f.head.add(e)
    }
    if (kind === 'fire') {
      for (const z of [-6, 6]) {
        const horn = new THREE.Mesh(geo.cone, extra)
        horn.scale.set(3, 18, 3)
        horn.position.set(-1, 13, z)
        horn.rotation.set(z > 0 ? 0.45 : -0.45, 0, 0.35)
        f.head.add(horn)
      }
      const crest = new THREE.Mesh(geo.box, trim)
      crest.scale.set(14, 2.4, 21)
      crest.position.set(2, 4, 0)
      f.head.add(crest)
      f.cape = mesh(geo.box, cloth)
      f.weapon = { blade: mesh(geo.box, glow, false), guard: mesh(geo.box, trim) }
    } else {
      const hood = new THREE.Mesh(geo.cone, cloth)
      hood.scale.set(13.5, 30, 13.5)
      hood.position.set(-3, 9, 0)
      hood.rotation.z = 0.35
      f.head.add(hood)
      f.robe = mesh(tapered(10, 24, true), cloth)
      f.weapon = { shaft: mesh(tapered(1.7, 1.7), extra), blade: mesh(geo.cone, glow, false), ring: ball(3, trim) }
    }
    f.head.rotation.order = 'YZX'
    group.add(f.head)
    group.add(f.light)
    // soft contact shadow
    f.blob = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 32)), keep(new THREE.MeshBasicMaterial({ map: keep(radialTexture('rgba(0,0,0,1)', 'rgba(0,0,0,.6)')), transparent: true, depthWrite: false, opacity: stage ? 0.55 : 0.7 })))
    f.blob.rotation.x = -Math.PI / 2
    scene.add(f.blob)
    scene.add(group)
    return f
  }

  const F3 = { fire: buildFighter('fire'), ice: buildFighter('ice') }

  // ---------- effects ----------
  const sparks = glowPoints(1400, glowTex)
  scene.add(sparks.points)
  const shotPool = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(geo.sphere, keep(new THREE.MeshBasicMaterial({ color: 0xffffff })))
    const light = new THREE.PointLight(0xffffff, 0, 500, 1)
    m.visible = false
    scene.add(m, light)
    return { m, light }
  })
  const ringPool = Array.from({ length: 10 }, () => {
    const mat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    const m = new THREE.Mesh(keep(new THREE.RingGeometry(0.82, 1, 64)), mat)
    m.visible = false
    scene.add(m)
    return m
  })
  const beamMat = {
    fire: keep(new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })),
    ice: keep(new THREE.MeshBasicMaterial({ color: 0x6fc8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })),
    core: keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }))
  }
  const beamGeo = tapered(1, 1)
  const beams = [beamMat.fire, beamMat.ice, beamMat.core, beamMat.core].map((m) => {
    const o = new THREE.Mesh(beamGeo, m)
    o.visible = false
    scene.add(o)
    return o
  })
  const beamLight = new THREE.PointLight(0xffffff, 0, 700, 1)
  scene.add(beamLight)

  // ---------- per-frame sync ----------
  const va = new THREE.Vector3()
  const vb = new THREE.Vector3()
  const vc = new THREE.Vector3()
  let L = null
  const wx = (x) => (x - L.cx) / L.s
  const wy = (y) => (L.ground - y) / L.s
  const V = (out, p, z = 0) => out.set(wx(p[0]), wy(p[1]), z)
  let colorOf = null

  function syncFighter(f, src, time) {
    const Wd = src.W
    if (!Wd) return
    const dir = src.dir
    V(va, Wd.hip, 0)
    V(vb, Wd.sh, 0)
    place(f.torso, va, vb)
    f.torso.scale.x = f.torso.scale.z = 1
    f.pelvis.position.copy(va)
    f.chest.position.copy(va).lerp(vb, 0.68)
    f.chest.position.z += 12.5
    f.padF.position.set(vb.x, vb.y + 2, 10)
    f.padB.position.set(vb.x, vb.y + 2, -10)

    for (const leg of f.legs) {
      const s = leg.front ? Wd.fl : Wd.bl
      const z = leg.front ? 7 : -7
      V(va, s.r, z); V(vb, s.j, z); V(vc, s.e, z)
      place(leg.thigh, va, vb)
      place(leg.shin, vb, vc)
      leg.knee.position.copy(vb)
      leg.foot.position.set(vc.x + dir * 4, vc.y + 2, z)
      leg.foot.scale.set(8, 3.6, 5)
    }
    for (const arm of f.arms) {
      const s = arm.front ? Wd.fa : Wd.ba
      const z = arm.front ? 11 : -11
      V(va, s.r, z); V(vb, s.j, z); V(vc, s.e, z)
      place(arm.upper, va, vb)
      place(arm.fore, vb, vc)
      arm.elbow.position.copy(vb)
      arm.hand.position.copy(vc)
    }

    // head faces the opponent and follows the spine lean
    V(f.head.position, Wd.head, 0)
    f.head.rotation.set(0, dir > 0 ? 0 : Math.PI, -Wd.local.lean * 1.1)

    // weapon from the front hand along the weapon direction
    V(va, Wd.hand, 13)
    V(vb, Wd.tip, 13)
    const w = f.weapon
    if (f.kind === 'fire') {
      vc.copy(va).lerp(vb, 0.12)
      place(w.blade, vc, vb)
      w.blade.scale.x = 4.2
      w.blade.scale.z = 1.4
      w.guard.position.copy(vc)
      w.guard.quaternion.copy(w.blade.quaternion)
      w.guard.scale.set(13, 2.4, 3)
      // cape hangs from the shoulders, swaying behind the warrior
      V(va, Wd.sh, -9)
      V(vc, Wd.hip, -12)
      vc.x -= dir * (16 + Math.sin(time * 3) * 4)
      vc.y -= 26
      place(f.cape, va, vc)
      f.cape.scale.x = 2
      f.cape.scale.z = 22
    } else {
      dirV.subVectors(vb, va).normalize()
      vc.copy(va).addScaledVector(dirV, -18)
      const tipBase = vb.clone().addScaledVector(dirV, -16)
      place(w.shaft, vc, tipBase)
      place(w.blade, tipBase, vb)
      w.blade.scale.x = w.blade.scale.z = 4.4
      w.ring.position.copy(tipBase)
      // robe flows from the hip toward the knees
      V(va, Wd.hip, 0)
      V(vb, Wd.fl.j, 0)
      V(vc, Wd.bl.j, 0)
      vb.add(vc).multiplyScalar(0.5)
      dirV.subVectors(vb, va).normalize()
      vc.copy(va).addScaledVector(dirV, 52)
      place(f.robe, vc, va)
    }
    V(va, Wd.hand, 18)
    V(vb, Wd.tip, 18)
    f.light.position.copy(va).lerp(vb, 0.6)
    f.light.intensity = 70 + Math.sin(time * 23 + (f.kind === 'fire' ? 0 : 2)) * 14

    // red-white flash when struck
    for (const m of f.mats) m.emissive.setRGB(src.flash * 0.7, src.flash * 0.25, src.flash * 0.2)

    f.blob.position.set(wx(src.x), 0.8, 0)
    const lift = Math.max(0, (L.ground - Wd.hip[1]) / L.s - 80)
    const r = 46 - Math.min(20, lift * 0.25)
    f.blob.scale.set(r, r * 0.55, 1)
  }

  function sync(snap) {
    L = snap.L
    if (!L.placed) return false
    if (!colorOf) {
      const S = snap.S
      colorOf = new Map([
        [S.fire, [1, 0.47, 0.16]], [S.fireCore, [1, 0.9, 0.66]], [S.ice, [0.43, 0.8, 1]], [S.iceCore, [0.92, 0.98, 1]],
        [S.gold, [1, 0.82, 0.43]], [S.white, [1, 1, 1]], [S.shadow, [0, 0, 0]]
      ])
    }
    const time = snap.time
    syncFighter(F3[snap.A.kind], snap.A, time)
    syncFighter(F3[snap.B.kind], snap.B, time)

    sparks.begin()
    for (const p of snap.parts) {
      if (p.z3 === undefined) p.z3 = (Math.random() - 0.5) * 50
      const c = colorOf.get(p.sp) || [1, 0.7, 0.4]
      const a = Math.max(0, p.life / p.max)
      const size = (p.line ? p.r * 3 : p.r * 2) / L.s
      sparks.push(wx(p.x), wy(p.y), p.z3, size, c[0], c[1], c[2], a * (p.line ? 1.4 : 0.9))
    }

    shotPool.forEach((o, i) => {
      const p = snap.shots[i]
      o.m.visible = !!p
      if (!p) { o.light.intensity = 0; return }
      const fire = p.kind === 'fire'
      o.m.position.set(wx(p.x), wy(p.y), 12)
      o.m.scale.setScalar(9 + Math.sin(time * 40) * 1.5)
      o.m.material.color.set(fire ? 0xffd9a0 : 0xe6fbff)
      o.light.position.copy(o.m.position)
      o.light.color.set(fire ? 0xff7a30 : 0x6fc8ff)
      o.light.intensity = 220
      sparks.push(o.m.position.x, o.m.position.y, 12, 70, fire ? 1 : 0.43, fire ? 0.5 : 0.8, fire ? 0.15 : 1, 0.9)
    })

    ringPool.forEach((m, i) => {
      const r = snap.rings[i]
      m.visible = !!r
      if (!r) return
      m.position.set(wx(r.x), wy(r.y), 0)
      m.scale.setScalar(Math.max(0.01, r.r / L.s))
      m.rotation.set(-1.1, 0, 0)
      const [cr, cg, cb] = RING_RGB(r.rgb)
      m.material.color.setRGB(cr, cg, cb)
      m.material.opacity = Math.max(0, r.life / r.max)
    })

    const bp = snap.beamAt
    beams.forEach((b) => { b.visible = !!bp })
    if (bp) {
      vc.set(wx(bp[0]), wy(bp[1]), 13)
      const hands = [snap.A, snap.B].map((f) => V(new THREE.Vector3(), f.W.hand, 13))
      const pulse = 1 + Math.sin(time * 50) * 0.12
      const fireIdx = snap.A.kind === 'fire' ? 0 : 1
      ;[[0, fireIdx, 7], [1, 1 - fireIdx, 7], [2, fireIdx, 2.4], [3, 1 - fireIdx, 2.4]].forEach(([bi, hi, r]) => {
        place(beams[bi], hands[hi], vc)
        beams[bi].scale.x = beams[bi].scale.z = r * pulse
      })
      beamLight.position.copy(vc)
      beamLight.intensity = 500
      sparks.push(vc.x - 6, vc.y, 14, 120 * pulse, 1, 0.5, 0.2, 0.8)
      sparks.push(vc.x + 6, vc.y, 14, 120 * pulse, 0.4, 0.8, 1, 0.8)
      sparks.push(vc.x, vc.y, 15, 80 * pulse, 1, 1, 1, 1)
    } else {
      beamLight.intensity = 0
    }
    sparks.end()

    if (embers) {
      embers.begin()
      for (const e of embers.seeds) {
        e.y += e.v * 0.016
        if (e.y > 750) e.y = 0
        embers.push(e.x + Math.sin(time * 0.8 + e.ph) * 30, e.y, e.z, e.s, 1, 0.4, 0.12, 0.8 * (1 - e.y / 750))
      }
      embers.end()
      for (const t of torches) {
        const k = 0.8 + Math.sin(time * 9 + t.seed) * 0.12 + Math.random() * 0.12
        t.light.intensity = 260 * k
        t.flame.scale.set(70 * k, 100 * k, 1)
        t.core.scale.set(30 * k, 44 * k, 1)
      }
    }
    return true
  }

  // ---------- camera ----------
  // Keep the duel engine's framing (focus point, zoom, anchor) so layouts
  // match the 2D version, but view it from a slowly orbiting 3D camera.
  const target = new THREE.Vector3()
  let orbit = 0
  function aim(snap) {
    const cam = snap.cam
    const z = cam.z * (1 + cam.punch * (opts.camera === false ? 0.035 : 0.07))
    const px = z * L.s // CSS pixels per world unit at the focus
    const fov = THREE.MathUtils.degToRad(camera.fov)
    const dist = H / (2 * Math.tan(fov / 2) * px)
    target.set(wx(cam.fx), wy(cam.fy), 0)
    const zoomed = Math.max(0, cam.z / (cam.base || 1) - 1)
    mouse.x += (mouse.tx - mouse.x) * 0.05
    mouse.y += (mouse.ty - mouse.y) * 0.05
    const sway = opts.orbit ?? (stage ? 0.32 : 0.12)
    const goal = Math.sin(snap.time * 0.21) * sway + Math.min(0.5, zoomed * 0.9) * (cam.fx < L.cx ? 1 : -1) * (stage ? 1 : 0.3)
    orbit += (goal - orbit) * 0.04
    const pitch = (opts.pitch ?? (stage ? 0.16 : 0.07)) - mouse.y * 0.03
    const yaw = orbit - mouse.x * 0.1
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist
    )
    camera.lookAt(target)
    const shake = cam.shake * (opts.camera === false ? 5 : 12) * L.s
    const ax = (opts.center ? L.cx : cam.fx) + (Math.random() - 0.5) * shake
    const ay = (opts.center ? L.cy : cam.fy) + (Math.random() - 0.5) * shake
    camera.setViewOffset(W, H, W / 2 - ax, H / 2 - ay, W, H)
    renderer.toneMappingExposure = 1.15 * (1 + snap.flash * 0.6)
  }

  let lastT = 0
  function render() {
    const snap = duel.snapshot()
    if (!sync(snap)) return
    const now = performance.now()
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016
    lastT = now
    if (land) land.update(opts.still ? 0 : dt, now / 1000)
    aim(snap)
    if (!renderer.getContext().isContextLost()) renderer.render(scene, camera)
  }

  function resize(w, h) {
    W = w
    H = h
    L = duel.snapshot().L
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const scale = (renderer.getPixelRatio() * h) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    sparks.mat.uniforms.scale.value = scale
    if (embers) embers.mat.uniforms.scale.value = scale
    if (land && L) {
      land.setScale(scale)
      land.layout(W / (2 * L.s))
    }
  }

  function dispose() {
    sparks.dispose()
    embers?.dispose()
    land?.dispose()
    for (const d of disposables) d.dispose?.()
    renderer.dispose()
    renderer.forceContextLoss?.()
  }

  // Background-only helpers: pointer parallax, sparks at a screen point, lightning, mood.
  function pointer(x, y) {
    mouse.tx = x
    mouse.ty = y
  }
  function burst(clientX, clientY, count, gold) {
    land?.burstAt((clientX / W) * 2 - 1, -(clientY / H) * 2 + 1, camera, count, gold)
  }

  return { render, resize, dispose, renderer, pointer, burst, bolt: (gold) => land?.bolt(gold), setDeath: (v) => { mood.death = v } }
}
