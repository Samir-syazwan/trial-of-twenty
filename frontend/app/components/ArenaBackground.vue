<script setup>
const { effects, play } = useSettings()
const canvas = ref(null)
const glCanvas = ref(null)
const frontCanvas = ref(null)
const IGNORE = 'button, a, input, label, textarea, select, nav, .card, .toast, .overlay, .hud'

let ctx = null
let backCtx = null
let frontCtx = null
let view = null
let w = 0
let h = 0
let raf = 0
let last = 0
let time = 0
let reduced = false
let horizon = 0
let pw = 0
let sprites = {}
let stars = []
let ridges = []
let spires = []
let moonSpots = []
let stripes = []
let fogs = []
let cracks = []
let embers = []
let ash = []
let rain = []
let fire = []
let sparks = []
let bolt = null
let flash = 0
let flashColor = '210,200,255'
let nextBolt = 7
let danger = 0
let dangerTarget = 0
let death = 0
let deathTarget = 0
let hit = 0
let duel = null
const { champion } = useSettings()
const fightBack = (kind) => duel?.react(kind, champion.value === 'fire')
const mouse = { x: 0, y: 0, tx: 0, ty: 0, px: -9999, py: -9999 }

const rand = (a, b) => a + Math.random() * (b - a)

function makeSprite(rgb) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, `rgba(${rgb},1)`)
  grad.addColorStop(0.35, `rgba(${rgb},0.45)`)
  grad.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return c
}

function dot(sprite, x, y, rx, a, ry = rx) {
  if (a <= 0.01) return
  ctx.globalAlpha = Math.min(1, a)
  ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2)
}

function torches() {
  const left = Math.max(34, w * 0.07)
  const shift = mouse.x * -14
  return [
    { x: left + pw / 2 + 20 + shift, y: h * 0.44 },
    { x: w - left - pw / 2 - 20 + shift, y: h * 0.44 }
  ]
}

