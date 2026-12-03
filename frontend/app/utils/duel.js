// A small 2D fighting-scene engine: two original elemental warriors
// (the Ember Warden and the Frost Wraith) duel with keyframed moves.
// Bodies are jointed skeletons; legs and arms are placed with two-bone IK.
// It has a camera (zoom, punch, shake), slow motion, knockouts, a beam
// struggle, random cutscenes and a promise API for scripted scenes.

const D2R = Math.PI / 180
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const EASE = {
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t,
  lin: (t) => t
}

// Local units: x points the way the fighter faces, y points up from the ground.
// hy/hx = hip height/offset, lean = spine tilt (deg), ff/bf = front/back foot,
// fh/bh = front/back hand relative to the shoulder, w = weapon angle (deg, 0 = forward).
const POSES = {
  guard: { hy: 80, hx: 0, lean: 8, ff: [24, 0], bf: [-26, 0], fh: [24, -20], bh: [14, -28], w: 55 },
  guard2: { hy: 77, hx: 1, lean: 11, ff: [24, 0], bf: [-26, 0], fh: [27, -16], bh: [16, -25], w: 63 },
  walkA: { hy: 80, hx: 2, lean: 10, ff: [32, 8], bf: [-18, 0], fh: [24, -20], bh: [12, -28], w: 55 },
  walkB: { hy: 79, hx: 0, lean: 8, ff: [14, 0], bf: [-32, 8], fh: [24, -18], bh: [16, -26], w: 58 },
  hop: { hy: 98, hx: -4, lean: -6, ff: [16, 16], bf: [-24, 12], fh: [18, -14], bh: [8, -24], w: 70 },
  windup: { hy: 80, hx: -5, lean: -10, ff: [24, 0], bf: [-28, 0], fh: [-16, 14], bh: [20, -22], w: 125 },
  slash: { hy: 76, hx: 12, lean: 24, ff: [38, 0], bf: [-28, 0], fh: [44, -6], bh: [-8, -32], w: -25 },
  pull: { hy: 78, hx: -6, lean: -4, ff: [24, 0], bf: [-30, 0], fh: [-6, -18], bh: [16, -24], w: 5 },
  thrust: { hy: 76, hx: 14, lean: 22, ff: [42, 0], bf: [-30, 0], fh: [54, -6], bh: [-12, -28], w: 0 },
  chamber: { hy: 90, hx: -2, lean: -10, ff: [20, 50], bf: [-6, 0], fh: [14, -16], bh: [8, -26], w: 70 },
  kick: { hy: 92, hx: -6, lean: -20, ff: [76, 72], bf: [-8, 0], fh: [2, -18], bh: [-12, -22], w: 85 },
  block: { hy: 78, hx: -4, lean: -4, ff: [18, 0], bf: [-30, 0], fh: [20, 10], bh: [18, 2], w: 92 },
  hit: { hy: 80, hx: -12, lean: -26, ff: [18, 0], bf: [-32, 0], fh: [-12, -26], bh: [-22, -20], w: 150 },
  crouch: { hy: 64, hx: 2, lean: 18, ff: [26, 0], bf: [-26, 0], fh: [20, -24], bh: [10, -30], w: 40 },
  jump: { hy: 140, hx: 0, lean: 0, ff: [20, 46], bf: [-14, 38], fh: [18, 18], bh: [6, -14], w: 110 },
  jslash: { hy: 118, hx: 10, lean: 26, ff: [30, 24], bf: [-12, 30], fh: [46, -10], bh: [-8, -26], w: -35 },
  land: { hy: 68, hx: 6, lean: 20, ff: [30, 0], bf: [-26, 0], fh: [36, -20], bh: [0, -30], w: -10 },
  cwind: { hy: 78, hx: -8, lean: -12, ff: [24, 0], bf: [-30, 0], fh: [-20, -4], bh: [-24, -2], w: 200 },
  cast: { hy: 76, hx: 10, lean: 20, ff: [36, 0], bf: [-30, 0], fh: [50, 4], bh: [46, 0], w: 30 },
  beam: { hy: 72, hx: 8, lean: 14, ff: [40, 0], bf: [-36, 0], fh: [50, 2], bh: [46, -2], w: 25 },
  taunt: { hy: 86, hx: 0, lean: -4, ff: [18, 0], bf: [-22, 0], fh: [12, 34], bh: [-10, -30], w: 95 },
  fall: { hy: 46, hx: -22, lean: -70, ff: [30, 8], bf: [6, 0], fh: [-30, 10], bh: [-40, 0], w: 170 },
  down: { hy: 12, hx: -30, lean: -88, ff: [36, 4], bf: [22, 12], fh: [-18, 22], bh: [-30, -6], w: 185 },
  kneel: { hy: 46, hx: 0, lean: 26, ff: [26, 0], bf: [-30, 0], fh: [20, -32], bh: [4, -36], w: -70 }
}

const F = (pose, dur, dx = 0, ease = 'io') => ({ pose, dur, dx, ease })
const total = (q) => q.reduce((a, f) => a + f.dur, 0)
function pad(qa, qb) {
  const ta = total(qa)
  const tb = total(qb)
  if (ta < tb) qa.push(F('guard', tb - ta))
  else if (tb < ta) qb.push(F('guard', ta - tb))
}
const KO_FRAMES = () => [F('hit', 0.1, -28, 'out'), F('fall', 0.26, -36), F('down', 0.34, -12, 'out')]

const MOVES = {
  slash: { d: 140, hitAt: 0.34, point: 'tip', frames: [F('windup', 0.24), F('slash', 0.1, 16, 'in'), F('slash', 0.14), F('guard', 0.3, -8)] },
  thrust: { d: 146, hitAt: 0.3, point: 'tip', frames: [F('pull', 0.2), F('thrust', 0.1, 22, 'in'), F('thrust', 0.14), F('guard', 0.3, -14)] },
  kick: { d: 120, hitAt: 0.26, point: 'foot', frames: [F('chamber', 0.16), F('kick', 0.1, 10, 'in'), F('kick', 0.14), F('guard', 0.26, -8)] },
  jump: { d: 236, hitAt: 0.5, point: 'tip', frames: [F('crouch', 0.16), F('jump', 0.2, 55, 'out'), F('jslash', 0.14, 40, 'in'), F('land', 0.12, 8), F('guard', 0.26)] }
}
const MELEE = ['slash', 'thrust', 'kick']

