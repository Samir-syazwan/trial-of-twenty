<script setup>
defineProps({ category: { type: String, default: '' }, trial: { type: Number, default: 1 }, player: { type: String, default: 'Challenger' } })
const emit = defineEmits(['done'])
const { play, champion, chooseChampion } = useSettings()

const ICONS = { animal: '🐾', food: '🍖', vehicle: '⚙️', object: '🗝️', nature: '🌑', place: '🏛️' }
const LETTERS = ['A', 'S', 'D', 'F', 'J', 'K', 'L']
const ARROWS = [['ArrowLeft', '←'], ['ArrowUp', '↑'], ['ArrowRight', '→'], ['ArrowDown', '↓']]
const MASH_TIME = 2600
const RETRY_WAIT = 12

// Every round picks one of these challenges at random.
const TYPES = ['key', 'arrow', 'combo', 'hold', 'timing', 'block']
const WINDOWS = { key: 1400, arrow: 1400, block: 1050, combo: 3000, hold: 2600, timing: 3400 }
const TITLES = { key: 'Attack!', arrow: 'Attack!', block: 'Incoming — block!', combo: 'Combo — in order!', hold: 'Charge your blast!', timing: 'Strike in the gold!' }
const HELP = { key: 'Press the key or tap it', arrow: 'Press the arrow or tap it', block: 'Quick! Press or tap', combo: 'Press each key in order, or tap', hold: 'Hold Space, or press and hold', timing: 'Press Space or tap inside the gold' }
const GOOD = { key: ['Strike!', 'Brutal!', 'Clean hit!'], arrow: ['Strike!', 'Savage!', 'Clean hit!'], block: ['Blocked!', 'Countered!'], combo: ['Combo!', 'Relentless!'], hold: ['Unleashed!', 'Inferno!'], timing: ['Perfect!', 'Precise!'] }
const BAD = ['Too slow!', 'Struck!', 'Punished!']

const canvas = ref(null)
const shaker = ref(null)
const phase = ref('pick')
const pickLeft = ref(8)
const prompt = ref(null)
const callout = ref(null)
const mash = ref(null)
const score = ref(0)
const maxScore = ref(4)
const attempt = ref(0)
const result = ref(null)
const retry = ref(null)
const boom = ref(0)
const timers = []
let finished = false
let raf = 0
let last = 0
let view = null
let duel = null
let w = 0
let h = 0
let reduced = false
let keyHandler = null
let upHandler = null
let tapHandler = null
let releaseHandler = null
let retryTimer = 0
let pid = 0

const me = computed(() => champion.value)
const meIsA = () => champion.value === 'fire'
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const rnd = (a, b) => a + Math.random() * (b - a)
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
const norm = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key)
const randKey = () => { const l = pick(LETTERS); return { key: l.toLowerCase(), label: l } }
const randArrow = () => { const [key, label] = pick(ARROWS); return { key, label } }

function at(ms, fn) {
  timers.push(setTimeout(fn, ms))
}
const sleep = (ms) => new Promise((r) => at(ms, r))

function clearInput() {
  keyHandler = null
  upHandler = null
  tapHandler = null
  releaseHandler = null
}

function finish() {
  if (finished) return
  finished = true
  timers.forEach(clearTimeout)
  clearInterval(retryTimer)
  duel?.slowmo(1, 0)
  emit('done')
}

function say(text, good) {
  callout.value = { text, good, id: ++pid }
}

function jolt() {
  if (!reduced) shaker.value?.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,3px)' }, { transform: 'translate(6px,-2px)' }, { transform: 'translate(0,0)' }], { duration: 220 })
}

// ---------- phase 1: choose a champion ----------
function pickChampion(kind) {
  if (phase.value !== 'pick') return
  chooseChampion(kind)
  play(kind === 'ice' ? 'ice' : 'fire')
  play('gong')
  phase.value = 'fight'
  fight()
}