function build() {
  horizon = h * 0.7
  pw = Math.max(44, w * 0.06)
  stars = Array.from({ length: Math.round(w / 9) }, () => ({ x: rand(0, w), y: rand(0, horizon * 0.6), r: rand(0.4, 1.3), ph: rand(0, 6.3) }))
  ridges = [
    { base: horizon - h * 0.03, amp: h * 0.17, depth: 0.12, color: '#170a0d' },
    { base: horizon + 2, amp: h * 0.08, depth: 0.28, color: '#0e0507' }
  ].map((r) => {
    const pts = []
    for (let x = -100; x <= w + 100; x += rand(16, 46)) pts.push([x, r.base - Math.abs(Math.sin(x * 0.0035 + rand(0, 0.5))) * r.amp * rand(0.35, 1)])
    return { ...r, pts }
  })
  spires = Array.from({ length: 5 }, () => ({
    x: rand(w * 0.22, w * 0.78),
    width: rand(12, 26),
    height: rand(h * 0.12, h * 0.26),
    windows: Array.from({ length: 3 }, () => ({ dy: rand(0.2, 0.8), ph: rand(0, 6.3) }))
  }))
  moonSpots = Array.from({ length: 7 }, () => [rand(-0.55, 0.55), rand(-0.55, 0.55), rand(0.08, 0.22)])
  stripes = Array.from({ length: 7 }, () => ({ x: rand(-w * 0.5, w), y: rand(h * 0.06, h * 0.42), len: rand(w * 0.25, w * 0.6), thick: rand(10, 30), speed: rand(4, 14), a: rand(0.55, 0.9) }))
  fogs = Array.from({ length: 8 }, (_, i) => ({ x: rand(0, w), y: rand(horizon - h * 0.04, h * 0.98), rx: rand(w * 0.25, w * 0.55), ry: rand(30, 90), speed: rand(-14, 14) || 6, a: rand(0.18, 0.4), front: i >= 5 }))
  cracks = [0, 1].map(() => Array.from({ length: 3 }, () => {
    let x = rand(0.2, 0.8)
    let y = rand(0.2, 0.7)
    const pts = [[x, y]]
    for (let i = 0; i < 5; i++) {
      x += rand(-0.12, 0.12)
      y += rand(0.02, 0.06)
      pts.push([x, y])
    }
    return pts
  }))
  embers = Array.from({ length: Math.round(w / 18) }, () => ({ x: rand(0, w), y: rand(0, h), vy: -rand(14, 45), vx: 0, r: rand(0.8, 2.2), ph: rand(0, 6.3) }))
  ash = Array.from({ length: Math.round(w / 22) }, () => ({ x: rand(0, w), y: rand(0, h), vy: rand(8, 22), vx: rand(-6, 6), r: rand(0.6, 1.7) }))
  rain = Array.from({ length: Math.round(w / 9) }, () => ({ x: rand(0, w), y: rand(-h, h), len: rand(10, 26), vy: rand(500, 900) }))
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  w = window.innerWidth
  h = window.innerHeight
  for (const [c, g] of [[canvas.value, backCtx], [frontCanvas.value, frontCtx]]) {
    c.width = w * dpr
    c.height = h * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  ctx = backCtx
  build()
  layoutDuel()
  if (reduced) draw(0)
}

function layoutDuel() {
  if (!duel) return
  const height = Math.max(80, Math.min(170, h * 0.2, w * 0.16))
  duel.layout({ ground: horizon + (h - horizon) * 0.46, height, minX: w * 0.08, maxX: w * 0.92 })
  view?.resize(w, h)
}

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, horizon)
  g.addColorStop(0, '#040205')
  g.addColorStop(0.55, death > 0.05 ? '#2a0507' : '#14060a')
  g.addColorStop(1, '#3d0b0d')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, horizon + 2)
  ctx.fillStyle = '#e8d8c8'
  for (const s of stars) {
    ctx.globalAlpha = 0.25 + 0.25 * Math.sin(time * 1.3 + s.ph)
    ctx.beginPath()
    ctx.arc(s.x + mouse.x * -4, s.y, s.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawMoon() {
  const r = Math.min(w, h) * 0.11
  const x = w * 0.74 + mouse.x * -6
  const y = h * 0.22 + mouse.y * -4
  dot(sprites.blood, x, y, r * 4.2, 0.55 + death * 0.3)
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r)
  g.addColorStop(0, '#ff9a6a')
  g.addColorStop(0.55, '#c0301e')
  g.addColorStop(1, '#5e0d0b')
  ctx.globalAlpha = 1
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(70,8,8,0.35)'
  for (const [dx, dy, s] of moonSpots) {
    ctx.beginPath()
    ctx.arc(x + dx * r, y + dy * r, s * r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawStripes(dt) {
  for (const s of stripes) {
    s.x += s.speed * dt
    if (s.x - s.len > w) s.x = -s.len * 1.2
    dot(sprites.smoke, s.x + mouse.x * -8, s.y, s.len / 2, s.a, s.thick)
  }
}

function makeBolt(gold = false) {
  if (view) {
    view.bolt(gold)
    flashColor = gold ? '255,210,120' : '210,200,255'
    flash = effects.value ? 0.7 : 0.25
    if (!gold) setTimeout(() => play('thunder'), 250)
    return
  }
  const pts = []
  let x = rand(w * 0.15, w * 0.85)
  let y = -10
  pts.push([x, y])
  const end = horizon * rand(0.65, 0.95)
  while (y < end) {
    x += rand(-38, 38)
    y += rand(18, 42)
    pts.push([x, y])
  }
  const branches = Array.from({ length: 3 }, () => {
    const start = pts[Math.floor(rand(2, pts.length - 2))]
    const b = [start]
    let bx = start[0]
    let by = start[1]
    for (let i = 0; i < 5; i++) {
      bx += rand(-40, 40)
      by += rand(14, 30)
      b.push([bx, by])
    }
    return b
  })
  bolt = { pts, branches, life: 1 }
  flashColor = gold ? '255,210,120' : '210,200,255'
  flash = effects.value ? 1 : 0.3
  if (!gold) setTimeout(() => play('thunder'), 250)
}

function drawBolt(dt) {
  nextBolt -= dt
  if (nextBolt <= 0) {
    makeBolt()
    nextBolt = rand(10, 22)
  }
  if (!bolt) return
  bolt.life -= dt * 2.2
  if (bolt.life <= 0) { bolt = null; return }
  const a = bolt.life * (0.6 + Math.random() * 0.4)
  ctx.globalCompositeOperation = 'lighter'
  for (const [width, alpha] of [[9, 0.12], [2.2, 0.9]]) {
    ctx.strokeStyle = `rgba(${flashColor},${alpha * a})`
    ctx.lineWidth = width
    for (const line of [bolt.pts, ...bolt.branches]) {
      ctx.beginPath()
      line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
}

function drawRidges() {
  ridges.forEach((r, i) => {
    const shift = mouse.x * -r.depth * 40
    ctx.fillStyle = r.color
    ctx.beginPath()
    ctx.moveTo(r.pts[0][0] + shift, horizon + 4)
    for (const [x, y] of r.pts) ctx.lineTo(x + shift, y)
    ctx.lineTo(r.pts.at(-1)[0] + shift, horizon + 4)
    ctx.fill()
    if (i === 0) {
      for (const s of spires) {
        const x = s.x + shift
        const base = horizon - h * 0.02
        ctx.fillStyle = '#120609'
        ctx.fillRect(x - s.width / 2, base - s.height, s.width, s.height)
        ctx.beginPath()
        ctx.moveTo(x - s.width / 2 - 3, base - s.height)
        ctx.lineTo(x, base - s.height - s.width * 2.2)
        ctx.lineTo(x + s.width / 2 + 3, base - s.height)
        ctx.fill()
        for (const win of s.windows) {
          const flick = 0.5 + 0.5 * Math.sin(time * 3 + win.ph) * Math.sin(time * 7.3 + win.ph)
          ctx.fillStyle = `rgba(255,${90 + flick * 60},40,${0.35 + flick * 0.5})`
          ctx.fillRect(x - 1.5, base - s.height * win.dy, 3, 5)
        }
      }
    }
  })
  const glow = ctx.createLinearGradient(0, horizon - h * 0.12, 0, horizon)
  glow.addColorStop(0, 'rgba(150,25,20,0)')
  glow.addColorStop(1, 'rgba(150,25,20,0.28)')
  ctx.fillStyle = glow
  ctx.fillRect(0, horizon - h * 0.12, w, h * 0.12)
}

function drawFloor() {
  const g = ctx.createLinearGradient(0, horizon, 0, h)
  g.addColorStop(0, '#1d0c0d')
  g.addColorStop(1, '#050304')
  ctx.fillStyle = g
  ctx.fillRect(0, horizon, w, h - horizon)
  const vp = w / 2 + mouse.x * -22
  ctx.strokeStyle = 'rgba(255,120,80,0.07)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = -14; i <= 14; i++) {
    ctx.moveTo(vp, horizon)
    ctx.lineTo(vp + i * w * 0.14, h)
  }
  for (let j = 1; j <= 11; j++) {
    const y = horizon + (h - horizon) * (j / 11) ** 1.9
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
  }
  ctx.stroke()
  dot(sprites.stain, vp, horizon + (h - horizon) * 0.62, w * 0.2, 0.5, (h - horizon) * 0.16)
}

function drawFog(dt, front) {
  for (const f of fogs) {
    if (f.front !== front) continue
    f.x += f.speed * dt
    if (f.x - f.rx > w) f.x = -f.rx
    if (f.x + f.rx < 0) f.x = w + f.rx
    dot(sprites.fog, f.x + mouse.x * (front ? -30 : -12), f.y, f.rx, f.a * (front ? 0.7 : 1), f.ry)
  }
}

function drawChains() {
  ctx.strokeStyle = '#1c1416'
  ctx.lineWidth = 3
  for (const [fx, ph] of [[0.24, 0], [0.76, 1.7]]) {
    const len = h * 0.3
    const angle = Math.sin(time * 0.55 + ph) * 0.05
    const x0 = w * fx + mouse.x * -10
    const links = Math.floor(len / 13)
    for (let i = 0; i < links; i++) {
      const x = x0 + Math.sin(angle) * i * 13
      const y = i * 13
      ctx.beginPath()
      if (i % 2) ctx.ellipse(x, y, 2, 7, angle, 0, Math.PI * 2)
      else ctx.ellipse(x, y, 5, 7, angle, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}

function drawPillars() {
  const left = Math.max(34, w * 0.07)
  const shift = mouse.x * -14
  ;[left, w - left].forEach((cx, side) => {
    const x = cx - pw / 2 + shift
    const g = ctx.createLinearGradient(x, 0, x + pw, 0)
    if (side === 0) {
      g.addColorStop(0, '#050304'); g.addColorStop(0.55, '#221819'); g.addColorStop(0.88, '#4a2a1d'); g.addColorStop(1, '#130b0a')
    } else {
      g.addColorStop(0, '#130b0a'); g.addColorStop(0.12, '#4a2a1d'); g.addColorStop(0.45, '#221819'); g.addColorStop(1, '#050304')
    }
    ctx.fillStyle = g
    ctx.fillRect(x, 0, pw, h)
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    for (let i = 1; i < 4; i++) ctx.fillRect(x + (pw / 4) * i - 1, 0, 2, h)
    ctx.fillStyle = '#1b1213'
    ctx.fillRect(x - 10, h * 0.1, pw + 20, 20)
    ctx.fillRect(x - 6, h * 0.1 + 20, pw + 12, 8)
    ctx.fillRect(x - 12, h * 0.88, pw + 24, 26)
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'
    ctx.lineWidth = 1.2
    for (const crack of cracks[side]) {
      ctx.beginPath()
      crack.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * pw, py * h) : ctx.moveTo(x + px * pw, py * h)))
      ctx.stroke()
    }
  })
}

function drawTorches(dt) {
  const list = torches()
  for (const t of list) {
    ctx.globalAlpha = 1
    ctx.fillStyle = '#140d0b'
    ctx.beginPath()
    ctx.moveTo(t.x - 14, t.y)
    ctx.lineTo(t.x + 14, t.y)
    ctx.lineTo(t.x + 7, t.y + 16)
    ctx.lineTo(t.x - 7, t.y + 16)
    ctx.fill()
    ctx.fillRect(t.x - 2, t.y + 16, 4, 26)
    ctx.fillStyle = '#3a2418'
    ctx.fillRect(t.x - 15, t.y - 2, 30, 3)
    if (!reduced) {
      for (let i = 0; i < 3; i++) {
        fire.push({ x: t.x + rand(-7, 7), y: t.y - 2, vx: rand(-14, 14), vy: rand(-95, -50), life: 1, decay: rand(1.5, 2.4), r: rand(7, 13) })
      }
    }
  }
  ctx.globalCompositeOperation = 'lighter'
  for (const t of list) {
    const flick = 0.75 + Math.random() * 0.25 + Math.sin(time * 9) * 0.05
    dot(sprites.warm, t.x, t.y - 10, 260 * flick, 0.32)
    dot(sprites.warm, t.x, horizon + (h - horizon) * 0.55, 170, 0.22 * flick, 46)
  }
  fire = fire.filter((p) => p.life > 0)
  for (const p of fire) {
    p.x += (p.vx + Math.sin(time * 12 + p.y * 0.1) * 12) * dt
    p.y += p.vy * dt
    p.life -= p.decay * dt
    const sprite = p.life > 0.7 ? sprites.flameCore : p.life > 0.4 ? sprites.flame : sprites.ember
    dot(sprite, p.x, p.y, p.r * (0.4 + p.life), p.life * 0.9)
  }
  ctx.globalCompositeOperation = 'source-over'
}

function drawEmbers(dt) {
  ctx.globalCompositeOperation = 'lighter'
  for (const e of embers) {
    const dx = e.x - mouse.px
    const dy = e.y - mouse.py
    const d = Math.hypot(dx, dy)
    if (d < 110 && d > 1) {
      e.vx += (dx / d) * 160 * dt
    }
    e.vx *= 0.96
    e.x += (Math.sin(time * 1.3 + e.ph) * 14 + e.vx) * dt
    e.y += e.vy * dt * (1 + death)
    if (e.y < -10) { e.y = h + 10; e.x = rand(0, w) }
    if (e.x < -10) e.x = w + 10
    if (e.x > w + 10) e.x = -10
    const flick = 0.5 + 0.5 * Math.sin(time * 4 + e.ph * 3)
    dot(sprites.ember, e.x, e.y, e.r * 5, 0.55 * flick + 0.2)
  }
  ctx.globalCompositeOperation = 'source-over'
}

function drawAsh(dt) {
  ctx.fillStyle = '#9a9090'
  for (const a of ash) {
    a.y += a.vy * dt
    a.x += (a.vx + Math.sin(time + a.r * 9) * 6) * dt
    if (a.y > h + 5) { a.y = -5; a.x = rand(0, w) }
    ctx.globalAlpha = 0.28
    ctx.fillRect(a.x, a.y, a.r * 1.6, a.r)
  }
  ctx.globalAlpha = 1
}

function drawRain(dt) {
  if (death < 0.05) return
  ctx.strokeStyle = `rgba(150,8,14,${0.55 * death})`
  ctx.lineWidth = 1.4
  ctx.beginPath()
  for (const r of rain) {
    r.y += r.vy * dt
    if (r.y > h) { r.y = rand(-80, -10); r.x = rand(0, w) }
    ctx.moveTo(r.x, r.y)
    ctx.lineTo(r.x - 2, r.y + r.len)
  }
  ctx.stroke()
}

function burst(x, y, count = 30, gold = false) {
  if (view) return view.burst(x, y, count, gold)
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2)
    const speed = rand(90, 320)
    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 80, life: 1, r: rand(1.5, 3.5), gold })
  }
}

function drawSparks(dt) {
  ctx.globalCompositeOperation = 'lighter'
  sparks = sparks.filter((s) => s.life > 0)
  for (const s of sparks) {
    s.vy += 300 * dt
    s.vx *= 0.98
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.life -= dt * 1.1
    dot(s.gold ? sprites.gold : sprites.flame, s.x, s.y, s.r * 4, s.life)
  }
  ctx.globalCompositeOperation = 'source-over'
}

function drawOverlays(dt) {
  danger += (dangerTarget - danger) * Math.min(1, dt * 3)
  death += (deathTarget - death) * Math.min(1, dt * 1.5)
  hit = Math.max(0, hit - dt * 3)
  flash = Math.max(0, flash - dt * 2.6)
  ctx.globalAlpha = 1
  if (death > 0.01) {
    ctx.fillStyle = `rgba(110,0,8,${0.32 * death})`
    ctx.fillRect(0, 0, w, h)
  }
  if (hit > 0.01 && effects.value) {
    ctx.fillStyle = `rgba(200,10,20,${0.28 * hit})`
    ctx.fillRect(0, 0, w, h)
  }
  const r0 = Math.min(w, h) * 0.32
  const r1 = Math.max(w, h) * 0.78
  const v = ctx.createRadialGradient(w / 2, h * 0.45, r0, w / 2, h * 0.45, r1)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(0,0,0,0.88)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
  if (danger > 0.01) {
    const pulse = 0.35 + 0.3 * Math.max(0, Math.sin(time * (4 + danger * 4)))
    const d = ctx.createRadialGradient(w / 2, h / 2, r0, w / 2, h / 2, r1)
    d.addColorStop(0, 'rgba(160,0,10,0)')
    d.addColorStop(1, `rgba(160,0,10,${danger * pulse})`)
    ctx.fillStyle = d
    ctx.fillRect(0, 0, w, h)
  }
  if (flash > 0.01) {
    ctx.fillStyle = `rgba(${flashColor},${flash * 0.35})`
    ctx.fillRect(0, 0, w, h)
  }
}

function draw(dt) {
  if (view) return draw3D(dt)
  mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.5)
  mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.5)
  ctx = backCtx
  ctx.globalAlpha = 1
  drawSky()
  drawMoon()
  drawStripes(dt)
  if (!reduced) drawBolt(dt)
  drawRidges()
  drawFloor()
  drawFog(dt, false)
  if (duel) {
    duel.update(reduced ? 0 : dt)
    duel.draw(ctx, w, h)
  }
  // everything below is drawn on the front layer, over the 3D fighters
  ctx = frontCtx
  ctx.clearRect(0, 0, w, h)
  drawChains()
  drawPillars()
  drawTorches(dt)
  drawEmbers(dt)
  drawFog(dt, true)
  drawAsh(dt)
  drawRain(dt)
  drawSparks(dt)
  drawOverlays(dt)
  ctx.globalAlpha = 1
}

