<script setup>
const { api, signIn } = useAuth()
const { gate } = useGate()
const { toast } = useToast()
const { status: setup, openSetup } = useSetup()
const resetOff = computed(() => setup.value?.installed && !setup.value?.reset_enabled)
const form = reactive({ login: '', password: '' })
const error = ref('')
const busy = ref(false)

async function submit() {
  error.value = ''
  busy.value = true
  try {
    const result = await api('/auth/login', { method: 'POST', body: form })
    signIn(result)
    gate('enter', result.user.username)
    toast(`The arena welcomes you back, ${result.user.username}.`, 'success')
    await navigateTo('/')
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell title="Enter the Pit" subtitle="The Oracle remembers your name" icon="⚔">
    <form class="stack" @submit.prevent="submit">
      <label>Email or username
        <input v-model="form.login" required autocomplete="username" autofocus />
      </label>
      <label>
        <span class="row">Password <NuxtLink v-if="!resetOff" to="/forgot" class="small">Lost your key?</NuxtLink></span>
        <PasswordInput v-model="form.password" />
      </label>
      <Transition name="shake-in"><p v-if="error" class="error">{{ error }}</p></Transition>
      <button :disabled="busy">{{ busy ? 'Opening the gates…' : 'Enter' }}</button>
    </form>
    <p v-if="resetOff" class="muted small center">Password reset is off. <a href="#" @click.prevent="openSetup">Add an email in Settings</a> to turn it on.</p>
    <p class="links-row">No warrior yet? <NuxtLink to="/register">Swear the oath</NuxtLink></p>
  </AuthShell>
</template>

<style scoped>
.row { display: flex; justify-content: space-between; }
.small { font-size: 12px; font-weight: 400; font-family: Georgia, serif; letter-spacing: 0; }
.error { margin: 0; }
.center { text-align: center; margin: 12px 0 0; }
.shake-in-enter-active { animation: shake .4s; }
@keyframes shake { 20%, 60% { transform: translateX(-6px); } 40%, 80% { transform: translateX(6px); } }
</style>
