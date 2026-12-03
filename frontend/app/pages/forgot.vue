<script setup>
const { api } = useAuth()
const email = ref('')
const sent = ref(false)
const error = ref('')
const busy = ref(false)

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await api('/auth/forgot', { method: 'POST', body: { email: email.value } })
    sent.value = true
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthShell title="Lost Your Soul Key?" subtitle="A raven will carry a new one to you" icon="🗝">
    <Transition name="swap" mode="out-in">
      <div v-if="sent" key="sent" class="sent">
        <div class="mail">🐦‍⬛</div>
        <h2>The raven has flown</h2>
        <p class="muted">If <b>{{ email }}</b> has an account, a reset link is on its way. It works once and expires in 15 minutes.</p>
        <p class="dev"><small>Development mode: the link is printed in the backend terminal.</small></p>
        <button class="ghost" @click="sent = false">Use a different email</button>
      </div>
      <form v-else key="form" class="stack" @submit.prevent="submit">
        <label>Email
          <input v-model="email" type="email" required autocomplete="email" autofocus />
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button :disabled="busy">{{ busy ? 'Summoning the raven…' : 'Send the raven' }}</button>
      </form>
    </Transition>
    <p class="links-row"><NuxtLink to="/login">← Return to the pit</NuxtLink></p>
  </AuthShell>
</template>

<style scoped>
.sent { text-align: center; }
.mail { font-size: 56px; animation: drop .6s cubic-bezier(.2, 1.6, .4, 1); }
.dev { background: rgba(0, 0, 0, .4); border: 1px dashed var(--border); padding: 8px; }
.error { margin: 0; }
.swap-enter-active, .swap-leave-active { transition: all .25s; }
.swap-enter-from { opacity: 0; transform: scale(.95); }
.swap-leave-to { opacity: 0; }
@keyframes drop { from { transform: translateY(-40px); opacity: 0; } to { transform: none; opacity: 1; } }
</style>
