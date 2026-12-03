<script setup>
defineProps({ answer: { type: String, default: '' }, used: { type: Number, default: 20 } })
const emit = defineEmits(['retry', 'close'])
const { effects, play } = useSettings()
const ready = ref(false)
let fallback = null
let soonTimer = null
function reveal() {
  if (ready.value) return
  ready.value = true
  clearTimeout(fallback)
  clearTimeout(soonTimer)
  play('death')
  window.dispatchEvent(new Event('tq:death'))
}
function soon() {
  soonTimer = setTimeout(reveal, 750)
}
onMounted(() => { fallback = setTimeout(reveal, 7000) })
onBeforeUnmount(() => { clearTimeout(fallback); clearTimeout(soonTimer) })

const CRACKS = [
  'M50 48 L44 40 L46 31 L38 20 L40 6',
  'M46 31 L53 24 L51 12',
  'M50 48 L58 42 L66 44 L74 36 L90 33',
  'M66 44 L70 53 L82 54',
  'M50 48 L55 57 L52 67 L60 79 L57 96',
  'M50 48 L41 53 L31 51 L21 60 L5 62',
  'M31 51 L27 41 L16 38',
  'M50 48 L47 61 L38 71 L33 90',
  'M50 48 L61 51 L71 61 L85 65 L97 76'
]
const drips = Array.from({ length: 18 }, (_, i) => ({
  left: i * 5.6 + Math.random() * 3,
  width: 5 + Math.random() * 13,
  height: 14 + Math.random() * 46,
  delay: 0.3 + Math.random() * 1.3,
  dur: 1.8 + Math.random() * 1.6
}))
</script>

<template>
  <div class="overlay death" :class="{ fx: effects && ready, ready }" role="dialog" aria-label="You lost the trial">
    <FightCutscene winner="foe" :dim="ready" @finale="soon" />
    <button v-if="!ready" class="cut-skip" @click="reveal">Skip ▸</button>
    <template v-if="ready">
    <div class="redflash" />
    <svg class="cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path v-for="(d, i) in CRACKS" :key="i" :d="d" pathLength="100" :style="{ animationDelay: 0.22 + i * 0.05 + 's' }" />
    </svg>
    <div class="drips" aria-hidden="true">
      <span v-for="(d, i) in drips" :key="i" :style="{ left: d.left + '%', width: d.width + 'px', '--h': d.height + 'vh', animationDelay: d.delay + 's', animationDuration: d.dur + 's' }"><i /></span>
    </div>
    <div class="content">
      <div class="skull">💀</div>
      <h1 class="forfeit" data-text="Your soul is forfeit">Your soul is forfeit</h1>
      <p class="sub">The twentieth heartbeat has fallen silent.</p>
      <div class="reveal">
        <small>The secret was</small>
        <b>{{ answer }}</b>
      </div>
      <div class="actions">
        <button class="big" @click="emit('retry')">⚔ Rise again</button>
        <div class="row">
          <NuxtLink to="/leaderboard">Hall of Champions</NuxtLink>
          <button class="ghost" @click="emit('close')">View the trial</button>
        </div>
      </div>
    </div>
    </template>
  </div>
</template>