// ---------- challenges: each resolves true (you land it) or false ----------
function challenge(type) {
  return new Promise((resolve) => {
    document.activeElement?.blur?.()
    const ms = WINDOWS[type]
    const base = { type, id: ++pid, ms }
    if (type === 'key') Object.assign(base, randKey())
    if (type === 'arrow' || type === 'block') Object.assign(base, randArrow(), { arrow: true })
    let seq = null
    if (type === 'combo') {
      const arrows = Math.random() < 0.5
      seq = Array.from({ length: Math.random() < 0.4 ? 4 : 3 }, () => (arrows ? randArrow() : randKey()))
      Object.assign(base, { seq: seq.map((s) => s.label), step: 0, arrow: arrows })
    }
    if (type === 'hold') base.charge = 0
    if (type === 'timing') Object.assign(base, { zw: 0.2, zone: rnd(0.1, 0.7), pos: 0 })
    prompt.value = base
    const q = prompt.value
    duel.slowmo(0.12, 99)
    play('heartbeat')

    let settled = false
    let frame = 0
    const done = (ok, text) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      clearInput()
      prompt.value = null
      duel.slowmo(1, 0)
      play(ok ? 'yes' : 'no')
      say(text || (ok ? pick(GOOD[type]) : pick(BAD)), ok)
      resolve(ok)
    }
    const timer = setTimeout(() => done(false), ms)
    timers.push(timer)

    if (type === 'key' || type === 'arrow' || type === 'block') {
      keyHandler = (e) => { if (norm(e) === base.key) done(true) }
      tapHandler = () => done(true)
    } else if (type === 'combo') {
      const advance = () => {
        q.step++
        play('click')
        if (q.step >= seq.length) done(true)
      }
      keyHandler = (e) => {
        const k = norm(e)
        if (k === seq[q.step].key) advance()
        else if ((/^[a-z]$/.test(k) || k.startsWith('Arrow')) && q.step) {
          q.step = 0 // a wrong key breaks the combo
          jolt()
        }
      }
      tapHandler = advance
    } else if (type === 'hold') {
      const NEED = 850
      let since = 0
      const tick = () => {
        if (settled) return
        if (since) {
          q.charge = Math.min(1, (performance.now() - since) / NEED)
          if (q.charge >= 1) return done(true)
        }
        frame = requestAnimationFrame(tick)
      }
      const press = () => { if (!since) since = performance.now() }
      const release = () => {
        if (since && !settled) {
          since = 0
          q.charge = 0
        }
      }
      keyHandler = (e) => { if (e.key === ' ') press() }
      upHandler = (e) => { if (e.key === ' ') release() }
      tapHandler = press
      releaseHandler = release
      frame = requestAnimationFrame(tick)
    } else if (type === 'timing') {
      const t0 = performance.now()
      const period = rnd(850, 1200)
      const tick = () => {
        if (settled) return
        const ph = ((performance.now() - t0) / period) % 2
        q.pos = ph < 1 ? ph : 2 - ph
        frame = requestAnimationFrame(tick)
      }
      const strikeNow = () => {
        const ok = q.pos >= q.zone && q.pos <= q.zone + q.zw
        done(ok, ok ? null : 'Missed!')
      }
      keyHandler = (e) => { if (e.key === ' ' || e.key === 'Enter') strikeNow() }
      tapHandler = strikeNow
      frame = requestAnimationFrame(tick)
    }
  })
}

