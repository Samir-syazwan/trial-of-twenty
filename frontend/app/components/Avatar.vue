<script setup>
const props = defineProps({ name: { type: String, default: '' }, seed: { type: String, default: '' }, size: { type: [Number, String], default: 40 } })

const hue = computed(() => {
  let hash = 0
  for (const ch of props.seed || props.name) hash = (hash * 31 + ch.charCodeAt(0)) % 360
  return hash
})
const initials = computed(() => props.name.slice(0, 2).toUpperCase())
</script>

<template>
  <span
    class="avatar"
    :style="{ width: size + 'px', height: size + 'px', fontSize: size * 0.4 + 'px', background: `linear-gradient(135deg, hsl(${hue} 55% 32%), hsl(${(hue + 40) % 360} 60% 14%))` }"
    aria-hidden="true"
  >{{ initials }}</span>
</template>

<style scoped>
.avatar { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; color: var(--bone); font-family: Cinzel, serif; font-weight: 900; border: 2px solid rgba(201, 162, 39, .7); box-shadow: 0 0 10px rgba(0, 0, 0, .8); flex-shrink: 0; letter-spacing: .02em; }
</style>