// The 3D world: lightning on a timer, then screen tints drawn on the front layer.
function draw3D(dt) {
  if (!reduced) {
    nextBolt -= dt
    if (nextBolt <= 0) {
      makeBolt()
      nextBolt = rand(10, 22)
    }
  }
  duel.update(reduced ? 0 : dt)
  view.setDeath(death)
  view.render()
  ctx = frontCtx
  ctx.clearRect(0, 0, w, h)
  drawOverlays(dt)
  ctx.globalAlpha = 1
}

// The walk-around realm covers the page with its own 3D scene: rest while it is open.
let resting = false
function onRest(e) { resting = !!e.detail }

function loop(now) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
  last = now
  if (resting) { raf = requestAnimationFrame(loop); return }
  time += dt
  draw(dt)
  raf = requestAnimationFrame(loop)
}

function onMove(e) {
  mouse.tx = (e.clientX / w) * 2 - 1
  mouse.ty = (e.clientY / h) * 2 - 1
  view?.pointer(mouse.tx, mouse.ty)
  mouse.px = e.clientX
  mouse.py = e.clientY
}
function onLeave() {
  mouse.px = -9999
  mouse.py = -9999
}
function onDown(e) {
  if (e.target.closest?.(IGNORE)) return
  burst(e.clientX, e.clientY)
}

