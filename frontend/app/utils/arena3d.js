// The 3D world behind the game: blood-red sky, moon, mountains with a dark
// castle, a stone floor, framing pillars with torches, chains, fog, embers,
// ash, blood rain and lightning. Built into the duel view's scene so the
// background fighters stand inside it. Units match the duel (a fighter is
// about 180 tall, the ground is y = 0, the fighters stand on z = 0).
import * as THREE from 'three'

const rand = (a, b) => a + Math.random() * (b - a)

function moonTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(100, 100, 20, 128, 128, 128)
  grad.addColorStop(0, '#ffb08a')
  grad.addColorStop(0.55, '#c8341f')
  grad.addColorStop(1, '#5e0d0b')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 26; i++) {
    const x = rand(20, 236)
    const y = rand(20, 236)
    const r = rand(4, 26)
    const cg = g.createRadialGradient(x, y, 0, x, y, r)
    cg.addColorStop(0, 'rgba(70,8,8,.55)')
    cg.addColorStop(1, 'rgba(70,8,8,0)')
    g.fillStyle = cg
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function ridge(width, base, amp, step, seed) {
  const shape = new THREE.Shape()
  shape.moveTo(-width / 2, -200)
  for (let x = -width / 2; x <= width / 2; x += rand(step * 0.4, step)) {
    const y = base + Math.abs(Math.sin(x * 0.00035 + seed)) * amp * rand(0.35, 1)
    shape.lineTo(x, y)
  }
  shape.lineTo(width / 2, -200)
  return new THREE.ShapeGeometry(shape)
}

export function buildArenaWorld(scene, kit) {
  const { glowTex, glowPoints, stoneTexture, keep } = kit
  const root = new THREE.Group()
  scene.add(root)
  scene.fog = new THREE.FogExp2(0x2a0a0e, 0.00011)
  let death = 0
  let flash = 0
  let flashCol = new THREE.Color(0xd2c8ff)
  let halfW = 700
  const FOG = new THREE.Color(0x2a0a0e)
  const FOG_DEATH = new THREE.Color(0x4a0408)

  // ---------- sky ----------
  const skyMat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x040205) },
      mid: { value: new THREE.Color(0x1c070b) },
      low: { value: new THREE.Color(0x5a1012) },
      death: { value: 0 },
      flash: { value: new THREE.Color(0, 0, 0) }
    },
    vertexShader: `
      varying vec3 vP;
      void main() {
        vP = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform float death; uniform vec3 flash;
      varying vec3 vP;
      void main() {
        float h = vP.y;
        vec3 c = h > 0.03 ? mix(mid, top, smoothstep(0.03, 0.5, h)) : mix(low, mid, smoothstep(-0.03, 0.03, h));
        c = mix(c, c * vec3(1.9, 0.5, 0.5) + vec3(0.05, 0.0, 0.0), death);
        gl_FragColor = vec4(c + flash, 1.0);
        #include <colorspace_fragment>
      }`
  }))
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(40000, 32, 16)), skyMat)
  sky.renderOrder = -10
  root.add(sky)

  const stars = glowPoints(260, glowTex)
  stars.seeds = Array.from({ length: 260 }, () => {
    const a = rand(0, Math.PI * 2)
    const e = rand(0.12, 1.3)
    return { x: Math.cos(a) * Math.cos(e) * 36000, y: Math.sin(e) * 36000, z: -Math.abs(Math.sin(a)) * Math.cos(e) * 36000 - 4000, s: rand(80, 200), ph: rand(0, 6.3) }
  })
  stars.mat.fog = false
  root.add(stars.points)

  // blood moon with a wide glow
  const moon = new THREE.Mesh(keep(new THREE.SphereGeometry(2000, 48, 32)), keep(new THREE.MeshBasicMaterial({ map: keep(moonTexture()), fog: false })))
  moon.position.set(9000, 9500, -30000)
  root.add(moon)
  const moonGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: 0xb01a10, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.6 })))
  moonGlow.position.copy(moon.position)
  moonGlow.scale.set(17000, 17000, 1)
  root.add(moonGlow)

  // slow dark cloud bands
  const smokeTex = keep(kit.radialTexture('rgba(6,2,4,1)', 'rgba(6,2,4,.5)'))
  const clouds = Array.from({ length: 8 }, () => {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: smokeTex, depthWrite: false, fog: false, transparent: true, opacity: rand(0.55, 0.9) })))
    s.position.set(rand(-30000, 30000), rand(4000, 13000), -26000)
    s.scale.set(rand(12000, 26000), rand(1200, 3000), 1)
    s.userData.v = rand(150, 500)
    root.add(s)
    return s
  })

  // ---------- distant land ----------
  const far = new THREE.Mesh(keep(ridge(90000, 400, 3600, 1600, 0.3)), keep(new THREE.MeshBasicMaterial({ color: 0x1e0b10, fog: false })))
  far.position.z = -16000
  const near = new THREE.Mesh(keep(ridge(70000, 50, 1300, 900, 1.7)), keep(new THREE.MeshBasicMaterial({ color: 0x0f0508, fog: false })))
  near.position.z = -9000
  root.add(far, near)

  // a dark castle on the far ridge, with flickering windows
  const castleMat = keep(new THREE.MeshBasicMaterial({ color: 0x140609, fog: false }))
  const box = keep(new THREE.BoxGeometry(1, 1, 1))
  const cone = keep(new THREE.ConeGeometry(1, 1, 4))
  const windows = []
  for (let i = 0; i < 6; i++) {
    const x = rand(-5000, 5000)
    const wd = rand(260, 520)
    const ht = rand(2200, 4800)
    const tower = new THREE.Mesh(box, castleMat)
    tower.scale.set(wd, ht, wd)
    tower.position.set(x, ht / 2 + 300, -14000)
    const roof = new THREE.Mesh(cone, castleMat)
    roof.scale.set(wd * 0.85, wd * 2.4, wd * 0.85)
    roof.position.set(x, ht + 300 + wd * 1.2, -14000)
    roof.rotation.y = Math.PI / 4
    root.add(tower, roof)
    for (let k = 0; k < 3; k++) {
      const win = new THREE.Mesh(box, keep(new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, fog: false })))
      win.scale.set(60, 110, 10)
      win.position.set(x + rand(-wd * 0.25, wd * 0.25), 300 + ht * rand(0.3, 0.85), -14000 + wd / 2 + 6)
      root.add(win)
      windows.push({ m: win, ph: rand(0, 6.3) })
    }
  }

  // ---------- the arena floor ----------
  const floorTex = keep(stoneTexture())
  floorTex.repeat.set(160, 160)
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(80000, 80000)), keep(new THREE.MeshStandardMaterial({ map: floorTex, color: 0x6a4a4a, roughness: 0.9, metalness: 0.08 })))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  root.add(floor)
  const stain = new THREE.Mesh(keep(new THREE.CircleGeometry(1, 48)), keep(new THREE.MeshBasicMaterial({ map: keep(kit.radialTexture('rgba(80,0,6,.9)', 'rgba(80,0,6,.4)')), transparent: true, depthWrite: false })))
  stain.rotation.x = -Math.PI / 2
  stain.position.set(0, 0.5, 120)
  stain.scale.set(600, 300, 1)
  root.add(stain)

  // ---------- framing pillars, torches and chains ----------
  const stone = keep(new THREE.MeshStandardMaterial({ color: 0x4a3030, roughness: 0.92, metalness: 0.05, map: (() => { const t = stoneTexture(); t.repeat.set(1, 12); return keep(t) })() }))
  const pillarGeo = keep(new THREE.CylinderGeometry(70, 82, 5000, 16))
  const ringGeo = keep(new THREE.BoxGeometry(200, 50, 200))
  const pillars = [-1, 1].map((side) => {
    const g = new THREE.Group()
    const p = new THREE.Mesh(pillarGeo, stone)
    p.position.y = 2500
    p.castShadow = true
    p.receiveShadow = true
    const base = new THREE.Mesh(ringGeo, stone)
    base.position.y = 25
    const band = new THREE.Mesh(ringGeo, stone)
    band.scale.set(0.85, 0.6, 0.85)
    band.position.y = 900
    g.add(p, base, band)
    // torch bracket on the inner face
    const bowl = new THREE.Mesh(keep(new THREE.CylinderGeometry(26, 12, 30, 12)), keep(new THREE.MeshStandardMaterial({ color: 0x2a1a12, metalness: 0.6, roughness: 0.4 })))
    bowl.position.set(-side * 100, 420, 0)
    const arm = new THREE.Mesh(box, bowl.material)
    arm.scale.set(60, 8, 8)
    arm.position.set(-side * 70, 405, 0)
    g.add(bowl, arm)
    const light = new THREE.PointLight(0xff7a30, 700, 3200, 1)
    light.position.set(-side * 110, 470, 40)
    g.add(light)
    root.add(g)
    return { g, side, light, flameAt: new THREE.Vector3() }
  })
  const linkGeo = keep(new THREE.TorusGeometry(9, 2.4, 6, 14))
  const linkMat = keep(new THREE.MeshStandardMaterial({ color: 0x2a2224, metalness: 0.8, roughness: 0.45 }))
  const chains = [-1, 1].map((side, i) => {
    const g = new THREE.Group()
    for (let k = 0; k < 34; k++) {
      const l = new THREE.Mesh(linkGeo, linkMat)
      l.position.y = -k * 15
      l.rotation.y = k % 2 ? Math.PI / 2 : 0
      l.scale.y = 1.3
      g.add(l)
    }
    root.add(g)
    return { g, side, ph: i * 1.7 }
  })

  // ---------- particles ----------
  const fire = glowPoints(260, glowTex)
  fire.list = []
  const embers = glowPoints(200, glowTex)
  embers.seeds = Array.from({ length: 200 }, () => ({ x: rand(-1, 1), y: rand(0, 1100), z: rand(-1600, 400), v: rand(25, 70), s: rand(4, 9), ph: rand(0, 6.3) }))
  const ash = glowPoints(150, glowTex)
  ash.seeds = Array.from({ length: 150 }, () => ({ x: rand(-1, 1), y: rand(0, 1100), z: rand(-1200, 400), v: rand(15, 40), s: rand(3, 6), ph: rand(0, 6.3) }))
  const sparks = glowPoints(500, glowTex)
  sparks.list = []
  root.add(fire.points, embers.points, ash.points, sparks.points)

  const fogTex = keep(kit.radialTexture('rgba(90,60,68,1)', 'rgba(90,60,68,.45)'))
  const fogs = Array.from({ length: 9 }, (_, i) => {
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: fogTex, depthWrite: false, transparent: true, opacity: rand(0.12, 0.28) })))
    s.position.set(rand(-2500, 2500), rand(20, 160), i < 3 ? rand(150, 450) : rand(-2200, -400))
    s.scale.set(rand(1800, 3600), rand(260, 520), 1)
    s.userData.v = rand(-40, 40) || 20
    root.add(s)
    return s
  })

  const rainGeo = new THREE.BufferGeometry()
  const RAIN = 500
  const rainPos = new Float32Array(RAIN * 6)
  const rainSeeds = Array.from({ length: RAIN }, () => ({ x: rand(-1, 1), y: rand(0, 1400), z: rand(-1500, 300), v: rand(900, 1500), len: rand(20, 45) }))
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage))
  const rainMat = keep(new THREE.LineBasicMaterial({ color: 0xa00810, transparent: true, opacity: 0 }))
  const rain = new THREE.LineSegments(keep(rainGeo), rainMat)
  rain.frustumCulled = false
  root.add(rain)

  // ---------- lightning ----------
  const boltGeo = keep(new THREE.CylinderGeometry(1, 1, 1, 6))
  const boltMats = [
    keep(new THREE.MeshBasicMaterial({ color: 0xd2c8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.25 })),
    keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
  ]
  const boltSegs = Array.from({ length: 120 }, (_, i) => {
    const m = new THREE.Mesh(boltGeo, boltMats[i % 2])
    m.visible = false
    root.add(m)
    return m
  })
  const flashLight = new THREE.DirectionalLight(0xd2c8ff, 0)
  flashLight.position.set(0, 3000, -2000)
  root.add(flashLight)
  let bolt = null
  const dv = new THREE.Vector3()
  const UP = new THREE.Vector3(0, 1, 0)
  function seg(m, a, b, r) {
    dv.subVectors(b, a)
    const len = dv.length()
    m.position.addVectors(a, b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(UP, dv.divideScalar(len))
    m.scale.set(r, len, r)
    m.visible = true
  }

  function makeBolt(gold = false) {
    const lines = []
    let x = rand(-9000, 9000)
    let y = 14000
    const z = -15000
    const main = [new THREE.Vector3(x, y, z)]
    while (y > 900) {
      x += rand(-900, 900)
      y -= rand(500, 1100)
      main.push(new THREE.Vector3(x, Math.max(y, 600), z))
    }
    lines.push(main)
    for (let b = 0; b < 3; b++) {
      const start = main[Math.floor(rand(2, main.length - 2))]
      const br = [start.clone()]
      let bx = start.x
      let by = start.y
      for (let k = 0; k < 5; k++) {
        bx += rand(-900, 900)
        by -= rand(350, 700)
        br.push(new THREE.Vector3(bx, by, z))
      }
      lines.push(br)
    }
    bolt = { lines, life: 1 }
    flashCol = new THREE.Color(gold ? 0xffd278 : 0xd2c8ff)
    boltMats[0].color.copy(flashCol)
    flash = 1
  }

  function drawBolt() {
    boltSegs.forEach((m) => { m.visible = false })
    if (!bolt) return
    let n = 0
    const a = bolt.life * (0.6 + Math.random() * 0.4)
    boltMats[0].opacity = 0.3 * a
    boltMats[1].opacity = a
    for (const line of bolt.lines) {
      for (let i = 1; i < line.length && n < boltSegs.length - 1; i++) {
        seg(boltSegs[n++], line[i - 1], line[i], 200)
        seg(boltSegs[n++], line[i - 1], line[i], 45)
      }
    }
  }

  // ---------- public ----------
  const raycaster = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  const hitPoint = new THREE.Vector3()

  function burstAt(ndcX, ndcY, camera, count = 30, gold = false) {
    raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera)
    if (!raycaster.ray.intersectPlane(plane, hitPoint)) return
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2)
      const e = rand(-0.6, 0.9)
      const v = rand(150, 520)
      sparks.list.push({ x: hitPoint.x, y: hitPoint.y, z: hitPoint.z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 120, vz: Math.sin(a) * Math.cos(e) * v, life: 1, s: rand(6, 14), gold })
    }
  }

  function layout(hw) {
    halfW = hw
    pillars.forEach((p) => {
      p.g.position.set(p.side * hw * 0.86, 0, 320)
      p.flameAt.set(p.side * hw * 0.86 - p.side * 100, 450, 320)
    })
    chains.forEach((c) => c.g.position.set(c.side * hw * 0.5, 1150, 120))
  }

  function update(dt, time) {
    death += ((kit.mood.death || 0) - death) * Math.min(1, dt * 1.5)
    flash = Math.max(0, flash - dt * 2.4)
    if (bolt) {
      bolt.life -= dt * 2.2
      if (bolt.life <= 0) bolt = null
    }
    drawBolt()
    skyMat.uniforms.death.value = death
    skyMat.uniforms.flash.value.copy(flashCol).multiplyScalar(flash * 0.25)
    flashLight.color.copy(flashCol)
    flashLight.intensity = flash * 3
    moonGlow.material.opacity = 0.55 + death * 0.35
    scene.fog.color.copy(FOG).lerp(FOG_DEATH, death)

    stars.begin()
    for (const s of stars.seeds) stars.push(s.x, s.y, s.z, s.s, 1, 0.92, 0.85, 0.35 + 0.3 * Math.sin(time * 1.3 + s.ph))
    stars.end()
    for (const c of clouds) {
      c.position.x += c.userData.v * dt
      if (c.position.x > 40000) c.position.x = -40000
    }
    for (const win of windows) {
      const f = 0.5 + 0.5 * Math.sin(time * 3 + win.ph) * Math.sin(time * 7.3 + win.ph)
      win.m.material.opacity = 0.35 + f * 0.6
    }
    chains.forEach((c) => {
      c.g.rotation.z = Math.sin(time * 0.55 + c.ph) * 0.05
    })
    for (const f of fogs) {
      f.position.x += f.userData.v * dt
      if (f.position.x > 3600) f.position.x = -3600
      if (f.position.x < -3600) f.position.x = 3600
    }

    // torch fire
    for (const p of pillars) {
      if (dt > 0) {
        for (let i = 0; i < 3; i++) fire.list.push({ x: p.flameAt.x + rand(-10, 10), y: p.flameAt.y, z: p.flameAt.z + rand(-10, 10), vx: rand(-20, 20), vy: rand(70, 140), life: 1, decay: rand(1.5, 2.4), s: rand(18, 34) })
      }
      p.light.intensity = 700 * (0.78 + Math.random() * 0.22 + Math.sin(time * 9) * 0.05)
    }
    if (fire.list.length > 250) fire.list.splice(0, fire.list.length - 250)
    fire.begin()
    fire.list = fire.list.filter((q) => q.life > 0)
    for (const q of fire.list) {
      q.x += (q.vx + Math.sin(time * 12 + q.y * 0.1) * 16) * dt
      q.y += q.vy * dt
      q.life -= q.decay * dt
      const c = q.life > 0.7 ? [1, 0.9, 0.6] : q.life > 0.4 ? [1, 0.5, 0.16] : [0.9, 0.24, 0.08]
      fire.push(q.x, q.y, q.z, q.s * (0.4 + q.life), c[0], c[1], c[2], q.life * 0.9)
    }
    fire.end()

    embers.begin()
    for (const e of embers.seeds) {
      e.y += e.v * dt * (1 + death)
      if (e.y > 1100) e.y = 0
      embers.push(e.x * halfW * 1.4 + Math.sin(time * 1.3 + e.ph) * 30, e.y, e.z, e.s, 1, 0.32, 0.1, (0.55 * (0.5 + 0.5 * Math.sin(time * 4 + e.ph * 3)) + 0.2) * (1 - e.y / 1200))
    }
    embers.end()
    ash.begin()
    for (const a of ash.seeds) {
      a.y -= a.v * dt
      if (a.y < 0) a.y = 1100
      ash.push(a.x * halfW * 1.4 + Math.sin(time + a.ph) * 20, a.y, a.z, a.s, 0.35, 0.33, 0.33, 0.5)
    }
    ash.end()

    sparks.begin()
    sparks.list = sparks.list.filter((s) => s.life > 0)
    for (const s of sparks.list) {
      s.vy -= 420 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.z += s.vz * dt
      s.life -= dt * 1.1
      sparks.push(s.x, s.y, s.z, s.s, 1, s.gold ? 0.82 : 0.5, s.gold ? 0.43 : 0.16, s.life)
    }
    sparks.end()

    rainMat.opacity = 0.6 * death
    rain.visible = death > 0.03
    if (rain.visible) {
      for (let i = 0; i < RAIN; i++) {
        const r = rainSeeds[i]
        r.y -= r.v * dt
        if (r.y < 0) r.y = 1400
        const x = r.x * halfW * 1.4
        rainPos.set([x, r.y, r.z, x - 4, r.y + r.len, r.z], i * 6)
      }
      rainGeo.attributes.position.needsUpdate = true
    }
  }

  function dispose() {
    for (const p of [stars, fire, embers, ash, sparks]) p.dispose()
  }

  return {
    layout,
    update,
    bolt: makeBolt,
    burstAt,
    dispose,
    setScale(scale) {
      for (const p of [stars, fire, embers, ash, sparks]) p.mat.uniforms.scale.value = scale
    }
  }
}
