<script setup>
const props = defineProps({
  name: { type: String, default: 'Challenger' },
  id: { type: String, default: '' },
  used: { type: Number, default: 0 },
  max: { type: Number, default: 20 },
  yes: { type: Number, default: 0 },
  status: { type: String, default: 'playing' }
})
const left = computed(() => props.max - props.used)
const life = computed(() => Math.max(0, (left.value / props.max) * 100))
const oracle = computed(() => (props.status === 'won' ? 0 : Math.max(8, 100 - props.yes * 11)))
</script>

<template>
  <div class="hud" :class="status">
    <div class="side p1">
      <div class="who">
        <Avatar :name="name" :seed="id" :size="36" />
        <span><b>{{ name }}</b><small>{{ id }}</small></span>
      </div>
      <div class="bar" role="meter" :aria-valuenow="left" aria-valuemin="0" :aria-valuemax="max" aria-label="Your questions left">
        <div class="lag" :style="{ width: life + '%' }" />
        <div class="fill" :style="{ width: life + '%' }" />
      </div>
    </div>

    <div class="medal" :class="{ low: left <= 5 && status === 'playing' }">
      <b>{{ left }}</b>
      <small>left</small>
    </div>

    <div class="side p2">
      <div class="who right">
        <span><b>The Oracle</b><small>Keeper of secrets</small></span>
        <Oracle3D mini class="face">👁</Oracle3D>
      </div>
      <div class="bar flip" role="meter" :aria-valuenow="oracle" aria-valuemin="0" aria-valuemax="100" aria-label="The Oracle's strength">
        <div class="lag" :style="{ width: oracle + '%' }" />
        <div class="fill" :style="{ width: oracle + '%' }" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.hud { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 16px; padding: 14px 18px; background: linear-gradient(180deg, rgba(20, 8, 10, .85), rgba(8, 4, 6, .85)); border: 1px solid rgba(201, 162, 39, .35); border-radius: 6px; box-shadow: 0 10px 30px rgba(0, 0, 0, .7), inset 0 1px 0 rgba(255, 220, 150, .08); backdrop-filter: blur(6px); }
.side { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.who { display: flex; align-items: center; gap: 10px; min-width: 0; }
.who.right { justify-content: flex-end; text-align: right; }
.who span { display: flex; flex-direction: column; min-width: 0; }
.who b { font-family: Cinzel, serif; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; color: var(--bone); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.who small { font-size: 11px; color: var(--muted); letter-spacing: .12em; text-transform: uppercase; font-family: ui-monospace, monospace; }
.face { width: 44px; height: 44px; display: grid; place-items: center; overflow: hidden; border-radius: 50%; background: radial-gradient(circle, #3a0a12, #0a0204); border: 1px solid rgba(201, 162, 39, .5); font-size: 18px; box-shadow: 0 0 14px rgba(255, 60, 20, .35); }
.bar { position: relative; height: 20px; background: linear-gradient(180deg, #3a0505, #1a0202); border: 2px solid #8a6a2a; box-shadow: 0 0 0 1px #000, inset 0 2px 6px rgba(0, 0, 0, .8); transform: skewX(-16deg); overflow: hidden; }
.bar.flip { transform: skewX(16deg); }
.lag, .fill { position: absolute; top: 0; bottom: 0; left: 0; }
.flip .lag, .flip .fill { left: auto; right: 0; }
.lag { background: linear-gradient(180deg, #fff, #ffb3a0); transition: width 1s .45s ease-in; }
.fill { background: linear-gradient(180deg, #ffe680 0%, #f2b705 45%, #c27c00 100%); transition: width .25s ease-out; box-shadow: inset 0 -3px 0 rgba(0, 0, 0, .25); }
.p2 .fill { background: linear-gradient(180deg, #d9a6ff 0%, #8e44c9 45%, #4c1a75 100%); }
.medal { width: 74px; height: 74px; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; background: radial-gradient(circle at 35% 30%, #3a2a24, #0c0708 70%); border: 3px solid #a07a2c; box-shadow: 0 0 0 2px #000, 0 0 22px rgba(201, 162, 39, .35), inset 0 0 14px #000; }
.medal b { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: 30px; line-height: 1; color: var(--gold-bright); text-shadow: 0 2px 0 #000; }
.medal small { font-size: 10px; letter-spacing: .25em; text-transform: uppercase; color: var(--muted); }
.medal.low { border-color: var(--blood-bright); animation: throb .9s ease-in-out infinite; }
.medal.low b { color: var(--blood-bright); }
.won .p2 .fill { width: 0 !important; }
@keyframes throb { 50% { transform: scale(1.08); box-shadow: 0 0 0 2px #000, 0 0 34px rgba(255, 30, 30, .7), inset 0 0 14px #000; } }
@keyframes stare { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(.1); } }
@media (max-width: 620px) {
  .hud { gap: 8px; padding: 10px; }
  .who small, .who :deep(.avatar), .face { display: none; }
  .medal { width: 58px; height: 58px; }
  .medal b { font-size: 22px; }
}
</style>
