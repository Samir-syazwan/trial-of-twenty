<script setup>
const { status, open, closeSetup } = useSetup()

const form = reactive({ api_key: '', model: '', email: '', app_password: '', smtp_host: '', smtp_port: '' })
const showKey = ref(false)
const advanced = ref(false)
const otherServer = ref(false)
const keyNote = ref({ kind: '', text: '' })
const mailNote = ref({ kind: '', text: '' })
const error = ref('')
const busy = ref('')

const KNOWN = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'yahoo.com', 'ymail.com']
const domain = computed(() => form.email.split('@')[1]?.toLowerCase().trim() || '')
const known = computed(() => KNOWN.includes(domain.value))
const providerHint = computed(() => {
  if (!domain.value) return ''
  if (domain.value.includes('gmail') || domain.value === 'googlemail.com') return 'Gmail: turn on 2-Step Verification, then create an app password at myaccount.google.com/apppasswords.'
  if (['outlook.com', 'hotmail.com', 'live.com', 'msn.com'].includes(domain.value)) return 'Outlook / Hotmail: create an app password under Security > Advanced security options.'
  if (domain.value.includes('yahoo') || domain.value === 'ymail.com') return 'Yahoo: create an app password under Account security > Generate app password.'
  return 'Other provider: enter its SMTP server and port below.'
})
const firstRun = computed(() => !status.value?.configured)
// A new key must pass Test key before it can be saved. Keeping the saved key needs no test.
const keyTested = ref(false)
const needsTest = computed(() => firstRun.value || !!form.api_key.trim())
const canSave = computed(() => !needsTest.value || keyTested.value)
watch(() => [form.api_key, form.model], () => { keyTested.value = false })

watch(open, (value) => {
  if (!value) return
  const s = status.value || {}
  Object.assign(form, { api_key: '', model: s.model || '', email: s.email || '', app_password: '', smtp_host: s.smtp_host || '', smtp_port: s.smtp_port || '' })
  otherServer.value = !!s.smtp_host
  keyNote.value = { kind: '', text: '' }
  mailNote.value = { kind: '', text: '' }
  error.value = ''
}, { immediate: true })

watch(() => form.email, () => { if (domain.value && !known.value) otherServer.value = true })

async function call(path, body) {
  try {
    return { ok: true, data: await $fetch(`/api/setup/${path}`, { method: 'POST', body }) }
  } catch (e) {
    return { ok: false, text: e.data?.detail || 'Could not reach the game server.' }
  }
}

async function testKey() {
  busy.value = 'key'
  const r = await call('test-key', { api_key: form.api_key, model: form.model })
  keyNote.value = r.ok ? { kind: 'success', text: r.data.message } : { kind: 'error', text: r.text }
  keyTested.value = r.ok
  busy.value = ''
}

async function testEmail() {
  busy.value = 'mail'
  const r = await call('test-email', { email: form.email, app_password: form.app_password, smtp_host: otherServer.value ? form.smtp_host : '', smtp_port: otherServer.value ? form.smtp_port : '' })
  mailNote.value = r.ok ? { kind: 'success', text: r.data.message } : { kind: 'error', text: r.text }
  busy.value = ''
}

async function save(skipEmail) {
  error.value = ''
  if (firstRun.value && !form.api_key.trim()) { error.value = 'Paste your OpenAI API key to play.'; return }
  if (!canSave.value) { error.value = 'Press Test key first.'; return }
  busy.value = 'save'
  const r = await call('save', {
    ...form,
    smtp_host: otherServer.value ? form.smtp_host : '',
    smtp_port: otherServer.value ? form.smtp_port : '',
    skip_email: skipEmail || !form.email.trim()
  })
  busy.value = ''
  if (!r.ok) { error.value = r.text; return }
  status.value = r.data
  open.value = false
}

