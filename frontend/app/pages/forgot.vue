<script setup>
// Forgot password: enter your email; the email has a reset link (opens /reset) and a 6-digit code
// that can be typed here instead, with the new password.
const { api } = useAuth()
const { toast } = useToast()
const { status: setup, loadSetup, openSetup } = useSetup()
const step = ref('email') // email -> code -> done
const email = ref('')
const code = ref('')
const form = reactive({ password: '', confirm: '' })
const error = ref('')
const busy = ref(false)
const minutes = ref(15)
const resendIn = ref(0)
let timer = null
const resetOff = computed(() => setup.value?.installed && !setup.value?.reset_enabled)
const devMode = computed(() => setup.value && !setup.value.reset_enabled)
const match = computed(() => !form.confirm || form.password === form.confirm)
const ready = computed(() => /^\d{6}$/.test(code.value) && form.password.length >= 8 && form.password === form.confirm)

onMounted(() => { if (!setup.value) loadSetup() })
onBeforeUnmount(() => clearInterval(timer))

function countdown() {
  resendIn.value = 30
  clearInterval(timer)
  timer = setInterval(() => { if (--resendIn.value <= 0) clearInterval(timer) }, 1000)
}

async function sendCode() {
  error.value = ''
  busy.value = true
  try {
    const r = await api('/auth/forgot', { method: 'POST', body: { email: email.value } })
    minutes.value = r.minutes || 15
    code.value = ''
    step.value = 'code'
    countdown()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

async function setPassword() {
  error.value = ''
  if (form.password !== form.confirm) {
    error.value = 'The passwords do not match.'
    return
  }
  busy.value = true
  try {
    await api('/auth/reset', { method: 'POST', body: { email: email.value, code: code.value.trim(), password: form.password } })
    step.value = 'done'
    toast('Your new key is forged. Enter the pit.', 'success')
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

function onlyDigits(e) { code.value = e.target.value.replace(/\D/g, '').slice(0, 6) }
</script>

<template>
  <AuthShell title="Lost Your Soul Key?" subtitle="A raven will carry a reset letter to you" icon="🗝">
    <div v-if="resetOff" class="center">
      <p class="error">Password reset is off on this computer.</p>
      <p class="muted">Whoever set up the game can turn it on: ⚙ Settings, add an email address and its app password, then
        <b>Test email</b>. The game sends reset codes from that address.</p>
      <button @click="openSetup">Open Settings</button>
    </div>
    <Transition v-else name="swap" mode="out-in">
      <form v-if="step === 'email'" key="email" class="stack" @submit.prevent="sendCode">
        <p class="muted small">Enter the email of your account. We will email you a reset link and a 6-digit code.</p>
        <label>Email
          <input v-model="email" type="email" required autocomplete="email" autofocus />
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button :disabled="busy">{{ busy ? 'Summoning the raven…' : 'Send the reset email' }}</button>
      </form>

      <form v-else-if="step === 'code'" key="code" class="stack" @submit.prevent="setPassword">
        <div class="mail">🐦‍⬛</div>
        <p class="muted small center">If <b>{{ email }}</b> has an account, a reset email is on its way (check the spam folder too).
          <b>Open the link in it</b>, or type its code below. Both work once, for {{ minutes }} minutes.</p>
        <p v-if="devMode" class="dev"><small>Development mode: no email is set up, so the link and the code are printed in the backend terminal.</small></p>
        <label>Code from the email
          <input :value="code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"
                 required autofocus @input="onlyDigits" />
        </label>
        <label>New password
          <PasswordInput v-model="form.password" autocomplete="new-password" :minlength="8" strength />
        </label>
        <label>Confirm new password
          <PasswordInput v-model="form.confirm" autocomplete="new-password" />
          <small v-if="form.confirm" :class="match ? 'success' : 'error'">{{ match ? '✓ Passwords match' : '✗ Passwords do not match' }}</small>
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button :disabled="busy || !ready">{{ busy ? 'Forging…' : 'Change my password' }}</button>
        <p class="links-row small">
          <a href="#" :class="{ off: resendIn > 0 || busy }" @click.prevent="resendIn > 0 || busy || sendCode()">
            {{ resendIn > 0 ? `Send again in ${resendIn}s` : 'Send the email again' }}</a>
          · <a href="#" @click.prevent="step = 'email'; error = ''">Use a different email</a>
        </p>
      </form>

      <div v-else key="done" class="center">
        <div class="big-icon">🗝</div>
        <h2>The key is forged</h2>
        <p class="muted">Your password has been changed. Log in with the new one.</p>
        <NuxtLink to="/login"><button>Enter the pit</button></NuxtLink>
      </div>
    </Transition>
    <p class="links-row"><NuxtLink to="/login">← Return to the pit</NuxtLink></p>
  </AuthShell>
</template>

<style scoped>
.center { text-align: center; }
.mail { font-size: 44px; text-align: center; animation: drop .6s cubic-bezier(.2, 1.6, .4, 1); }
.dev { margin: 0; background: rgba(0, 0, 0, .4); border: 1px dashed var(--border); padding: 8px; }
.code { font-size: 26px; letter-spacing: .5em; text-align: center; font-family: ui-monospace, monospace; }
.error { margin: 0; }
.off { opacity: .5; cursor: default; }
.big-icon { font-size: 52px; animation: pop .5s cubic-bezier(.2, 1.6, .4, 1); }
.swap-enter-active, .swap-leave-active { transition: all .25s; }
.swap-enter-from { opacity: 0; transform: scale(.95); }
.swap-leave-to { opacity: 0; }
@keyframes drop { from { transform: translateY(-40px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes pop { from { transform: scale(0); } to { transform: scale(1); } }
</style>
