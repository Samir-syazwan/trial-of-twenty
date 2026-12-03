<script setup>
const { toasts, dismiss } = useToast()
const icons = { info: '🕯', success: '⚔', error: '💀' }
</script>

<template>
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" class="toast" :class="t.type" @click="dismiss(t.id)">
        <span>{{ icons[t.type] }}</span>
        <span>{{ t.text }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts { position: fixed; right: 18px; bottom: 18px; display: flex; flex-direction: column; gap: 10px; z-index: 100; max-width: min(360px, calc(100vw - 36px)); }
.toast { display: flex; gap: 10px; align-items: flex-start; padding: 12px 16px; border-radius: 3px; background: linear-gradient(180deg, #1e1011, #0c0607); color: var(--text); box-shadow: 0 10px 30px rgba(0,0,0,.8); border: 1px solid var(--border); border-left: 4px solid var(--gold); cursor: pointer; font-size: 14px; }
.toast.success { border-left-color: var(--green); }
.toast.error { border-left-color: var(--red); }
.toast-enter-active, .toast-leave-active { transition: all .3s ease; }
.toast-enter-from { opacity: 0; transform: translateX(40px); }
.toast-leave-to { opacity: 0; transform: translateY(10px); }
</style>