function onKey(e) { if (e.key === 'Escape') closeSetup() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div v-if="open" class="backdrop" role="dialog" aria-modal="true" aria-labelledby="setup-title">
    <form class="card dialog stack" @submit.prevent="save(false)">
      <header>
        <h2 id="setup-title">{{ firstRun ? 'Before the trial begins' : 'Settings' }}</h2>
        <p class="muted small">The Oracle speaks through OpenAI. Your key stays on this computer, in your own settings file.</p>
      </header>

      <section class="stack">
        <label>
          <span class="row">OpenAI API key <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener" class="small">Where do I get a key?</a></span>
          <div class="with-btn">
            <input v-model="form.api_key" :type="showKey ? 'text' : 'password'" autocomplete="off" spellcheck="false"
                   :placeholder="status?.key_hint ? `Saved key ${status.key_hint} (leave empty to keep)` : 'sk-...'" />
            <button type="button" class="ghost" :aria-label="showKey ? 'Hide key' : 'Show key'" @click="showKey = !showKey">{{ showKey ? '🙈' : '👁' }}</button>
          </div>
        </label>
        <div class="actions">
          <button type="button" :disabled="busy === 'key'" @click="testKey">{{ busy === 'key' ? 'Testing…' : 'Test key' }}</button>
          <span v-if="keyNote.text" :class="keyNote.kind">{{ keyNote.text }}</span>
        </div>
        <button type="button" class="ghost link" @click="advanced = !advanced">{{ advanced ? '▾' : '▸' }} Advanced</button>
        <label v-if="advanced">Model
          <input v-model="form.model" placeholder="gpt-4o-mini" spellcheck="false" />
        </label>
      </section>

      <section class="stack optional">
        <h3>Password reset email <span class="muted small">(optional)</span></h3>
        <p class="muted small">Add an email and an app password so "Forgot password" can send reset links. This is an <em>app password</em> from your email provider, not your normal email password.</p>
        <p class="muted small">Without email, a forgotten password cannot be recovered.</p>
        <label>Email address
          <input v-model="form.email" type="email" autocomplete="off" placeholder="you@gmail.com" />
        </label>
        <p v-if="providerHint" class="hint small">{{ providerHint }}</p>
        <label>App password
          <input v-model="form.app_password" type="password" autocomplete="off"
                 :placeholder="status?.reset_enabled ? 'Saved (leave empty to keep)' : 'xxxx xxxx xxxx xxxx'" />
        </label>
        <button v-if="known" type="button" class="ghost link" @click="otherServer = !otherServer">{{ otherServer ? '▾' : '▸' }} Other provider</button>
        <div v-if="otherServer" class="two">
          <label>SMTP server <input v-model="form.smtp_host" placeholder="smtp.example.com" /></label>
          <label>Port <input v-model="form.smtp_port" placeholder="587" inputmode="numeric" /></label>
        </div>
        <div class="actions">
          <button type="button" :disabled="busy === 'mail' || !form.email" @click="testEmail">{{ busy === 'mail' ? 'Sending…' : 'Test email' }}</button>
          <span v-if="mailNote.text" :class="mailNote.kind">{{ mailNote.text }}</span>
        </div>
      </section>

      <p v-if="error" class="error">{{ error }}</p>
      <footer class="actions end">
        <button v-if="!firstRun" type="button" class="ghost" @click="closeSetup">Cancel</button>
        <span v-if="!canSave" class="muted small">Test the key to continue.</span>
        <button type="button" class="ghost" :disabled="busy === 'save' || !canSave" @click="save(true)">Skip email</button>
        <button type="submit" class="big-ish" :disabled="busy === 'save' || !canSave">{{ busy === 'save' ? 'Saving…' : 'Save and play' }}</button>
      </footer>
    </form>
  </div>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, .75); backdrop-filter: blur(4px); overflow-y: auto; }
.dialog { width: min(560px, 100%); max-height: calc(100vh - 32px); overflow-y: auto; background: linear-gradient(180deg, #1a0d0e, #0b0607); }
header p { margin: 4px 0 0; }
h3 { margin: 0; font-size: 15px; }
.small { font-size: 12.5px; font-weight: 400; letter-spacing: 0; }
.row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.with-btn { display: flex; gap: 6px; }
.with-btn input { flex: 1; }
.actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 14px; }
.actions.end { justify-content: flex-end; }
.optional { border-top: 1px solid var(--border); padding-top: 14px; }
.optional p { margin: 0; }
.hint { color: var(--gold); margin: -6px 0 0 !important; }
.two { display: grid; grid-template-columns: 2fr 1fr; gap: 10px; }
.link { align-self: flex-start; padding: 4px 0; font-size: 12px; }
.big-ish { border-color: var(--gold); }
</style>