const STYLE = {
  fire: { body: '#1c0805', back: '#110403', rim: 'rgba(255,112,40,.9)', trim: '#ff8a2a', cape: '#2e0605', glow: 'fire', core: 'fireCore' },
  ice: { body: '#09121f', back: '#050a13', rim: 'rgba(120,214,255,.9)', trim: '#9fe6ff', cape: '#0b1a2c', glow: 'ice', core: 'iceCore' }
}

function mix(a, b, t) {
  const o = {}
  for (const k in b) {
    o[k] = Array.isArray(b[k])
      ? [a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t]
      : a[k] + (b[k] - a[k]) * t
  }
  return o
}

function ik(ax, ay, tx, ty, l1, l2, bend) {
  let dx = tx - ax
  let dy = ty - ay
  let d = Math.hypot(dx, dy)
  const max = l1 + l2 - 0.01
  if (d > max) {
    dx *= max / d
    dy *= max / d
    d = max
  }
  d = Math.max(d, 0.01)
  const base = Math.atan2(dy, dx)
  const c = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))
  const ang = base + c * bend
  return { r: [ax, ay], j: [ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1], e: [ax + dx, ay + dy] }
}

function sprite(rgb) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, `rgba(${rgb},1)`)
  grad.addColorStop(0.35, `rgba(${rgb},.45)`)
  grad.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return c
}


