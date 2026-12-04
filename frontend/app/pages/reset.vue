<script setup>
// Opened from the link in the reset email: choose a new password.
const { api } = useAuth()
const { toast } = useToast()
const route = useRoute()
const form = reactive({ password: '', confirm: '' })
const done = ref(false)
const error = ref('')
const busy = ref(false)
const resetToken = computed(() => String(route.query.token || ''))
const match = computed(() => !form.confirm || form.password === form.confirm)

async function submit() {
  error.value = ''
  if (form.password !== form.confirm) {
    error.value = 'The passwords do not match.'
    return
  }
  busy.value = true
  try {
    await api('/auth/reset', { method: 'POST', body: { token: resetToken.value, password: form.password } })
    done.value = true
    toast('Your new key is forged. Enter the pit.', 'success')
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell title="Forge a New Key" subtitle="Temper it well, warrior" icon="🔥">
    <div v-if="!resetToken" class="center">
      <p class="error">This page needs the link from your reset email.</p>
      <p class="muted small">You can also type the 6-digit code from that email on the Forgot password page.</p>
      <NuxtLink to="/forgot"><button>Go to Forgot password</button></NuxtLink>
    </div>
    <div v-else-if="done" class="center">
      <div class="big-icon">🗝</div>
      <h2>The key is forged</h2>
      <p class="muted">Your password has been changed. Log in with the new one.</p>
      <NuxtLink to="/login"><button>Enter the pit</button></NuxtLink>
    </div>
    <form v-else class="stack" @submit.prevent="submit">
      <label>New password
        <PasswordInput v-model="form.password" autocomplete="new-password" :minlength="8" strength />
      </label>
      <label>Confirm new password
        <PasswordInput v-model="form.confirm" autocomplete="new-password" />
        <small v-if="form.confirm" :class="match ? 'success' : 'error'">{{ match ? '✓ Passwords match' : '✗ Passwords do not match' }}</small>
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="error" class="small"><NuxtLink to="/forgot">Ask for a new reset email</NuxtLink></p>
      <button :disabled="busy || !match || form.password.length < 8">{{ busy ? 'Forging…' : 'Change my password' }}</button>
    </form>
    <p class="links-row"><NuxtLink to="/login">← Return to the pit</NuxtLink></p>
  </AuthShell>
</template>

<style scoped>
.center { text-align: center; }
.big-icon { font-size: 52px; animation: pop .5s cubic-bezier(.2, 1.6, .4, 1); }
.error { margin: 0; }
@keyframes pop { from { transform: scale(0); } to { transform: scale(1); } }
</style>