// Final beam struggle: mash Space, or alternate ← → (also A / D).
function mashBeam(misses, style) {
  return new Promise((resolve) => {
    document.activeElement?.blur?.()
    const dir = meIsA() ? 1 : -1
    let p = 0
    let lastSide = ''
    const start = performance.now()
    let prev = start
    mash.value = { p: 0, left: MASH_TIME, style, next: 'L' }
    duel.beamStart()
    play('thunder')
    const push = () => {
      p += style === 'alt' ? 0.09 : 0.075
      play('click')
    }
    keyHandler = (e) => {
      if (style === 'space') {
        if (e.key === ' ' || e.key === 'Enter') push()
        return
      }
      const k = norm(e)
      const sideKey = k === 'ArrowLeft' || k === 'a' ? 'L' : k === 'ArrowRight' || k === 'd' ? 'R' : ''
      if (sideKey && sideKey !== lastSide) {
        lastSide = sideKey
        push()
      }
    }
    tapHandler = push
    const tick = () => {
      if (finished) return
      const now = performance.now()
      const dt = (now - prev) / 1000
      prev = now
      p -= dt * (0.3 + misses * 0.07) + Math.sin(now / 160) * dt * 0.25
      p = Math.max(-1, Math.min(1, p))
      duel.beamPush(p * dir)
      mash.value = { p, left: Math.max(0, MASH_TIME - (now - start)), style, next: lastSide === 'L' ? 'R' : 'L' }
      if (now - start >= MASH_TIME || p >= 1 || p <= -1) {
        clearInput()
        mash.value = null
        resolve(p > 0)
        return
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

// ---------- phase 2: the fight ----------
const near = (move) => duel.run(duel.approach(duel.moves[move].d, 0.1, 30))

// One round: walk in, show a random challenge, then play out the blows.
async function round(type, A) {
  const foe = !A
  if (type === 'hold') {
    await duel.run(duel.approach(rnd(330, 370), 0.1, 34))
    if (finished) return false
    const ok = await challenge(type)
    if (!finished) await duel.run(duel.cast(false, ok ? A : foe, 'hit'))
    return ok
  }
  if (type === 'block') {
    const m = pick(['slash', 'thrust', 'kick'])
    await near(m)
    if (finished) return false
    const ok = await challenge(type)
    if (finished) return ok
    await duel.run(duel.strike(foe, m, ok ? 'block' : 'hit'))
    if (ok && !finished) {
      await near('kick')
      if (!finished) await duel.run(duel.strike(A, 'kick', 'hit'))
    }
    return ok
  }
  if (type === 'combo') {
    await near('slash')
    if (finished) return false
    const ok = await challenge(type)
    if (finished) return ok
    if (ok) {
      await duel.run(duel.strike(A, 'slash', 'hit'))
      if (!finished) await near('thrust')
      if (!finished) await duel.run(duel.strike(A, 'thrust', 'hit'))
    } else {
      await duel.run(duel.strike(foe, pick(['slash', 'kick']), 'hit'))
    }
    return ok
  }
  const move = type === 'key' ? pick(['slash', 'jump']) : type === 'arrow' ? pick(['kick', 'thrust']) : 'thrust'
  await near(move)
  if (finished) return false
  const ok = await challenge(type)
  if (!finished) await duel.run(duel.strike(ok ? A : foe, move, 'hit'))
  return ok
}

async function fight() {
  const A = meIsA()
  attempt.value++
  score.value = 0
  result.value = null
  const rounds = shuffle(TYPES).slice(0, Math.random() < 0.5 ? 3 : 4)
  maxScore.value = rounds.length + 1
  say(attempt.value > 1 ? 'Round ' + attempt.value : 'Fight!', true)
  play('fight')
  window.dispatchEvent(new Event('tq:thunder'))
  duel.zoomTo(1, 1.2)
  await duel.run(duel.approach(150, 0.1, 30))
  if (finished) return

  let misses = 0
  for (const type of rounds) {
    const ok = await round(type, A)
    if (finished) return
    if (ok) score.value++
    else misses++
  }

  await duel.run(duel.approach(360, 0.1, 34))
  if (finished) return
  const style = pick(['space', 'alt'])
  say(style === 'space' ? 'Mash!' : 'Alternate!', true)
  const won = await mashBeam(misses, style)
  if (finished) return
  if (won) score.value++
  await duel.beamEnd(won ? A : !A)
  if (finished) return
  result.value = won ? 'won' : 'lost'
  play(won ? 'victory' : 'death')
  if (won) {
    await sleep(1700)
    startTitle()
  } else {
    await sleep(700)
    offerRetry()
  }
}

// ---------- after a loss: fight again, or go on to the questions ----------
function offerRetry() {
  if (finished) return
  retry.value = { left: RETRY_WAIT }
  clearInterval(retryTimer)
  retryTimer = setInterval(() => {
    if (!retry.value) return clearInterval(retryTimer)
    retry.value.left--
    if (retry.value.left <= 0) continueOn()
  }, 1000)
  timers.push(retryTimer)
}

function closeRetry() {
  if (!retry.value) return false
  retry.value = null
  clearInterval(retryTimer)
  return true
}

async function again() {
  if (!closeRetry()) return
  result.value = null
  play('heartbeat')
  duel.zoomTo(0.85, 2)
  await duel.run(duel.revive(true))
  await duel.run(duel.revive(false))
  await duel.run(duel.pause(0.4))
  if (!finished) fight()
}

function continueOn() {
  if (!closeRetry()) return
  startTitle()
}

// ---------- phase 3: title ----------
function startTitle() {
  if (finished || phase.value === 'title') return
  phase.value = 'title'
  clearInput()
  prompt.value = null
  mash.value = null
  at(100, () => play('gong'))
  at(800, () => play('whoosh'))
  at(2400, () => play('whoosh'))
  at(3750, () => play('hit'))
  at(3900, () => window.dispatchEvent(new Event('tq:thunder')))
  at(4900, finish)
}

// ---------- canvas ----------
function resize() {
  w = window.innerWidth
  h = window.innerHeight
  duel.layout({ ground: h * 0.82, height: Math.min(h * 0.4, w * 0.3), minX: w * 0.06, maxX: w * 0.94, startA: w * 0.2, startB: w * 0.8 })
  view.resize(w, h)
  if (reduced) paint(0)
}

function paint(dt) {
  duel.update(dt)
  view.render()
}

function loop(now) {
  if (finished || !view) return
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
  last = now
  paint(dt)
  raf = requestAnimationFrame(loop)
}

function onKey(e) {
  if (retry.value) {
    const k = norm(e)
    if (k === 'r' || k === 'Enter' || k === 'y') { e.preventDefault(); again() }
    else if (k === 'c' || k === 'Escape' || k === 'n') { e.preventDefault(); continueOn() }
    return
  }
  if (e.key === 'Escape') return finish()
  if (phase.value === 'pick') {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') pickChampion('fire')
    else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') pickChampion('ice')
    else if (e.key === 'Enter') pickChampion(champion.value)
    return
  }
  if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault()
  keyHandler?.(e)
}

function onKeyUp(e) {
  upHandler?.(e)
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  duel = createDuel({
    manual: true,
    camera: true,
    center: true,
    floor: true,
    steady: true,
    speed: 1.1,
    shotSpeed: 620,
    onSwing: () => play('whoosh'),
    onImpact: (kind) => {
      play(kind === 'ko' ? 'ko' : kind === 'block' ? 'clash' : 'hit')
      jolt()
    },
    onKO: () => {
      boom.value++
      window.dispatchEvent(new Event('tq:thunder'))
    }
  })
  duel.zoomTo(0.85, 2)
  view = createDuelView(canvas.value, duel, { stage: true, center: true })
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKeyUp)
  if (reduced) {
    phase.value = 'fight'
    startTitle()
    return
  }
  raf = requestAnimationFrame(loop)
  const countdown = setInterval(() => {
    if (phase.value !== 'pick') return clearInterval(countdown)
    pickLeft.value--
    if (pickLeft.value <= 0) {
      clearInterval(countdown)
      pickChampion(champion.value)
    }
  }, 1000)
  timers.push(countdown)
})

onBeforeUnmount(() => {
  view?.dispose()
  finished = true
  timers.forEach((t) => { clearTimeout(t); clearInterval(t) })
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keyup', onKeyUp)
})
</script>

<template>
  <div class="overlay intro" :class="['p-' + phase]" role="dialog" aria-label="Trial introduction">
    <div ref="shaker" class="jolt">
      <canvas ref="canvas" class="fight" aria-hidden="true" />
    </div>
    <div class="bar top" />
    <div class="bar bottom" />
    <div v-if="boom" :key="'b' + boom" class="flash" />

    <template v-if="phase !== 'title'">
      <p class="summon">The Oracle summons its champions…</p>
      <div class="names">
        <span class="fire">Ember Warden<i v-if="phase === 'fight' && me === 'fire'">You</i></span>
        <b>VS</b>
        <span class="ice">Frost Wraith<i v-if="phase === 'fight' && me === 'ice'">You</i></span>
      </div>
    </template>

    <div v-if="phase === 'pick'" class="pick">
      <h2>Choose your champion</h2>
      <div class="choices">
        <button class="choice fire" :class="{ last: champion === 'fire' }" @click="pickChampion('fire')">
          <span class="sigil">🔥</span>
          <b>Ember Warden</b>
          <small>Flaming blade · fireballs</small>
          <kbd>← / A</kbd>
        </button>
        <button class="choice ice" :class="{ last: champion === 'ice' }" @click="pickChampion('ice')">
          <span class="sigil">❄️</span>
          <b>Frost Wraith</b>
          <small>Ice glaive · frost shards</small>
          <kbd>→ / D</kbd>
        </button>
      </div>
      <p class="hint">Auto-pick in {{ pickLeft }}s · Hit the prompts in time to land your blows</p>
    </div>

    <div v-if="prompt" :key="prompt.id" class="prompt" :class="'t-' + prompt.type" :style="{ '--ms': prompt.ms + 'ms' }">
      <p class="p-title">{{ TITLES[prompt.type] }}</p>

      <button v-if="prompt.type === 'key' || prompt.type === 'arrow' || prompt.type === 'block'" class="qte" @click="tapHandler?.()">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" /></svg>
        <span class="cap" :class="{ arrow: prompt.arrow }">{{ prompt.label }}</span>
      </button>

      <button v-else-if="prompt.type === 'combo'" class="combo" @click="tapHandler?.()">
        <span v-for="(c, i) in prompt.seq" :key="i" class="cap" :class="{ arrow: prompt.arrow, done: i < prompt.step, now: i === prompt.step }">{{ c }}</span>
      </button>

      <button
        v-else-if="prompt.type === 'hold'"
        class="hold"
        :style="{ '--c': prompt.charge }"
        @pointerdown.prevent="tapHandler?.()"
        @pointerup="releaseHandler?.()"
        @pointerleave="releaseHandler?.()"
      >
        <span class="cap wide">Space</span>
      </button>

      <button v-else-if="prompt.type === 'timing'" class="timing" @click="tapHandler?.()">
        <span class="zone" :style="{ left: prompt.zone * 100 + '%', width: prompt.zw * 100 + '%' }" />
        <span class="marker" :style="{ left: prompt.pos * 100 + '%' }" />
      </button>

      <div class="timer"><i /></div>
      <small class="p-help">{{ HELP[prompt.type] }}</small>
    </div>

    <div v-if="mash" class="mash">
      <button class="mash-btn" @click="tapHandler?.()">
        <span v-if="mash.style === 'space'">Mash <kbd>Space</kbd></span>
        <span v-else>Alternate <kbd :class="{ lit: mash.next === 'L' }">←</kbd> <kbd :class="{ lit: mash.next === 'R' }">→</kbd></span>
        <small>or tap here!</small>
      </button>
      <div class="meter" :class="me">
        <div class="side-l" />
        <div class="needle" :style="{ left: 50 + (me === 'fire' ? mash.p : -mash.p) * 50 + '%' }" />
      </div>
      <small class="mash-time">{{ (mash.left / 1000).toFixed(1) }}s</small>
    </div>

    <div v-if="callout" :key="callout.id" class="callout" :class="{ good: callout.good }">{{ callout.text }}</div>

    <div v-if="result && phase === 'fight'" class="result" :class="result">
      <b>{{ result === 'won' ? 'Your champion prevails' : 'Your champion falls' }}</b>
      <small>{{ result === 'won' ? 'The Oracle is impressed' : 'The Oracle offers you another chance' }} · {{ score }}/{{ maxScore }} blows<template v-if="attempt > 1"> · attempt {{ attempt }}</template></small>
      <div v-if="retry" class="retry">
        <p>Rise and fight again?</p>
        <div class="retry-btns">
          <button class="again" @click="again">⚔ Fight again <kbd>R</kbd></button>
          <button class="go" @click="continueOn">Continue to the questions <kbd>C</kbd></button>
        </div>
        <small>Continuing in {{ retry.left }}s</small>
      </div>
    </div>

    <div v-if="phase === 'title'" class="stage">
      <p class="kicker">— A Twenty Questions trial —</p>
      <h1 class="title"><span>Trial</span><small>of</small><span>Twenty</span></h1>
      <p class="line l1">The Oracle has chosen a secret.</p>
      <p class="line l2">Twenty questions. Twenty heartbeats.</p>
      <p class="line l3">Fail… and your soul is forfeit.</p>
      <div class="realm">
        <span class="icon">{{ ICONS[category] || '❔' }}</span>
        <span class="name">Realm of the <b>{{ category || '…' }}</b></span>
        <small>Trial {{ trial }} · {{ player }}</small>
      </div>
    </div>
    <div v-if="phase === 'title'" class="begin">Begin!</div>
    <button class="skip" @click.stop="finish">Skip ▸</button>
  </div>
</template>

<style scoped>
.intro { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; overflow: hidden; background: radial-gradient(ellipse at 50% 70%, #32060a, #000 72%); }
.intro.p-title { animation: out .45s 4.45s forwards; }
.jolt { position: absolute; inset: 0; }
.fight { position: absolute; inset: 0; width: 100%; height: 100%; transition: opacity .7s, filter .7s; }
.p-pick .fight { opacity: .55; filter: saturate(.8); }
.p-title .fight { opacity: .28; filter: blur(3px); }
.bar { position: absolute; left: 0; right: 0; height: 9vh; background: #000; z-index: 2; }
.bar.top { top: 0; animation: barTop .6s ease-out backwards; }
.bar.bottom { bottom: 0; animation: barBottom .6s ease-out backwards; }
.flash { position: absolute; inset: 0; z-index: 3; background: #fff; opacity: 0; animation: flash .6s; pointer-events: none; }
.summon { position: absolute; top: calc(9vh + 18px); left: 0; right: 0; text-align: center; margin: 0; z-index: 3; font-family: Cinzel, serif; letter-spacing: .35em; text-transform: uppercase; font-size: 12px; color: var(--gold); text-shadow: 0 0 12px rgba(201, 162, 39, .5); animation: fade .8s .2s backwards; }
.names { position: absolute; top: calc(9vh + 44px); left: 0; right: 0; z-index: 3; display: flex; justify-content: center; align-items: center; gap: 22px; font-family: 'Cinzel Decorative', serif; font-weight: 900; text-transform: uppercase; font-size: clamp(16px, 2.6vw, 30px); letter-spacing: .08em; animation: namesIn .7s .35s cubic-bezier(.2, 1.4, .4, 1) backwards; }
.names span { position: relative; }
.names i { position: absolute; left: 50%; top: 100%; transform: translateX(-50%); margin-top: 4px; font-family: Cinzel, serif; font-style: normal; font-size: 11px; letter-spacing: .3em; padding: 2px 8px; border: 1px solid currentColor; animation: fade .4s; }
.names .fire { color: #ff8a3a; text-shadow: 0 0 18px rgba(255, 100, 30, .8); }
.names .ice { color: #8fe3ff; text-shadow: 0 0 18px rgba(100, 200, 255, .8); }
.names b { font-family: Nosifer, serif; font-weight: 400; color: var(--blood-bright); font-size: 1.3em; text-shadow: 0 0 20px rgba(255, 30, 30, .8); }

.pick { position: relative; z-index: 4; text-align: center; animation: fade .5s .4s backwards; }
.pick h2 { font-size: clamp(20px, 3vw, 30px); text-transform: uppercase; letter-spacing: .15em; margin-bottom: 18px; }
.choices { display: flex; gap: 22px; justify-content: center; flex-wrap: wrap; }
.choice { width: 220px; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 18px 14px; text-transform: none; letter-spacing: 0; background: rgba(10, 4, 4, .75); border: 2px solid; transition: transform .15s, box-shadow .2s; animation: rise .5s backwards cubic-bezier(.2, 1.4, .4, 1); }
.choice.fire { border-color: #ff7a2a; box-shadow: 0 0 24px rgba(255, 100, 30, .35); }
.choice.ice { border-color: #7fd8ff; box-shadow: 0 0 24px rgba(100, 200, 255, .35); animation-delay: .1s; }
.choice:hover:not(:disabled) { transform: translateY(-4px) scale(1.04); filter: none; }
.choice.fire:hover { box-shadow: 0 0 40px rgba(255, 100, 30, .7); }
.choice.ice:hover { box-shadow: 0 0 40px rgba(100, 200, 255, .7); }
.choice.last::after { content: 'Last chosen'; font-size: 10px; letter-spacing: .2em; text-transform: uppercase; color: var(--muted); }
.sigil { font-size: 40px; }
.choice b { font-family: 'Cinzel Decorative', serif; font-size: 18px; text-transform: uppercase; }
.choice.fire b { color: #ff9a4a; }
.choice.ice b { color: #9fe6ff; }
.choice small { color: var(--muted); font-family: Georgia, serif; }
.hint { margin-top: 16px; color: var(--muted); font-size: 13px; font-style: italic; }

.prompt { position: absolute; z-index: 5; top: calc(9vh + 104px); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 12px; width: min(480px, 90vw); animation: qteIn .25s cubic-bezier(.2, 1.6, .4, 1); }
.p-title { margin: 0; font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(20px, 3vw, 30px); text-transform: uppercase; letter-spacing: .08em; color: var(--gold-bright); text-shadow: 0 0 18px rgba(255, 170, 60, .7), 0 3px 0 #2a1a02; }
.t-block .p-title { color: #ff5a5a; text-shadow: 0 0 18px rgba(255, 30, 30, .8), 0 3px 0 #2a0000; animation: alarm .25s steps(2) infinite; }
.p-help { font-size: 11px; letter-spacing: .2em; color: var(--bone); text-transform: uppercase; }
.timer { width: 100%; height: 6px; background: rgba(0, 0, 0, .6); border: 1px solid rgba(201, 162, 39, .4); }
.timer i { display: block; height: 100%; background: linear-gradient(90deg, #ff3030, var(--gold-bright)); transform-origin: left; animation: shrink var(--ms) linear forwards; }

.qte { position: relative; width: 140px; height: 140px; padding: 0; border: 0; border-radius: 50%; background: radial-gradient(circle, rgba(60, 8, 10, .92), rgba(10, 2, 3, .92) 70%); box-shadow: 0 0 40px rgba(255, 40, 30, .6); display: grid; place-items: center; }
.t-block .qte { box-shadow: 0 0 50px rgba(255, 20, 20, .9); }
.qte:hover:not(:disabled) { filter: brightness(1.15); }
.qte svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
.qte circle { fill: none; stroke: var(--gold-bright); stroke-width: 6; stroke-linecap: round; stroke-dasharray: 340; stroke-dashoffset: 0; animation: drain var(--ms) linear forwards; filter: drop-shadow(0 0 6px rgba(255, 200, 80, .8)); }
.cap { position: relative; min-width: 66px; height: 66px; padding: 0 10px; display: grid; place-items: center; font-family: 'Cinzel Decorative', serif; font-size: 38px; font-weight: 900; color: #1a0e04; background: linear-gradient(180deg, #ffe9a8, #c9921f); border-radius: 12px; box-shadow: 0 5px 0 #6b4a10, 0 0 24px rgba(255, 200, 80, .7); animation: bob .5s ease-in-out infinite alternate; }
.cap.arrow { font-family: system-ui, sans-serif; }
.cap.wide { font-family: Cinzel, serif; font-size: 24px; padding: 0 28px; animation: none; }

.combo { display: flex; gap: 12px; padding: 16px 20px; background: rgba(10, 2, 3, .85); border: 1px solid rgba(201, 162, 39, .5); box-shadow: 0 0 30px rgba(255, 40, 30, .45); }
.combo .cap { animation: none; opacity: .55; transform: scale(.9); transition: all .12s; }
.combo .cap.now { opacity: 1; transform: scale(1.12); animation: bob .35s ease-in-out infinite alternate; }
.combo .cap.done { opacity: 1; transform: scale(.9); background: linear-gradient(180deg, #b8ffb0, #2f9a3a); box-shadow: 0 5px 0 #1a4a1a, 0 0 20px rgba(80, 255, 120, .7); }

.hold { position: relative; padding: 22px 30px; border: 0; background: rgba(10, 2, 3, .88); box-shadow: 0 0 30px rgba(255, 90, 30, .5); overflow: hidden; touch-action: none; user-select: none; }
.hold::before { content: ''; position: absolute; left: 0; bottom: 0; top: 0; width: calc(var(--c) * 100%); background: linear-gradient(90deg, rgba(255, 90, 20, .55), rgba(255, 220, 120, .8)); box-shadow: 0 0 30px rgba(255, 150, 40, .9); }
.hold .cap { z-index: 1; }

.timing { position: relative; width: 100%; height: 46px; padding: 0; border: 2px solid #8a6a2a; background: linear-gradient(180deg, #1a0606, #080202); box-shadow: 0 0 24px rgba(0, 0, 0, .8); }
.timing .zone { position: absolute; top: 0; bottom: 0; background: linear-gradient(180deg, rgba(255, 220, 120, .85), rgba(201, 146, 31, .85)); box-shadow: 0 0 20px rgba(255, 200, 80, .8); }
.timing .marker { position: absolute; top: -8px; bottom: -8px; width: 6px; margin-left: -3px; background: #fff; box-shadow: 0 0 14px #fff, 0 0 28px rgba(255, 80, 60, .9); }

.retry { margin-top: 18px; display: flex; flex-direction: column; align-items: center; gap: 10px; animation: fade .5s .2s backwards; }
.retry p { margin: 0; font-family: Cinzel, serif; font-size: clamp(16px, 2.2vw, 22px); color: var(--bone); letter-spacing: .1em; }
.retry-btns { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; }
.retry-btns button { display: inline-flex; align-items: center; gap: 10px; padding: 12px 22px; font-size: 15px; }
.retry-btns .again { background: linear-gradient(180deg, #a3141d, #4a070b); border-color: var(--gold); box-shadow: 0 0 24px rgba(255, 40, 30, .5); }
.retry-btns .go { background: rgba(10, 4, 4, .8); border-color: rgba(201, 162, 39, .5); }
.retry-btns kbd { font-size: 12px; }
.retry > small { color: var(--muted); letter-spacing: .15em; text-transform: uppercase; font-size: 11px; }

.mash { position: absolute; z-index: 5; top: 26%; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 10px; width: min(460px, 86vw); }
.mash-btn { display: flex; flex-direction: column; gap: 4px; padding: 14px 34px; font-size: 20px; border-color: var(--gold); background: linear-gradient(180deg, #a3141d, #4a070b); animation: mashPulse .3s ease-in-out infinite alternate; }
.mash-btn kbd { font-size: 14px; transition: all .08s; }
.mash-btn kbd.lit { background: var(--gold-bright); color: #1a0e04; box-shadow: 0 0 14px rgba(255, 200, 80, .9); }
.mash-btn small { font-size: 11px; letter-spacing: .2em; opacity: .8; }
.meter { position: relative; width: 100%; height: 18px; border: 2px solid #8a6a2a; background: linear-gradient(90deg, #ff6a1a 0%, #5a1a08 50%, #0c3a5a 50%, #6fd2ff 100%); box-shadow: 0 0 20px rgba(0, 0, 0, .8); }
.needle { position: absolute; top: -8px; bottom: -8px; width: 6px; margin-left: -3px; background: #fff; box-shadow: 0 0 14px #fff, 0 0 28px rgba(255, 220, 160, .9); transition: left .06s linear; }
.mash-time { font-family: Cinzel, serif; color: var(--bone); letter-spacing: .2em; }

.callout { position: absolute; z-index: 5; top: 44%; left: 0; right: 0; text-align: center; pointer-events: none; font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(40px, 8vw, 96px); text-transform: uppercase; color: #ff5a5a; text-shadow: 0 0 30px rgba(255, 30, 30, .8), 0 5px 0 #2a0000; animation: callout .9s forwards; }
.callout.good { color: var(--gold-bright); text-shadow: 0 0 30px rgba(255, 190, 60, .8), 0 5px 0 #2a1a02; }

.result { position: absolute; z-index: 5; top: 30%; left: 0; right: 0; text-align: center; display: flex; flex-direction: column; gap: 6px; animation: slam .7s cubic-bezier(.2, 1.3, .4, 1) backwards; }
.result b { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(30px, 5.5vw, 64px); text-transform: uppercase; }
.result.won b { color: var(--gold-bright); text-shadow: 0 0 30px rgba(255, 190, 60, .7), 0 4px 0 #2a1a02; }
.result.lost b { font-family: Nosifer, serif; font-weight: 400; color: var(--blood-bright); text-shadow: 0 0 30px rgba(255, 30, 30, .8); }
.result small { font-family: Cinzel, serif; color: var(--bone); letter-spacing: .15em; text-transform: uppercase; font-size: 13px; }

.stage { position: relative; z-index: 3; text-align: center; padding: 0 20px; animation: shake .45s .5s, stageOut .45s 3.5s forwards; }
.kicker { font-family: Cinzel, serif; letter-spacing: .35em; text-transform: uppercase; color: var(--gold); font-size: 13px; animation: fade .6s backwards; }
.title { margin: 6px 0 26px; display: flex; flex-direction: column; align-items: center; line-height: .95; animation: slam .75s .1s cubic-bezier(.2, 1.3, .4, 1) backwards; }
.title span { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(48px, 10vw, 118px); text-transform: uppercase; background: linear-gradient(180deg, #fff3c9 0%, #e2b64a 42%, #6d4a10 52%, #f0c95a 70%, #8a5d14 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 0 #2a0505) drop-shadow(0 0 26px rgba(220, 40, 30, .55)); }
.title small { font-family: Cinzel, serif; color: var(--blood-bright); font-size: clamp(16px, 2.4vw, 26px); letter-spacing: .5em; margin: 4px 0; text-transform: uppercase; }
.line { font-family: Cinzel, serif; font-size: clamp(16px, 2.2vw, 22px); color: var(--bone); margin: 10px 0; opacity: 0; animation: lineIn .6s forwards; text-shadow: 0 2px 10px #000; }
.l1 { animation-delay: .8s; }
.l2 { animation-delay: 1.3s; }
.l3 { animation-delay: 1.8s; font-family: Nosifer, Cinzel, serif; color: var(--blood-bright); font-size: clamp(15px, 2vw, 21px); letter-spacing: .04em; }
.realm { margin-top: 26px; display: inline-flex; flex-direction: column; align-items: center; gap: 4px; padding: 14px 30px; border: 1px solid rgba(201, 162, 39, .5); background: linear-gradient(180deg, rgba(40, 10, 10, .85), rgba(10, 4, 6, .92)); box-shadow: 0 0 30px rgba(180, 20, 20, .35), inset 0 0 18px rgba(0, 0, 0, .8); opacity: 0; animation: realm .6s 2.4s cubic-bezier(.2, 1.4, .4, 1) forwards; }
.realm .icon { font-size: 34px; filter: drop-shadow(0 0 10px rgba(255, 120, 40, .7)); }
.realm .name { font-family: Cinzel, serif; font-size: 22px; letter-spacing: .12em; text-transform: uppercase; color: var(--bone); }
.realm b { color: var(--gold-bright); }
.realm small { color: var(--muted); letter-spacing: .2em; text-transform: uppercase; font-size: 11px; }
.begin { position: absolute; z-index: 3; font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(64px, 15vw, 180px); text-transform: uppercase; color: var(--blood-bright); text-shadow: 0 0 40px rgba(255, 40, 30, .8), 0 6px 0 #3a0404, 0 0 90px rgba(255, 140, 40, .5); opacity: 0; animation: begin 1s 3.7s forwards; pointer-events: none; }
.begin::after { content: ''; position: absolute; left: 50%; top: 50%; width: 40px; height: 40px; border: 3px solid rgba(255, 180, 80, .8); border-radius: 50%; transform: translate(-50%, -50%) scale(0); animation: ring .8s 3.75s ease-out forwards; }
.skip { position: absolute; right: 24px; bottom: calc(9vh + 16px); z-index: 6; background: rgba(0, 0, 0, .5); border: 1px solid rgba(201, 162, 39, .4); color: var(--bone); font-size: 13px; padding: 8px 16px; }

@keyframes barTop { from { transform: translateY(-100%); } }
@keyframes barBottom { from { transform: translateY(100%); } }
@keyframes flash { 0% { opacity: 0; } 15% { opacity: .9; } 100% { opacity: 0; } }
@keyframes fade { from { opacity: 0; } }
@keyframes rise { from { opacity: 0; transform: translateY(30px) scale(.9); } }
@keyframes namesIn { from { opacity: 0; transform: scale(1.8); letter-spacing: .4em; } }
@keyframes qteIn { from { transform: translateX(-50%) scale(2.2); opacity: 0; } }
@keyframes shrink { to { transform: scaleX(0); } }
@keyframes alarm { 50% { opacity: .55; } }
@keyframes drain { to { stroke-dashoffset: 340; stroke: #ff3030; } }
@keyframes bob { to { transform: translateY(-4px) scale(1.06); } }
@keyframes mashPulse { to { transform: scale(1.06); box-shadow: 0 0 30px rgba(255, 60, 30, .8); } }
@keyframes callout { 0% { opacity: 0; transform: scale(2.4); } 20% { opacity: 1; transform: scale(1); } 70% { opacity: 1; } 100% { opacity: 0; transform: scale(1.1) translateY(-20px); } }
@keyframes slam { from { transform: scale(3.2); opacity: 0; filter: blur(12px); } to { transform: scale(1); opacity: 1; filter: blur(0); } }
@keyframes shake { 15%, 55% { transform: translate(-7px, 3px); } 35%, 75% { transform: translate(7px, -3px); } }
@keyframes lineIn { from { opacity: 0; transform: translateY(10px); letter-spacing: .3em; filter: blur(4px); } to { opacity: 1; transform: none; filter: blur(0); } }
@keyframes realm { from { opacity: 0; transform: scale(.7); } to { opacity: 1; transform: scale(1); } }
@keyframes stageOut { to { opacity: 0; transform: scale(1.12); filter: blur(6px); } }
@keyframes begin { 0% { opacity: 0; transform: scale(4); } 28% { opacity: 1; transform: scale(1); } 70% { opacity: 1; transform: scale(1.04); } 100% { opacity: 0; transform: scale(1.25); } }
@keyframes ring { to { transform: translate(-50%, -50%) scale(30); opacity: 0; } }
@keyframes out { to { opacity: 0; visibility: hidden; } }
@media (prefers-reduced-motion: reduce) { .stage { animation: stageOut .3s 3.5s forwards; } }
</style>