export function createDuel(opts = {}) {
  const speed = opts.speed || 1
  const S = {
    fire: sprite('255,120,40'),
    fireCore: sprite('255,232,170'),
    ice: sprite('110,205,255'),
    iceCore: sprite('235,250,255'),
    gold: sprite('255,210,110'),
    white: sprite('255,255,255'),
    shadow: sprite('0,0,0')
  }
  const L = { ground: 0, s: 1, minX: 0, maxX: 0, cx: 0, cy: 0, placed: false }
  const A = makeFighter('fire', 1)
  const B = makeFighter('ice', -1)
  const parts = []
  const rings = []
  const shots = []
  const cam = { z: 1, tz: 1, base: 1, rate: 3, fx: 0, fy: 0, punch: 0, shake: 0, hold: null }
  let plan = []
  let beat = null
  let time = 0
  let freeze = 0
  let flash = 0
  let flashRgb = '255,255,255'
  let slow = 1
  let slowT = 0
  let beam = null

  function makeFighter(kind, dir) {
    return { kind, dir, x: 0, cur: mix(POSES.guard, POSES.guard, 0), from: null, to: null, q: [], fr: null, ft: 0, moved: 0, flash: 0, idle: Math.random() * 6, W: null, emit: 0, rest: null }
  }
  const side = (isA) => (isA ? A : B)

  // ---------- beats (each returns frames for both fighters plus timed events) ----------
  function approach(desired, stepDur = 0.17, stepLen = 18) {
    return () => {
      const s = L.s
      const half = (desired * s) / 2
      let mid = (A.x + B.x) / 2 + (opts.steady ? 0 : rnd(-60, 60) * s)
      const lo = L.minX + half
      const hi = L.maxX - half
      mid = lo < hi ? clamp(mid, lo, hi) : (L.minX + L.maxX) / 2
      const da = (mid - half - A.x) / s
      const db = (B.x - (mid + half)) / s
      const big = Math.max(Math.abs(da), Math.abs(db))
      if (big < 5) return null
      const qa = []
      const qb = []
      if (da < -40 && db < -40) {
        const n = Math.ceil(big / 50)
        for (let i = 0; i < n; i++) {
          qa.push(F('hop', 0.16, (da / n) * 0.75, 'out'), F('guard', 0.1, (da / n) * 0.25))
          qb.push(F('hop', 0.16, (db / n) * 0.75, 'out'), F('guard', 0.1, (db / n) * 0.25))
        }
      } else {
        const n = Math.ceil(big / stepLen)
        for (let i = 0; i < n; i++) {
          qa.push(F(i % 2 ? 'walkB' : 'walkA', stepDur, da / n, 'lin'))
          qb.push(F(i % 2 ? 'walkA' : 'walkB', stepDur, db / n, 'lin'))
        }
      }
      qa.push(F('guard', 0.1))
      qb.push(F('guard', 0.1))
      return { qa, qb, events: [] }
    }
  }

  function pause(t) {
    return () => ({ qa: [F('guard', t * 0.5), F('guard2', t * 0.5)], qb: [F('guard2', t * 0.5), F('guard', t * 0.5)], events: [] })
  }

  function defend(outcome, at) {
    if (outcome === 'block') return [F('guard', Math.max(0.05, at - 0.12)), F('block', 0.12, 0, 'out'), F('block', 0.22, -6), F('guard', 0.24)]
    if (outcome === 'ko') return [F('guard', at), ...KO_FRAMES()]
    return [F('guard', at), F('hit', 0.1, -24, 'out'), F('hit', 0.22, -8), F('guard', 0.2)]
  }

  function strike(attIsA, type, outcome) {
    return () => {
      const att = side(attIsA)
      const def = side(!attIsA)
      const m = MOVES[type]
      const qatt = m.frames.map((f) => ({ ...f }))
      const qdef = defend(outcome, m.hitAt)
      pad(qatt, qdef)
      return {
        qa: attIsA ? qatt : qdef,
        qb: attIsA ? qdef : qatt,
        events: [
          { t: Math.max(0, m.hitAt - 0.16), fn: () => opts.onSwing?.() },
          { t: m.hitAt, fn: () => impact(att, def, outcome, m.point) }
        ]
      }
    }
  }

  function cast(both, attIsA = true, outcome = 'block') {
    return () => {
      const frames = () => [F('cwind', 0.32), F('cast', 0.1, 6, 'in'), F('cast', 0.3), F('guard', 0.3)]
      if (both) {
        return { qa: frames(), qb: frames(), events: [{ t: 0.1, fn: () => opts.onSwing?.() }, { t: 0.42, fn: () => { shoot(A, null); shoot(B, null) } }] }
      }
      const att = side(attIsA)
      const def = side(!attIsA)
      const qatt = frames()
      const arrive = 0.42 + Math.max(0.05, (Math.abs(A.x - B.x) - 95 * L.s) / (shotSpeed() * L.s))
      const qdef = outcome === 'block'
        ? [F('guard', Math.max(0.05, arrive - 0.14)), F('block', 0.12, 0, 'out'), F('block', 0.3, -8), F('guard', 0.2)]
        : outcome === 'ko' ? [F('guard', arrive), ...KO_FRAMES()]
          : [F('guard', arrive), F('hit', 0.1, -26, 'out'), F('hit', 0.25, -10), F('guard', 0.2)]
      pad(qatt, qdef)
      return { qa: attIsA ? qatt : qdef, qb: attIsA ? qdef : qatt, events: [{ t: 0.1, fn: () => opts.onSwing?.() }, { t: 0.42, fn: () => shoot(att, def, outcome) }] }
    }
  }

  function taunt(isA) {
    return () => {
      const q = [F('taunt', 0.3, 0, 'out'), F('taunt', 0.55), F('guard', 0.3)]
      const other = side(!isA).rest === 'down' ? [F('down', 1.15)] : [F('guard', 0.6), F('guard2', 0.55)]
      pad(q, other)
      return { qa: isA ? q : other, qb: isA ? other : q, events: [] }
    }
  }

  function revive(isA) {
    return () => {
      const f = side(isA)
      if (f.rest !== 'down') return null
      f.rest = null
      const q = [F('kneel', 0.45, 0, 'out'), F('guard', 0.4)]
      const other = [F('guard', 0.85)]
      return { qa: isA ? q : other, qb: isA ? other : q, events: [] }
    }
  }

  function finisher(winnerIsA, type) {
    if (type === 'blast') return [approach(rnd(320, 370), 0.1, 34), cast(false, winnerIsA, 'ko')]
    return [approach(MOVES[type].d, 0.1, 30), strike(winnerIsA, type, 'ko')]
  }

  function choose() {
    const out = () => (Math.random() < 0.55 ? 'block' : 'hit')
    const list = [pause(rnd(0.3, 1))]
    const r = Math.random()
    let a = Math.random() < 0.5
    if (r < 0.45) {
      const n = 1 + Math.floor(rnd(0, 3))
      let last = 'block'
      for (let i = 0; i < n; i++) {
        const type = pick(['slash', 'slash', 'thrust', 'kick'])
        last = out()
        list.push(approach(MOVES[type].d), strike(a, type, last))
        if (i < n - 1 && Math.random() < 0.45) a = !a
      }
      if (last === 'hit' && Math.random() < 0.35) list.push(taunt(a))
    } else if (r < 0.6) {
      list.push(approach(MOVES.jump.d), strike(a, 'jump', out()))
    } else if (r < 0.76) {
      list.push(approach(rnd(340, 430)), cast(true))
    } else if (r < 0.9) {
      list.push(approach(rnd(330, 410)), cast(false, a, out()))
    } else {
      list.push(...finisher(a, pick([...MELEE, 'jump', 'blast'])), taunt(a), pause(1.6), revive(!a))
    }
    return list
  }

  // ---------- promise API ----------
  function run(fn) {
    return new Promise((resolve) => plan.push({ fn, done: resolve }))
  }

  function interrupt(list) {
    for (const item of plan) item.done?.()
    beat?.done?.()
    plan = list.map((fn) => ({ fn }))
    beat = null
    beam = null
    for (const f of [A, B]) {
      f.q.length = 0
      f.fr = null
      if (f.rest === 'beam') f.rest = null
    }
  }

  // Background reactions to the game: yes / no / maybe / wrong / hint / win / lose.
  function react(kind, meIsA = true) {
    const me = meIsA
    const foe = !meIsA
    const t = pick(MELEE)
    const t2 = pick(MELEE)
    const pre = [revive(true), revive(false)]
    const near = (type) => approach(MOVES[type].d, 0.1, 30)
    const lists = {
      yes: [near(t), strike(me, t, 'hit')],
      no: [near(t), strike(foe, t, 'block')],
      maybe: [near(t), strike(me, t, 'block'), near(t2), strike(foe, t2, 'block')],
      wrong: [near(t), strike(foe, t, 'hit')],
      hint: [approach(rnd(340, 400), 0.1, 34), cast(true)],
      win: [...finisher(me, pick([...MELEE, 'jump', 'blast'])), taunt(me), pause(2.6), revive(foe)],
      lose: [...finisher(foe, pick([...MELEE, 'jump', 'blast'])), taunt(foe), pause(2.6), revive(me)],
      reset: []
    }
    interrupt([...pre, ...(lists[kind] || [])])
  }

  // ---------- beam struggle ----------
  function beamPoint() {
    const a = A.W.hand
    const b = B.W.hand
    const k = 0.5 + beam.p * 0.42
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  }
  function beamStart() {
    interrupt([])
    A.rest = 'beam'
    B.rest = 'beam'
    beam = { p: 0, tp: 0, ending: null, resolve: null }
    opts.onSwing?.()
  }
  function beamPush(p) {
    if (beam && beam.ending === null) beam.tp = clamp(p, -1, 1)
  }
  function beamEnd(winnerIsA) {
    if (!beam) return Promise.resolve()
    beam.ending = winnerIsA
    beam.tp = winnerIsA ? 1.25 : -1.25
    return new Promise((r) => { beam.resolve = r })
  }
  function knock(f) {
    f.q = KO_FRAMES()
    f.fr = null
    f.rest = 'down'
  }

  // ---------- camera & time ----------
  function zoomTo(z, rate = 3) {
    cam.tz = z
    cam.rate = rate
  }
  function setBase(z) {
    cam.base = z
  }
  function focusOn(x, y, t, z, rate = 7) {
    cam.hold = { x, y, t }
    zoomTo(z, rate)
  }
  function slowmo(factor, seconds) {
    slow = factor
    slowT = seconds
  }

  // ---------- effects ----------
  const shotSpeed = () => opts.shotSpeed || 480

  function shoot(f, target, outcome) {
    const hand = f.W.hand
    shots.push({ kind: f.kind, owner: f, x: hand[0] + f.dir * 12 * L.s, y: hand[1], vx: f.dir * shotSpeed() * L.s, target, outcome })
  }

  function add(x, y, vx, vy, life, r, sp, g = 0, drag = 0) {
    if (parts.length > 560) parts.shift()
    parts.push({ x, y, vx, vy, life, max: life, r, sp, g, drag, line: false })
  }

  function sparks(x, y, n, sp, power = 1) {
    const s = L.s
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2)
      const v = rnd(120, 420) * s * power
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * s, life: rnd(0.2, 0.5), max: 0.5, r: rnd(2, 4) * s, sp, g: 600 * s, drag: 2.5, line: true })
    }
  }

  function burst(x, y, kind, n, power = 1) {
    const s = L.s
    const st = STYLE[kind]
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2)
      const v = rnd(40, 260) * s * power
      add(x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(0.3, 0.8), rnd(6, 16) * s * power, Math.random() < 0.3 ? S[st.core] : S[st.glow], kind === 'fire' ? -120 * s : 80 * s, 2)
    }
    sparks(x, y, Math.round(n * 0.6), kind === 'fire' ? S.fireCore : S.iceCore, power)
  }

  const RGB = { fire: '255,140,60', ice: '140,220,255' }

  function koEffects(x, y, kind, def) {
    const s = L.s
    def.flash = 1
    def.rest = 'down'
    burst(x, y, kind, 46, 1.5)
    sparks(x, y, 30, S.white, 1.6)
    rings.push({ x, y, r: 8 * s, grow: 620 * s, life: 0.5, max: 0.5, rgb: '255,255,255' })
    rings.push({ x, y, r: 6 * s, grow: 420 * s, life: 0.6, max: 0.6, rgb: RGB[kind] })
    freeze = 0.12
    flash = 0.55
    flashRgb = RGB[kind]
    slowmo(0.3, 0.9)
    cam.punch = 1
    cam.shake = 1
    if (opts.camera) focusOn(x, y, 1.15, cam.base * 1.6, 6)
    opts.onImpact?.('ko')
    opts.onKO?.()
  }

  function impact(att, def, outcome, point) {
    const s = L.s
    const src = point === 'foot' ? att.W.foot : att.W.tip
    const x = def.x + def.dir * 14 * s
    const y = clamp(src[1], L.ground - 150 * s, L.ground - 30 * s)
    if (outcome === 'ko') return koEffects(x, y, att.kind, def)
    if (outcome === 'block') {
      sparks(x, y, 22, S.gold)
      rings.push({ x, y, r: 4 * s, grow: 260 * s, life: 0.25, max: 0.25, rgb: '255,210,120' })
      freeze = 0.04
      cam.punch = Math.max(cam.punch, 0.35)
      if (opts.camera) focusOn(x, y, 0.3, cam.base * 1.08, 8)
    } else {
      def.flash = 1
      burst(x, y, att.kind, 24)
      rings.push({ x, y, r: 6 * s, grow: 340 * s, life: 0.3, max: 0.3, rgb: RGB[att.kind] })
      freeze = 0.08
      cam.punch = Math.max(cam.punch, 0.7)
      cam.shake = Math.max(cam.shake, 0.4)
      if (opts.camera) focusOn(x, y, 0.4, cam.base * 1.18, 8)
    }
    opts.onImpact?.(outcome)
  }

  function clashAt(x, y) {
    const s = L.s
    burst(x, y, 'fire', 46, 1.6)
    burst(x, y, 'ice', 46, 1.6)
    sparks(x, y, 40, S.white, 1.8)
    rings.push({ x, y, r: 10 * s, grow: 900 * s, life: 0.5, max: 0.5, rgb: '255,255,255' })
    rings.push({ x, y, r: 6 * s, grow: 520 * s, life: 0.7, max: 0.7, rgb: '255,150,70' })
    rings.push({ x, y, r: 4 * s, grow: 380 * s, life: 0.8, max: 0.8, rgb: '120,210,255' })
    flash = 1
    flashRgb = '255,240,220'
    freeze = 0.12
    cam.punch = 1
    cam.shake = 0.8
    if (opts.camera) focusOn(x, y, 0.8, cam.base * 1.35, 6)
    opts.onClash?.()
  }

  function impactShot(p) {
    const s = L.s
    const def = p.target
    if (p.outcome === 'ko') return koEffects(p.x, p.y, p.kind, def)
    if (p.outcome === 'block') {
      burst(p.x, p.y, p.kind, 14, 0.8)
      sparks(p.x, p.y, 16, S.gold)
      freeze = 0.04
      cam.punch = Math.max(cam.punch, 0.35)
    } else {
      def.flash = 1
      burst(p.x, p.y, p.kind, 30, 1.2)
      rings.push({ x: p.x, y: p.y, r: 6 * s, grow: 380 * s, life: 0.35, max: 0.35, rgb: RGB[p.kind] })
      freeze = 0.08
      cam.punch = Math.max(cam.punch, 0.7)
      if (opts.camera) focusOn(p.x, p.y, 0.4, cam.base * 1.18, 8)
    }
    opts.onImpact?.(p.outcome)
  }

  // ---------- simulation ----------
  function startBeat() {
    while (true) {
      if (!plan.length) {
        if (opts.manual) {
          beat = null
          return
        }
        plan = choose().map((fn) => ({ fn }))
      }
      const item = plan.shift()
      const b = item.fn()
      if (!b) {
        item.done?.()
        continue
      }
      pad(b.qa, b.qb)
      A.q.push(...b.qa)
      B.q.push(...b.qb)
      beat = { events: b.events.slice().sort((x, y) => x.t - y.t), t: 0, dur: total(b.qa), done: item.done }
      return
    }
  }

  function stepFighter(f, dt) {
    const s = L.s
    if (!f.fr && f.q.length) {
      f.fr = f.q.shift()
      f.ft = 0
      f.moved = 0
      f.from = f.cur
      f.to = POSES[f.fr.pose]
    }
    if (f.fr) {
      f.ft += dt
      const t = Math.min(1, f.ft / f.fr.dur)
      f.cur = mix(f.from, f.to, EASE[f.fr.ease](t))
      const goal = f.fr.dx * t
      f.x += (goal - f.moved) * s * f.dir
      f.moved = goal
      if (t >= 1) f.fr = null
    } else if (f.rest) {
      const base = POSES[f.rest]
      let target = base
      if (f.rest === 'beam') {
        target = mix(base, base, 0)
        target.hy += Math.sin(time * 40) * 0.9
        target.fh = [base.fh[0] + Math.sin(time * 37) * 1.4, base.fh[1] + Math.cos(time * 31) * 1.4]
      }
      f.cur = mix(f.cur, target, Math.min(1, dt * 10))
    } else {
      f.idle += dt
      const breathe = mix(POSES.guard, POSES.guard2, (Math.sin(f.idle * 2.4) + 1) / 2)
      f.cur = mix(f.cur, breathe, Math.min(1, dt * 6))
    }
    f.flash = Math.max(0, f.flash - dt * 3)
    solve(f)
  }

  function solve(f) {
    const s = L.s
    const p = f.cur
    const lean = p.lean * D2R
    const hip = [p.hx, p.hy]
    const sh = [hip[0] + Math.sin(lean) * 54, hip[1] + Math.cos(lean) * 54]
    const head = [sh[0] + Math.sin(lean * 1.15) * 17, sh[1] + Math.cos(lean * 1.15) * 17]
    const fl = ik(hip[0] + 3, hip[1], p.ff[0], p.ff[1], 44, 44, 1)
    const bl = ik(hip[0] - 3, hip[1], p.bf[0], p.bf[1], 44, 44, 1)
    const fa = ik(sh[0] + 3, sh[1], sh[0] + p.fh[0], sh[1] + p.fh[1], 30, 30, -1)
    const ba = ik(sh[0] - 3, sh[1], sh[0] + p.bh[0], sh[1] + p.bh[1], 30, 30, -1)
    const X = (x) => f.x + x * f.dir * s
    const Y = (y) => L.ground - y * s
    const P = (q) => [X(q[0]), Y(q[1])]
    const seg = (k) => ({ r: P(k.r), j: P(k.j), e: P(k.e) })
    const wa = p.w * D2R
    const wd = [Math.cos(wa) * f.dir, -Math.sin(wa)]
    const hand = P(fa.e)
    const len = (f.kind === 'fire' ? 62 : 66) * s
    f.W = { P, local: { hip, sh, head, lean }, hip: P(hip), sh: P(sh), head: P(head), fl: seg(fl), bl: seg(bl), fa: seg(fa), ba: seg(ba), hand, wd, tip: [hand[0] + wd[0] * len, hand[1] + wd[1] * len], foot: P(fl.e) }
  }

  function emit(f, dt) {
    const s = L.s
    f.emit += dt
    const every = f.kind === 'fire' ? 0.022 : 0.06
    while (f.emit > every) {
      f.emit -= every
      const W = f.W
      const k = rnd(0.15, 1)
      const len = f.kind === 'fire' ? 62 : 66
      const x = W.hand[0] + W.wd[0] * len * k * s
      const y = W.hand[1] + W.wd[1] * len * k * s
      if (f.kind === 'fire') add(x, y, rnd(-15, 15) * s, rnd(-90, -40) * s, rnd(0.25, 0.5), rnd(4, 8) * s, Math.random() < 0.3 ? S.fireCore : S.fire, -40 * s, 1)
      else {
        add(x, y, rnd(-10, 10) * s, rnd(5, 30) * s, rnd(0.5, 1.1), rnd(2, 4) * s, S.iceCore, 10 * s, 1)
        if (Math.random() < 0.35) add(f.x + rnd(-30, 30) * s, L.ground - rnd(0, 6) * s, rnd(-12, 12) * s, rnd(-8, -2) * s, rnd(0.8, 1.6), rnd(10, 18) * s, S.ice, 0, 0.5)
      }
    }
  }

  function stepBeam(dt, rawDt) {
    if (!beam) return
    const s = L.s
    beam.p += (beam.tp - beam.p) * Math.min(1, rawDt * (beam.ending === null ? 6 : 4.5))
    const [px, py] = beamPoint()
    if (rawDt > 0) {
      for (let i = 0; i < 3; i++) {
        const a = rnd(0, Math.PI * 2)
        const v = rnd(80, 300) * s
        add(px, py, Math.cos(a) * v, Math.sin(a) * v, rnd(0.15, 0.4), rnd(4, 10) * s, pick([S.white, S.fire, S.ice, S.fireCore, S.iceCore]), 0, 3)
      }
    }
    cam.shake = Math.max(cam.shake, 0.15)
    if (beam.ending !== null && Math.abs(beam.p) > 1.08) {
      const winnerIsA = beam.ending
      const loser = side(!winnerIsA)
      const winner = side(winnerIsA)
      const resolve = beam.resolve
      beam = null
      winner.rest = null
      knock(loser)
      koEffects(loser.W.sh[0], loser.W.sh[1], winner.kind, loser)
      winner.q.push(F('guard', 0.3), F('taunt', 0.3, 0, 'out'), F('taunt', 0.6), F('guard', 0.3))
      resolve?.()
    }
  }

  function stepCamera(rawDt) {
    cam.punch = Math.max(0, cam.punch - rawDt * 4)
    cam.shake = Math.max(0, cam.shake - rawDt * 3)
    if (cam.hold) {
      cam.hold.t -= rawDt
      if (cam.hold.t <= 0) {
        cam.hold = null
        zoomTo(cam.base, 2.4)
      }
    }
    const tx = cam.hold ? cam.hold.x : (A.x + B.x) / 2
    const ty = cam.hold ? cam.hold.y : L.ground - 70 * L.s
    const k = Math.min(1, rawDt * 4)
    cam.fx += (tx - cam.fx) * k
    cam.fy += (ty - cam.fy) * k
    cam.z += (cam.tz - cam.z) * Math.min(1, rawDt * cam.rate)
  }

  function update(rawDt) {
    if (!L.placed) return
    if (slowT > 0) {
      slowT -= rawDt
      if (slowT <= 0) slow = 1
    }
    const dt = rawDt * speed * slow
    time += dt
    flash = Math.max(0, flash - rawDt * 2.2)
    let sim = dt
    if (freeze > 0) {
      freeze -= rawDt
      sim = 0
    }
    if (sim > 0) {
      const idle = !A.q.length && !B.q.length && !A.fr && !B.fr
      if (beat && beat.t >= beat.dur && idle) {
        const done = beat.done
        beat = null
        done?.()
      }
      if (!beat && !beam) startBeat()
      if (beat) {
        beat.t += sim
        while (beat.events.length && beat.events[0].t <= beat.t) beat.events.shift().fn()
      }
    }
    stepFighter(A, sim)
    stepFighter(B, sim)
    if (A.x > B.x - 60 * L.s) {
      const m = (A.x + B.x) / 2
      A.x = m - 30 * L.s
      B.x = m + 30 * L.s
    }
    if (rawDt > 0) {
      emit(A, dt)
      emit(B, dt)
    }
    stepBeam(sim, rawDt)
    stepCamera(rawDt)

    for (let i = shots.length - 1; i >= 0; i--) {
      const p = shots[i]
      if (!p) continue
      p.x += p.vx * sim
      const s = L.s
      if (sim > 0) {
        const st = STYLE[p.kind]
        add(p.x - Math.sign(p.vx) * rnd(0, 14) * s, p.y + rnd(-6, 6) * s, -p.vx * 0.15, rnd(-30, 30) * s, rnd(0.2, 0.45), rnd(8, 16) * s, Math.random() < 0.4 ? S[st.core] : S[st.glow], p.kind === 'fire' ? -80 * s : 40 * s, 3)
      }
      const other = shots.find((q) => q !== p && q.owner !== p.owner && Math.abs(q.x - p.x) < 34 * s)
      if (other) {
        clashAt((p.x + other.x) / 2, (p.y + other.y) / 2)
        shots.splice(shots.indexOf(other), 1)
        shots.splice(shots.indexOf(p), 1)
        continue
      }
      if (p.target) {
        const front = p.target.x + p.target.dir * 16 * s
        if ((p.vx > 0 && p.x >= front) || (p.vx < 0 && p.x <= front)) {
          shots.splice(i, 1)
          impactShot(p)
          continue
        }
      }
      if (p.x < L.minX - 400 * s || p.x > L.maxX + 400 * s) shots.splice(i, 1)
    }

    const pdt = rawDt * Math.max(slow, 0.25)
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      p.life -= pdt
      if (p.life <= 0) {
        parts.splice(i, 1)
        continue
      }
      p.vy += p.g * pdt
      const k = Math.max(0, 1 - p.drag * pdt)
      p.vx *= k
      p.vy *= k
      p.x += p.vx * pdt
      p.y += p.vy * pdt
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]
      r.life -= rawDt
      r.r += r.grow * rawDt
      r.grow *= Math.max(0, 1 - 4 * rawDt)
      if (r.life <= 0) rings.splice(i, 1)
    }
  }

  // A short random fight that ends with `winnerIsA` knocking the other out.
  async function cutscene(winnerIsA) {
    if (Math.random() < 0.5) {
      cam.z = 0.78
      zoomTo(1, 0.9)
    } else {
      cam.z = 1.55
      zoomTo(1, 1.3)
    }
    setBase(1)
    const exchanges = Math.random() < 0.5 ? 1 : 2
    for (let i = 0; i < exchanges; i++) {
      const t = pick(MELEE)
      const a = Math.random() < 0.5
      await run(approach(MOVES[t].d, 0.1, 30))
      await run(strike(a, t, Math.random() < 0.7 ? 'block' : 'hit'))
    }
    const fin = pick([...MELEE, 'jump', 'blast', 'beam'])
    if (fin === 'beam') {
      await run(approach(rnd(320, 370), 0.1, 34))
      beamStart()
      beamPush(rnd(-0.35, 0.35))
      await wait(420)
      beamPush(winnerIsA ? -0.4 : 0.4)
      await wait(480)
      await beamEnd(winnerIsA)
      await wait(900)
    } else {
      for (const step of finisher(winnerIsA, fin)) await run(step)
      await run(taunt(winnerIsA))
    }
  }

  // ---------- drawing ----------
  function glow(ctx, sp, x, y, r, a) {
    ctx.globalAlpha = a
    ctx.drawImage(sp, x - r, y - r, r * 2, r * 2)
  }

  function limb(ctx, k, w1, w2, color, rim, s) {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = rim
    ctx.lineWidth = (w1 + 2.6) * s
    ctx.beginPath()
    ctx.moveTo(k.r[0], k.r[1])
    ctx.lineTo(k.j[0], k.j[1])
    ctx.stroke()
    ctx.lineWidth = (w2 + 2.6) * s
    ctx.beginPath()
    ctx.moveTo(k.j[0], k.j[1])
    ctx.lineTo(k.e[0], k.e[1])
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.lineWidth = w1 * s
    ctx.beginPath()
    ctx.moveTo(k.r[0], k.r[1])
    ctx.lineTo(k.j[0], k.j[1])
    ctx.stroke()
    ctx.lineWidth = w2 * s
    ctx.beginPath()
    ctx.moveTo(k.j[0], k.j[1])
    ctx.lineTo(k.e[0], k.e[1])
    ctx.stroke()
  }

  function shape(ctx, P, pts, fill, rim, s, lw = 1.6) {
    ctx.beginPath()
    pts.forEach((q, i) => {
      const [x, y] = P(q)
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    })
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    if (rim) {
      ctx.strokeStyle = rim
      ctx.lineWidth = lw * s
      ctx.stroke()
    }
  }

  function drawFighter(ctx, f) {
    const s = L.s
    const W = f.W
    const st = STYLE[f.kind]
    const { hip, sh, head, lean } = W.local
    const P = W.P
    const rim = f.flash > 0.05 ? `rgba(255,255,255,${0.6 + f.flash * 0.4})` : st.rim
    const lift = clamp((hip[1] - 80) / 80, 0, 1)

    ctx.globalCompositeOperation = 'source-over'
    glow(ctx, S.shadow, W.hip[0], L.ground + 2 * s, 46 * s * (1 - lift * 0.4), 0.7 * (1 - lift * 0.5))

    ctx.globalCompositeOperation = 'lighter'
    glow(ctx, S[st.glow], (W.hip[0] + W.sh[0]) / 2, (W.hip[1] + W.sh[1]) / 2, 80 * s, 0.14 + f.flash * 0.3)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1

    const perp = [Math.cos(lean), -Math.sin(lean)]
    const sway = Math.sin(time * 3.1 + f.dir) * 6 + (f.fr && f.fr.dx ? -Math.sign(f.fr.dx) * 6 : 0)

    if (f.kind === 'fire') {
      shape(ctx, P, [
        [sh[0] - 4, sh[1] + 2],
        [sh[0] - 22 - sway * 0.5, sh[1] - 26],
        [hip[0] - 34 - sway, 14 + Math.sin(time * 5) * 3],
        [hip[0] - 22 - sway, 8],
        [hip[0] - 14 - sway * 0.6, 18],
        [hip[0] - 4, 12],
        [hip[0] - 2, hip[1] - 4]
      ], st.cape, 'rgba(150,20,10,.8)', s, 1.2)
    }

    limb(ctx, W.ba, 9, 8, st.back, rim, s)
    limb(ctx, W.bl, 12, 10, st.back, rim, s)

    shape(ctx, P, [
      [sh[0] + perp[0] * 15, sh[1] + perp[1] * 15],
      [sh[0] - perp[0] * 15, sh[1] - perp[1] * 15],
      [hip[0] - perp[0] * 10, hip[1] - perp[1] * 10],
      [hip[0] + perp[0] * 10, hip[1] + perp[1] * 10]
    ], st.body, rim, s)

    limb(ctx, W.fl, 13, 11, st.body, rim, s)

    if (f.kind === 'ice') {
      const kickOut = clamp(f.cur.ff[1] / 70, 0, 1) * 26
      const by = hip[1] - 48
      const front = hip[0] + 20 + sway * 0.6 + kickOut
      const back = hip[0] - 24 - sway
      const pts = [[hip[0] - 11, hip[1] + 4], [hip[0] + 11, hip[1] + 4]]
      for (let i = 0; i <= 7; i++) {
        const x = front + (back - front) * (i / 7)
        pts.push([x, by + (i % 2 ? 6 + Math.sin(time * 4 + i * 2) * 3 : 0)])
      }
      shape(ctx, P, pts, st.cape, rim, s, 1.3)
    } else {
      const a = P([hip[0] - perp[0] * 11, hip[1] - perp[1] * 11 + 2])
      const b = P([hip[0] + perp[0] * 11, hip[1] + perp[1] * 11 + 2])
      ctx.strokeStyle = st.trim
      ctx.lineWidth = 2.2 * s
      ctx.beginPath()
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(b[0], b[1])
      ctx.stroke()
    }

    const H = W.head
    if (f.kind === 'fire') {
      ctx.lineCap = 'round'
      for (const [bx, by, cx, cy, ex, ey] of [[-3, 7, -16, 10, -13, 24], [3, 8, 13, 13, 9, 25]]) {
        const p0 = P([head[0] + bx, head[1] + by])
        const p1 = P([head[0] + cx, head[1] + cy])
        const p2 = P([head[0] + ex, head[1] + ey])
        ctx.strokeStyle = rim
        ctx.lineWidth = 5.4 * s
        ctx.beginPath()
        ctx.moveTo(p0[0], p0[1])
        ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1])
        ctx.stroke()
        ctx.strokeStyle = '#2a1a12'
        ctx.lineWidth = 3.2 * s
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(H[0], H[1], 10.5 * s, 0, Math.PI * 2)
      ctx.fillStyle = st.body
      ctx.fill()
      ctx.strokeStyle = rim
      ctx.lineWidth = 1.6 * s
      ctx.stroke()
      const eye = P([head[0] + 6, head[1] + 1])
      ctx.globalCompositeOperation = 'lighter'
      glow(ctx, S.fire, eye[0], eye[1], 12 * s, 0.9)
      glow(ctx, S.fireCore, eye[0], eye[1], 4 * s, 1)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    } else {
      shape(ctx, P, [
        [head[0] + 10, head[1] - 7],
        [head[0] + 12, head[1] + 4],
        [head[0] + 6, head[1] + 13],
        [head[0] - 6, head[1] + 14],
        [head[0] - 22 - sway * 0.4, head[1] + 18],
        [head[0] - 12, head[1] + 2],
        [head[0] - 9, head[1] - 10],
        [head[0], head[1] - 12]
      ], st.cape, rim, s)
      shape(ctx, P, [[head[0] + 2, head[1] - 7], [head[0] + 9, head[1] - 4], [head[0] + 10, head[1] + 5], [head[0] + 3, head[1] + 8]], '#000', null, s)
      ctx.globalCompositeOperation = 'lighter'
      for (const ex of [4.5, 8]) {
        const eye = P([head[0] + ex, head[1] + 2])
        glow(ctx, S.ice, eye[0], eye[1], 9 * s, 0.9)
        glow(ctx, S.iceCore, eye[0], eye[1], 3 * s, 1)
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    }

    limb(ctx, W.fa, 10, 9, st.body, rim, s)
    if (f.kind === 'fire') {
      ctx.beginPath()
      ctx.arc(W.fa.r[0], W.fa.r[1], 8.5 * s, 0, Math.PI * 2)
      ctx.fillStyle = st.body
      ctx.fill()
      ctx.strokeStyle = st.trim
      ctx.lineWidth = 1.6 * s
      ctx.stroke()
    }
    drawWeapon(ctx, f)
    if (f.kind === 'ice') {
      for (const hpt of [W.fa.e, W.ba.e]) {
        ctx.beginPath()
        ctx.arc(hpt[0], hpt[1], 3.4 * s, 0, Math.PI * 2)
        ctx.fillStyle = '#cfe9ff'
        ctx.fill()
      }
    }
  }

  function drawWeapon(ctx, f) {
    const s = L.s
    const W = f.W
    const [hx, hy] = W.hand
    const [dx, dy] = W.wd
    const px = -dy
    const py = dx
    if (f.kind === 'fire') {
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#3a2a1a'
      ctx.lineWidth = 3 * s
      ctx.beginPath()
      ctx.moveTo(hx + px * 7 * s, hy + py * 7 * s)
      ctx.lineTo(hx - px * 7 * s, hy - py * 7 * s)
      ctx.stroke()
      const [tx, ty] = W.tip
      const g = ctx.createLinearGradient(hx, hy, tx, ty)
      g.addColorStop(0, '#fff2c4')
      g.addColorStop(0.5, '#ffb347')
      g.addColorStop(1, '#ff5a00')
      ctx.strokeStyle = 'rgba(255,90,20,.55)'
      ctx.lineWidth = 8 * s
      ctx.beginPath()
      ctx.moveTo(hx + dx * 4 * s, hy + dy * 4 * s)
      ctx.lineTo(tx, ty)
      ctx.stroke()
      ctx.strokeStyle = g
      ctx.lineWidth = 4 * s
      ctx.stroke()
      ctx.globalCompositeOperation = 'lighter'
      for (let k = 0.2; k <= 1; k += 0.2) glow(ctx, S.fire, hx + (tx - hx) * k, hy + (ty - hy) * k, 16 * s, 0.35)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    } else {
      const bx = hx - dx * 18 * s
      const by = hy - dy * 18 * s
      const ex = hx + dx * 48 * s
      const ey = hy + dy * 48 * s
      ctx.lineCap = 'round'
      ctx.strokeStyle = 'rgba(120,214,255,.6)'
      ctx.lineWidth = 5 * s
      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.lineTo(ex, ey)
      ctx.stroke()
      ctx.strokeStyle = '#1c2632'
      ctx.lineWidth = 3 * s
      ctx.stroke()
      const pts = [
        [ex, ey],
        [ex + dx * 8 * s + px * 7 * s, ey + dy * 8 * s + py * 7 * s],
        [ex + dx * 26 * s, ey + dy * 26 * s],
        [ex + dx * 9 * s - px * 3 * s, ey + dy * 9 * s - py * 3 * s]
      ]
      const g = ctx.createLinearGradient(ex, ey, ex + dx * 26 * s, ey + dy * 26 * s)
      g.addColorStop(0, '#5fc8ff')
      g.addColorStop(1, '#f2fdff')
      ctx.beginPath()
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = 'rgba(200,245,255,.9)'
      ctx.lineWidth = 1 * s
      ctx.stroke()
      ctx.globalCompositeOperation = 'lighter'
      glow(ctx, S.ice, ex + dx * 14 * s, ey + dy * 14 * s, 26 * s, 0.6)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    }
  }

  function drawShot(ctx, p) {
    const s = L.s
    const dir = Math.sign(p.vx)
    ctx.globalCompositeOperation = 'lighter'
    if (p.kind === 'fire') {
      const fl = 1 + Math.sin(time * 40) * 0.12
      glow(ctx, S.fire, p.x, p.y, 34 * s * fl, 0.9)
      glow(ctx, S.fireCore, p.x, p.y, 13 * s * fl, 1)
    } else {
      glow(ctx, S.ice, p.x, p.y, 30 * s, 0.8)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      for (const [off, len, wid] of [[0, 34, 9], [-12, 20, 6]]) {
        const x = p.x + dir * off * s
        const y = p.y + (off ? 6 * s : 0)
        const g = ctx.createLinearGradient(x - dir * len * s * 0.5, y, x + dir * len * s * 0.5, y)
        g.addColorStop(0, 'rgba(90,190,255,.4)')
        g.addColorStop(1, '#ffffff')
        ctx.beginPath()
        ctx.moveTo(x + dir * len * 0.5 * s, y)
        ctx.lineTo(x, y - wid * 0.5 * s)
        ctx.lineTo(x - dir * len * 0.5 * s, y)
        ctx.lineTo(x, y + wid * 0.5 * s)
        ctx.closePath()
        ctx.fillStyle = g
        ctx.fill()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }


  function drawBeam(ctx) {
    const s = L.s
    const [px, py] = beamPoint()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const [h, outer, core] of [[A.W.hand, '255,110,30', '255,226,160'], [B.W.hand, '90,190,255', '225,250,255']]) {
      for (const [lw, al, c] of [[24, 0.22, outer], [11, 0.55, outer], [4, 1, core]]) {
        ctx.globalAlpha = al
        ctx.strokeStyle = `rgb(${c})`
        ctx.lineWidth = lw * s * (1 + Math.sin(time * 50) * 0.1)
        ctx.beginPath()
        ctx.moveTo(h[0], h[1])
        for (let i = 1; i <= 8; i++) {
          const k = i / 8
          const wob = i < 8 ? Math.sin(time * 30 + i * 1.7) * 3 * s : 0
          ctx.lineTo(h[0] + (px - h[0]) * k, h[1] + (py - h[1]) * k + wob)
        }
        ctx.stroke()
      }
    }
    const pulse = 1 + Math.sin(time * 30) * 0.15
    glow(ctx, S.fire, px - 10 * s, py, 56 * s * pulse, 0.7)
    glow(ctx, S.ice, px + 10 * s, py, 56 * s * pulse, 0.7)
    glow(ctx, S.white, px, py, 40 * s * pulse, 1)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  function draw(ctx, viewW, viewH) {
    if (!L.placed || !A.W) return
    ctx.save()
    const z = cam.z * (1 + cam.punch * (opts.camera ? 0.07 : 0.035))
    const sh = cam.shake * (opts.camera ? 12 : 5) * L.s
    const ox = (Math.random() - 0.5) * sh
    const oy = (Math.random() - 0.5) * sh
    const ax = opts.center ? L.cx : cam.fx
    const ay = opts.center ? L.cy : cam.fy
    ctx.translate(ax + ox, ay + oy)
    ctx.scale(z, z)
    ctx.translate(-cam.fx, -cam.fy)
    if (opts.floor) {
      const top = L.ground - 40 * L.s
      const g = ctx.createLinearGradient(0, top, 0, L.ground + viewH * 0.4)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.2, 'rgba(30,6,8,.85)')
      g.addColorStop(1, 'rgba(0,0,0,1)')
      ctx.fillStyle = g
      ctx.fillRect(-viewW, top, viewW * 3, viewH * 2)
      const line = ctx.createLinearGradient(L.minX, 0, L.maxX, 0)
      line.addColorStop(0, 'rgba(255,90,30,0)')
      line.addColorStop(0.5, 'rgba(255,120,50,.45)')
      line.addColorStop(1, 'rgba(255,90,30,0)')
      ctx.fillStyle = line
      ctx.fillRect(-viewW, L.ground, viewW * 3, 2)
    }
    drawFighter(ctx, A)
    drawFighter(ctx, B)
    for (const p of shots) drawShot(ctx, p)
    if (beam) drawBeam(ctx)
    ctx.globalCompositeOperation = 'lighter'
    for (const p of parts) {
      const a = Math.max(0, p.life / p.max)
      if (p.line) {
        ctx.globalAlpha = a
        ctx.strokeStyle = p.sp === S.gold ? '#ffd27a' : p.sp === S.iceCore || p.sp === S.ice ? '#d6f6ff' : p.sp === S.white ? '#ffffff' : '#ffc070'
        ctx.lineWidth = p.r * 0.6
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035)
        ctx.stroke()
      } else {
        glow(ctx, p.sp, p.x, p.y, p.r, a)
      }
    }
    for (const r of rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.max)
      ctx.strokeStyle = `rgb(${r.rgb})`
      ctx.lineWidth = 3 * L.s
      ctx.beginPath()
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.45, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
    if (flash > 0) {
      ctx.save()
      ctx.globalAlpha = flash * 0.6
      ctx.fillStyle = `rgb(${flashRgb})`
      ctx.fillRect(0, 0, viewW, viewH)
      ctx.restore()
    }
  }

  function layout(o) {
    const first = !L.placed
    L.ground = o.ground
    L.s = o.height / 180
    L.minX = o.minX
    L.maxX = o.maxX
    L.cx = (o.minX + o.maxX) / 2
    L.cy = o.ground - 70 * L.s
    L.placed = true
    if (first) {
      A.x = o.startA ?? L.minX + (L.maxX - L.minX) * 0.3
      B.x = o.startB ?? L.minX + (L.maxX - L.minX) * 0.7
      cam.fx = (A.x + B.x) / 2
      cam.fy = L.cy
    } else {
      A.x = clamp(A.x, L.minX, L.maxX - 80 * L.s)
      B.x = clamp(B.x, A.x + 80 * L.s, L.maxX)
    }
    solve(A)
    solve(B)
  }

  // Read-only snapshot for the 3D renderer (positions are in layout pixels).
  function snapshot() {
    return { A, B, L, parts, rings, shots, cam, S, time, flash, flashRgb, beamAt: beam ? beamPoint() : null }
  }

  return {
    snapshot,
    layout,
    update,
    draw,
    run,
    approach,
    strike,
    cast,
    taunt,
    revive,
    pause,
    finisher,
    beamStart,
    beamPush,
    beamEnd,
    react,
    cutscene,
    slowmo,
    zoomTo,
    setBase,
    moves: MOVES
  }
}
