<script setup>
const model = defineModel({ type: String, default: '' })
const props = defineProps({ autocomplete: { type: String, default: 'current-password' }, strength: Boolean, minlength: { type: Number, default: undefined } })
const show = ref(false)

const score = computed(() => {
  const p = model.value
  if (!p) return 0
  let s = 0
  if (p.length >= 8) s++
  if (p.length >= 12) s++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p)) s++
  return p.length < 8 ? Math.min(s, 1) : Math.min(s, 4)
})
const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
const colors = ['var(--red)', 'var(--red)', '#f08c00', '#2f9e44', '#2b8a3e']
</script>

<template>
  <span class="pw">
    <span class="row">
      <input v-model="model" :type="show ? 'text' : 'password'" :autocomplete="props.autocomplete" :minlength="props.minlength" required />
      <button type="button" class="eye" :aria-label="show ? 'Hide password' : 'Show password'" @click="show = !show">{{ show ? '🙈' : '👁️' }}</button>
    </span>
    <span v-if="props.strength && model" class="meter">
      <span class="bars"><span v-for="n in 4" :key="n" :style="{ background: n <= score ? colors[score] : 'var(--border)' }" /></span>
      <small :style="{ color: colors[score] }">{{ labels[score] }}</small>
    </span>
  </span>
</template>

<style scoped>
.pw { display: flex; flex-direction: column; gap: 6px; }
.row { position: relative; display: flex; }
.row input { flex: 1; padding-right: 44px; }
.eye { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); background: transparent; border-color: transparent; box-shadow: none; padding: 6px 8px; font-size: 16px; }
.eye:hover:not(:disabled) { background: var(--soft); filter: none; }
.meter { display: flex; align-items: center; gap: 10px; }
.bars { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; flex: 1; }
.bars span { height: 5px; border-radius: 4px; transition: background .25s; }
small { font-weight: 600; min-width: 64px; text-align: right; }
</style>
