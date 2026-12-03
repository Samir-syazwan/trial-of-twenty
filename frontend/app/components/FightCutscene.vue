<script setup>
// A short, random, camera-driven fight that ends in a knockout.
// winner: 'me' (your champion wins) or 'foe' (the Oracle's champion wins).
const props = defineProps({ winner: { type: String, default: 'me' }, dim: Boolean })
const emit = defineEmits(['finale', 'done'])
const { play, champion } = useSettings()

const canvas = ref(null)
let view = null
let duel = null
let raf = 0
let last = 0
let w = 0
let h = 0
let alive = true

function resize() {
  w = window.innerWidth
  h = window.innerHeight
  duel.layout({ ground: h * 0.8, height: Math.min(h * 0.38, w * 0.3), minX: w * 0.1, maxX: w * 0.9, startA: w * 0.3, startB: w * 0.7 })
  view.resize(w, h)
}

function loop(now) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
  last = now
  duel.update(dt)
  view.render()
  raf = requestAnimationFrame(loop)
}

onMounted(async () => {
  const meIsA = champion.value === 'fire'
  let finaled = false
  duel = createDuel({
    manual: true,
    camera: true,
    center: true,
    floor: true,
    steady: true,
    onSwing: () => play('whoosh'),
    onImpact: (kind) => play(kind === 'ko' ? 'ko' : kind === 'block' ? 'clash' : 'hit'),
    onClash: () => play('thunder'),
    onKO: () => {
      if (finaled) return
      finaled = true
      emit('finale')
    }
  })
  view = createDuelView(canvas.value, duel, { stage: true, center: true })
  resize()
  window.addEventListener('resize', resize)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    duel.update(0)
    view.render()
    emit('finale')
    emit('done')
    return
  }
  raf = requestAnimationFrame(loop)
  const winnerIsA = props.winner === 'me' ? meIsA : !meIsA
  await duel.cutscene(winnerIsA)
  if (!finaled) emit('finale')
  if (alive) emit('done')
})

onBeforeUnmount(() => {
  view?.dispose()
  alive = false
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
})
</script>

<template>
  <canvas ref="canvas" class="cutscene" :class="{ dim }" aria-hidden="true" />
</template>

<style scoped>
.cutscene { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; transition: opacity .8s, filter .8s; }
.cutscene.dim { opacity: .3; filter: blur(2px) saturate(.7); }
</style>
