<script setup>
const { api, signIn } = useAuth()
const { gate } = useGate()
const { toast } = useToast()
const form = reactive({ email: '', username: '', password: '', confirm: '' })
const error = ref('')
const busy = ref(false)

const checks = computed(() => [
  { ok: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email), text: 'Valid email' },
  { ok: /^[A-Za-z0-9_]{3,20}$/.test(form.username), text: 'Warrior name: 3–20 letters, numbers or _' },
  { ok: form.password.length >= 8, text: 'Password: at least 8 characters' },
  { ok: !!form.confirm && form.password === form.confirm, text: 'Passwords match' }
])
const ready = computed(() => checks.value.every((c) => c.ok))

async function submit() {
  error.value = ''
  if (!ready.value) {
    error.value = 'Please fix the items marked ✗.'
    return
  }
  busy.value = true
  try {
    const body = { email: form.email, username: form.username, password: form.password }
    const result = await api('/auth/register', { method: 'POST', body })
    signIn(result)
    gate('enter', result.user.username)
    toast(`The oath is sworn, ${result.user.username}. Your mark: ${result.user.player_id}`, 'success', 5000)
    await navigateTo('/')
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell title="Swear the Oath" subtitle="Every warrior receives a mark of their own" icon="ᛉ">
    <form class="stack" @submit.prevent="submit">
      <label>Email
        <input v-model="form.email" type="email" required autocomplete="email" autofocus />
      </label>
      <label>Warrior name
        <input v-model="form.username" required maxlength="20" autocomplete="username" />
      </label>
      <label>Password
        <PasswordInput v-model="form.password" autocomplete="new-password" :minlength="8" strength />
      </label>
      <label>Confirm password
        <PasswordInput v-model="form.confirm" autocomplete="new-password" />
      </label>
      <ul class="checks">
        <li v-for="c in checks" :key="c.text" :class="{ ok: c.ok }"><span>{{ c.ok ? '✓' : '○' }}</span>{{ c.text }}</li>
      </ul>
      <p v-if="error" class="error">{{ error }}</p>
      <button :disabled="busy || !ready">{{ busy ? 'Sealing the oath…' : 'Swear the oath' }}</button>
    </form>
    <p class="links-row">Already sworn? <NuxtLink to="/login">Enter the pit</NuxtLink></p>
  </AuthShell>
</template>

<style scoped>
.checks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--muted); }
.checks li { display: flex; gap: 8px; transition: color .2s; }
.checks li span { width: 14px; font-weight: 800; }
.checks li.ok { color: var(--green); }
.error { margin: 0; }
</style>
