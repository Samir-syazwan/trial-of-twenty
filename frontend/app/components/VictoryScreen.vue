<script setup>
const props = defineProps({ answer: { type: String, default: '' }, used: { type: Number, default: 1 } })
const emit = defineEmits(['again', 'close'])
const { play } = useSettings()
const ready = ref(false)
let fallback = null
let soonTimer = null
function reveal() {
  if (ready.value) return
  ready.value = true
  clearTimeout(fallback)
  clearTimeout(soonTimer)
  play('victory')
  window.dispatchEvent(new Event('tq:celebrate'))
}
function soon() {
  soonTimer = setTimeout(reveal, 750)
}
onMounted(() => { fallback = setTimeout(reveal, 7000) })
onBeforeUnmount(() => { clearTimeout(fallback); clearTimeout(soonTimer) })
const rank = computed(() => props.used <= 5 ? 'Legendary' : props.used <= 10 ? 'Ruthless' : props.used <= 15 ? 'Cunning' : 'Survivor')
</script>

<template>
  <div class="overlay victory" role="dialog" aria-label="You won the trial" @click.self="ready && emit('close')">
    <FightCutscene winner="me" :dim="ready" @finale="soon" />
    <button v-if="!ready" class="cut-skip" @click="reveal">Skip ▸</button>
    <div v-if="ready" class="rays" aria-hidden="true" />
    <div v-if="ready" class="content">
      <div class="trophy">🏆</div>
      <h1 class="title">Victory</h1>
      <p class="sub">The Oracle kneels before you.</p>
      <div class="rank">
        <small>Rank earned</small>
        <b>{{ rank }}</b>
      </div>
      <p class="detail">You named <b>{{ answer }}</b> in {{ used }} {{ used === 1 ? 'question' : 'questions' }}.</p>
      <div class="actions">
        <button class="big" @click="emit('again')">⚔ Fight again</button>
        <div class="row">
          <NuxtLink to="/leaderboard">Hall of Champions</NuxtLink>
          <button class="ghost" @click="emit('close')">View the trial</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cut-skip { position: absolute; right: 24px; bottom: 24px; z-index: 3; background: rgba(0, 0, 0, .55); border: 1px solid rgba(201, 162, 39, .4); color: var(--bone); font-size: 13px; padding: 8px 16px; }
.victory { position: fixed; inset: 0; z-index: 85; display: grid; place-items: center; overflow: hidden; background: radial-gradient(ellipse at center, rgba(60, 40, 5, .82), rgba(0, 0, 0, .95) 75%); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); animation: fadeIn .4s backwards; }
.rays { position: absolute; left: 50%; top: 45%; width: 180vmax; height: 180vmax; transform: translate(-50%, -50%); background: repeating-conic-gradient(from 0deg, rgba(255, 200, 80, .16) 0deg 6deg, transparent 6deg 18deg); mask: radial-gradient(circle, #000 0%, transparent 55%); -webkit-mask: radial-gradient(circle, #000 0%, transparent 55%); animation: spin 30s linear infinite, fadeIn 1s backwards; pointer-events: none; }
.content { position: relative; text-align: center; padding: 20px; }
.trophy { font-size: 80px; filter: drop-shadow(0 0 30px rgba(255, 200, 60, .8)); animation: drop .8s cubic-bezier(.2, 1.5, .4, 1) backwards, float 2.6s 1s ease-in-out infinite; }
.title { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: clamp(56px, 11vw, 120px); line-height: 1; margin: 6px 0; text-transform: uppercase; background: linear-gradient(180deg, #fff6d2 0%, #f2c650 40%, #7a5410 52%, #ffd972 70%, #a8741a 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 0 #2a1a02) drop-shadow(0 0 30px rgba(255, 190, 60, .6)); animation: slam .8s .2s cubic-bezier(.2, 1.3, .4, 1) backwards; }
.sub { font-family: Cinzel, serif; color: var(--bone); letter-spacing: .1em; animation: fade .6s .8s backwards; }
.rank { display: inline-flex; flex-direction: column; margin: 14px 0; padding: 10px 30px; border: 1px solid rgba(255, 210, 100, .6); background: rgba(30, 20, 0, .6); box-shadow: 0 0 24px rgba(255, 190, 60, .3); animation: pop .6s 1.1s cubic-bezier(.2, 1.6, .4, 1) backwards; }
.rank small { font-family: Cinzel, serif; letter-spacing: .3em; text-transform: uppercase; font-size: 11px; color: var(--muted); }
.rank b { font-family: 'Cinzel Decorative', serif; font-size: 30px; color: var(--gold-bright); text-transform: uppercase; }
.detail { color: var(--bone); animation: fade .6s 1.4s backwards; }
.detail b { color: var(--gold-bright); text-transform: capitalize; }
.actions { display: flex; flex-direction: column; align-items: center; gap: 12px; margin-top: 18px; animation: fade .6s 1.7s backwards; }
.row { display: flex; gap: 14px; align-items: center; }
.row a { font-family: Cinzel, serif; color: var(--gold); text-decoration: none; }
@keyframes fadeIn { from { opacity: 0; } }
@keyframes fade { from { opacity: 0; transform: translateY(8px); } }
@keyframes spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes drop { from { opacity: 0; transform: translateY(-80px) scale(.5); } }
@keyframes float { 50% { transform: translateY(-10px); } }
@keyframes slam { from { opacity: 0; transform: scale(2.6); filter: blur(10px); } }
@keyframes pop { from { opacity: 0; transform: scale(.4); } }
</style>
