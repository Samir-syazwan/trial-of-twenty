<script setup>
// kind 'enter' (login / register): your champion wins a quick bout.
// kind 'leave' (logout): a quick clash, then both elements collide.
const props = defineProps({ kind: { type: String, default: 'enter' }, name: { type: String, default: '' } })
const emit = defineEmits(['done'])
const { play, champion } = useSettings()

const canvas = ref(null)
const out = ref(false)
const boom = ref(0)
let view = null
let duel = null
let raf = 0
let last = 0
let w = 0
let h = 0
let ended = false
const timers = []

const pick = (list) => list[Math.floor(Math.random() * list.length)]
const sleep = (ms) => new Promise((r) => timers.push(setTimeout(r, ms)))

function end() {
  if (ended) return
  ended = true
  out.value = true
  timers.push(setTimeout(() => emit('done'), 450))
}

function resize() {
  w = window.innerWidth
  h = window.innerHeight
  duel.layout({ ground: h * 0.78, height: Math.min(h * 0.36, w * 0.28), minX: w * 0.12, maxX: w * 0.88, startA: w * 0.3, startB: w * 0.7 })
  view.resize(w, h)
}

function loop(now) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
  last = now
  duel.update(dt)
  view.render()
  raf = requestAnimationFrame(loop)
}

async function script() {
  const me = champion.value === 'fire'
  const foe = !me
  const near = (m) => duel.run(duel.approach(duel.moves[m].d, 0.09, 32))
  const t = pick(['slash', 'thrust', 'kick'])
  await near(t)
  if (props.kind === 'enter') {
    duel.zoomTo(1.25, 2.5)
    await duel.run(duel.strike(foe, t, 'block'))
    for (const beat of duel.finisher(me, pick(['slash', 'thrust', 'kick', 'jump']))) await duel.run(beat)
    await sleep(900)
  } else {
    duel.zoomTo(0.9, 2.5)
    await duel.run(duel.strike(me, t, 'block'))
    await duel.run(duel.approach(360, 0.09, 34))
    await duel.run(duel.cast(true))
    await sleep(500)
  }
  end()
}

function onKey(e) {
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') end()
}

onMounted(() => {
  duel = createDuel({
    manual: true,
    camera: true,
    center: true,
    floor: true,
    steady: true,
    speed: 1.25,
    shotSpeed: 700,
    onSwing: () => play('whoosh'),
    onImpact: (kind) => play(kind === 'ko' ? 'ko' : kind === 'block' ? 'clash' : 'hit'),
    onClash: () => play('thunder'),
    onKO: () => boom.value++
  })
  duel.zoomTo(1, 3)
  view = createDuelView(canvas.value, duel, { stage: true, center: true })
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKey)
  play(props.kind === 'enter' ? 'fight' : 'gong')
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    duel.update(0)
    view.render()
    timers.push(setTimeout(end, 1200))
    return
  }
  raf = requestAnimationFrame(loop)
  timers.push(setTimeout(end, 7000)) // safety net
  script()
})

onBeforeUnmount(() => {
  view?.dispose()
  ended = true
  timers.forEach(clearTimeout)
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="gate" :class="[kind, { out }]" role="dialog" :aria-label="kind === 'enter' ? 'Entering the arena' : 'Leaving the arena'" @click="end">
    <canvas ref="canvas" aria-hidden="true" />
    <div class="bar top" />
    <div class="bar bottom" />
    <div v-if="boom" :key="boom" class="flash" />
    <div class="caption">
      <small>{{ kind === 'enter' ? 'The gates open' : 'The gates close' }}</small>
      <b>{{ kind === 'enter' ? (name ? 'Welcome, ' + name : 'Enter the arena') : 'Until we meet again' }}</b>
    </div>
    <span class="skip">Click or press Enter to skip</span>
  </div>
</template>

<style scoped>
.gate { position: fixed; inset: 0; z-index: 95; overflow: hidden; cursor: pointer; background: radial-gradient(ellipse at 50% 70%, #2a0508, #000 72%); animation: in .35s ease-out; transition: opacity .45s; }
.gate.out { opacity: 0; pointer-events: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.bar { position: absolute; left: 0; right: 0; height: 9vh; background: #000; }
.bar.top { top: 0; animation: barTop .5s ease-out backwards; }
.bar.bottom { bottom: 0; animation: barBottom .5s ease-out backwards; }
.flash { position: absolute; inset: 0; background: #fff; opacity: 0; animation: flash .6s; pointer-events: none; }
.caption { position: absolute; top: calc(9vh + 26px); left: 0; right: 0; text-align: center; display: flex; flex-direction: column; gap: 6px; pointer-events: none; animation: slam .7s .15s cubic-bezier(.2, 1.3, .4, 1) backwards; }
.caption small { font-family: Cinzel, serif; letter-spacing: .4em; text-transform: uppercase; font-size: 12px; color: var(--gold); }
.caption b { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(26px, 5vw, 56px); text-transform: uppercase; color: var(--gold-bright); text-shadow: 0 0 30px rgba(255, 170, 60, .7), 0 4px 0 #2a1a02; }
.leave .caption b { color: #d9d2c4; text-shadow: 0 0 30px rgba(120, 180, 255, .5), 0 4px 0 #0a0a14; }
.skip { position: absolute; right: 24px; bottom: calc(9vh + 14px); font-size: 11px; letter-spacing: .2em; text-transform: uppercase; color: var(--muted); }
@keyframes in { from { opacity: 0; } }
@keyframes barTop { from { transform: translateY(-100%); } }
@keyframes barBottom { from { transform: translateY(100%); } }
@keyframes flash { 0% { opacity: 0; } 15% { opacity: .85; } 100% { opacity: 0; } }
@keyframes slam { from { transform: scale(2.6); opacity: 0; filter: blur(10px); } }
</style>