const handlers = {
  'tq:celebrate': () => {
    makeBolt(true)
    fightBack('win')
    deathTarget = 0
    dangerTarget = 0
    for (let i = 0; i < 6; i++) setTimeout(() => burst(rand(w * 0.15, w * 0.85), rand(h * 0.15, h * 0.55), 40, true), i * 220)
  },
  'tq:death': () => {
    deathTarget = 1
    dangerTarget = 0
    makeBolt()
    fightBack('lose')
  },
  'tq:hit': () => {
    hit = 1
    fightBack('wrong')
  },
  'tq:fight': (e) => fightBack(e.detail),
  'tq:thunder': () => makeBolt(),
  'tq:danger': (e) => { dangerTarget = e.detail || 0 },
  'tq:reset': () => {
    deathTarget = 0
    dangerTarget = 0
    fightBack('reset')
  }
}

onMounted(() => {
  backCtx = canvas.value.getContext('2d')
  frontCtx = frontCanvas.value.getContext('2d')
  ctx = backCtx
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  sprites = {
    blood: makeSprite('200,30,20'),
    smoke: makeSprite('8,2,4'),
    fog: makeSprite('70,45,52'),
    stain: makeSprite('60,0,4'),
    warm: makeSprite('255,130,50'),
    flameCore: makeSprite('255,230,150'),
    flame: makeSprite('255,130,40'),
    ember: makeSprite('230,60,20'),
    gold: makeSprite('255,205,90')
  }
  duel = createDuel({ camera: false })
  try {
    view = createDuelView(glCanvas.value, duel, { world: true, camera: false, still: reduced })
  } catch {
    view = null // no WebGL: fall back to the painted 2D arena
  }
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', onMove)
  document.addEventListener('pointerleave', onLeave)
  window.addEventListener('pointerdown', onDown)
  for (const [name, fn] of Object.entries(handlers)) window.addEventListener(name, fn)
  window.addEventListener('tq:rest', onRest)
  if (!reduced) raf = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  view?.dispose()
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onMove)
  document.removeEventListener('pointerleave', onLeave)
  window.removeEventListener('pointerdown', onDown)
  for (const [name, fn] of Object.entries(handlers)) window.removeEventListener(name, fn)
  window.removeEventListener('tq:rest', onRest)
})
</script>

<template>
  <canvas ref="canvas" class="arena" aria-hidden="true" />
  <canvas ref="glCanvas" class="arena layer" aria-hidden="true" />
  <canvas ref="frontCanvas" class="arena layer" aria-hidden="true" />
</template>

<style scoped>
.arena { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: -1; pointer-events: none; display: block; background: #050304; }
.arena.layer { background: transparent; }
</style>