<style scoped>
.cut-skip { position: absolute; right: 24px; bottom: 24px; z-index: 3; background: rgba(0, 0, 0, .55); border: 1px solid rgba(201, 162, 39, .4); color: var(--bone); font-size: 13px; padding: 8px 16px; }
.death { position: fixed; inset: 0; z-index: 85; display: grid; place-items: center; overflow: hidden; background: radial-gradient(ellipse at center, rgba(50, 0, 4, .88), rgba(0, 0, 0, .97) 75%); backdrop-filter: blur(5px) grayscale(.6); -webkit-backdrop-filter: blur(5px) grayscale(.6); animation: fadeIn .5s backwards; }
.death.fx { animation: fadeIn .5s backwards, quake .6s .15s; }
.redflash { position: absolute; inset: 0; background: #c00010; opacity: 0; animation: redflash .9s; pointer-events: none; }
.cracks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.cracks path { fill: none; stroke: rgba(255, 225, 220, .6); stroke-width: .28; stroke-linejoin: bevel; stroke-dasharray: 100; stroke-dashoffset: 100; animation: crack .5s ease-out forwards; filter: drop-shadow(0 0 3px rgba(255, 60, 60, .8)); }
.drips { position: absolute; top: 0; left: 0; right: 0; height: 100%; pointer-events: none; }
.drips span { position: absolute; top: 0; height: var(--h); background: linear-gradient(180deg, #4a0006, #9a0a12 70%, #c0101a); border-radius: 0 0 50% 50% / 0 0 30% 30%; transform-origin: top; transform: scaleY(0); animation-name: drip; animation-timing-function: cubic-bezier(.3, .1, .3, 1); animation-fill-mode: forwards; box-shadow: inset -2px 0 3px rgba(255, 255, 255, .15); }
.drips span i { position: absolute; bottom: -4px; left: 50%; width: 120%; aspect-ratio: 1; transform: translateX(-50%); border-radius: 50%; background: #b00e18; }
.content { position: relative; text-align: center; padding: 20px; max-width: 640px; }
.skull { font-size: 84px; filter: drop-shadow(0 0 22px rgba(255, 30, 30, .7)) grayscale(.2); opacity: 0; animation: rise .8s 1s cubic-bezier(.2, 1.4, .4, 1) forwards, pulse 2.4s 1.8s ease-in-out infinite; }
.forfeit { position: relative; font-family: Nosifer, Cinzel, serif; font-weight: 400; font-size: clamp(30px, 6vw, 64px); line-height: 1.15; color: #e0141e; text-transform: uppercase; margin: 8px 0; text-shadow: 0 0 24px rgba(255, 0, 0, .55), 0 4px 0 #2a0000; opacity: 0; animation: slam .7s 1.25s cubic-bezier(.2, 1.4, .4, 1) forwards; }
.forfeit::before, .forfeit::after { content: attr(data-text); position: absolute; inset: 0; pointer-events: none; }
.forfeit::before { color: #fff; opacity: .35; clip-path: inset(10% 0 70% 0); animation: glitch 2.2s 2s infinite steps(1); }
.forfeit::after { color: #ff3b3b; opacity: .55; clip-path: inset(60% 0 15% 0); animation: glitch 1.7s 2.2s infinite reverse steps(1); }
.sub { font-family: Cinzel, serif; color: var(--muted); letter-spacing: .08em; opacity: 0; animation: fade .6s 2s forwards; }
.reveal { display: inline-flex; flex-direction: column; gap: 4px; margin: 18px 0 26px; padding: 14px 34px; border: 1px solid rgba(201, 162, 39, .5); background: rgba(0, 0, 0, .55); opacity: 0; animation: rise .6s 2.4s forwards; }
.reveal small { font-family: Cinzel, serif; letter-spacing: .3em; text-transform: uppercase; color: var(--muted); font-size: 12px; }
.reveal b { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: 34px; text-transform: uppercase; color: var(--gold-bright); text-shadow: 0 0 18px rgba(255, 190, 60, .45); }
.actions { display: flex; flex-direction: column; align-items: center; gap: 12px; opacity: 0; animation: fade .6s 3s forwards; }
.row { display: flex; gap: 14px; align-items: center; }
.row a { font-family: Cinzel, serif; color: var(--gold); text-decoration: none; }
@keyframes fadeIn { from { opacity: 0; } }
@keyframes redflash { 0% { opacity: 0; } 15% { opacity: .75; } 100% { opacity: 0; } }
@keyframes quake { 10%, 50%, 90% { transform: translate(-12px, 6px); } 30%, 70% { transform: translate(12px, -6px); } }
@keyframes crack { to { stroke-dashoffset: 0; } }
@keyframes drip { to { transform: scaleY(1); } }
@keyframes rise { from { opacity: 0; transform: translateY(30px) scale(.8); } to { opacity: 1; transform: none; } }
@keyframes pulse { 50% { transform: scale(1.06); filter: drop-shadow(0 0 34px rgba(255, 30, 30, .9)); } }
@keyframes slam { from { opacity: 0; transform: scale(2.4); filter: blur(8px); } to { opacity: 1; transform: none; filter: blur(0); } }
@keyframes fade { to { opacity: 1; } }
@keyframes glitch { 0% { transform: translate(0); } 20% { transform: translate(-3px, 1px); } 40% { transform: translate(3px, -1px); } 60% { transform: translate(-2px, 0); } 80% { transform: translate(2px, 1px); } }
</style>
