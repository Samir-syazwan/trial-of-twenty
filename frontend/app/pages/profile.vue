<script setup>
const { api, user, loadUser } = useAuth()
const { effects, sound, toggleEffects, toggleSound } = useSettings()
const { toast } = useToast()

const username = ref('')
const pw = reactive({ old: '', new: '', confirm: '' })
const savingName = ref(false)
const savingPw = ref(false)
const games = ref([])
const loadingGames = ref(true)
const tab = ref('overview')

const nameValid = computed(() => /^[A-Za-z0-9_]{3,20}$/.test(username.value.trim()))
const nameChanged = computed(() => user.value && username.value.trim() !== user.value.username)
const pwMatch = computed(() => !pw.confirm || pw.new === pw.confirm)
const rate = computed(() => user.value?.stats.played ? Math.round((user.value.stats.wins / user.value.stats.played) * 100) : 0)

watch(user, (value) => { if (value) username.value = value.username }, { immediate: true })

onMounted(async () => {
  loadUser().catch(() => {})
  try {
    games.value = await api('/me/games')
  } catch (e) {
    toast(e.message, 'error')
  } finally {
    loadingGames.value = false
  }
})

async function copyId() {
  try {
    await navigator.clipboard.writeText(user.value.player_id)
    toast('Your warrior mark is copied.', 'success', 1800)
  } catch {
    toast('Could not copy. Select the ID and copy it by hand.', 'error')
  }
}

async function saveName() {
  savingName.value = true
  try {
    user.value = await api('/me/username', { method: 'PUT', body: { username: username.value } })
    toast('Your new name is carved in stone.', 'success')
  } catch (e) {
    toast(e.message, 'error')
  } finally {
    savingName.value = false
  }
}

async function savePassword() {
  if (pw.new !== pw.confirm) return toast('The new passwords do not match.', 'error')
  savingPw.value = true
  try {
    const res = await api('/me/password', { method: 'PUT', body: { old_password: pw.old, new_password: pw.new } })
    toast(res.message, 'success')
    pw.old = pw.new = pw.confirm = ''
  } catch (e) {
    toast(e.message, 'error')
  } finally {
    savingPw.value = false
  }
}

function ago(iso) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}
</script>

<template>
  <div class="page">
    <section v-if="user" class="card profile-head">
      <Avatar :name="user.username" :seed="user.player_id" :size="76" />
      <div class="who">
        <h1>{{ user.username }}</h1>
        <button class="id-chip" title="Copy your warrior mark" @click="copyId">ᛟ {{ user.player_id }} <span>📋</span></button>
        <small class="muted">{{ user.email }}</small>
      </div>
    </section>

    <div class="tabs" role="tablist">
      <button role="tab" :aria-selected="tab === 'overview'" :class="{ active: tab === 'overview' }" @click="tab = 'overview'">📜 Record</button>
      <button role="tab" :aria-selected="tab === 'account'" :class="{ active: tab === 'account' }" @click="tab = 'account'">🗝 Identity</button>
      <button role="tab" :aria-selected="tab === 'settings'" :class="{ active: tab === 'settings' }" @click="tab = 'settings'">🕯 Rituals</button>
    </div>

    <Transition name="fade" mode="out-in">
      <div v-if="tab === 'overview'" key="o" class="stack-lg">
        <section v-if="user" class="card">
          <div class="stats">
            <div><b>{{ user.stats.played }}</b><span>Trials</span></div>
            <div><b>{{ user.stats.wins }}</b><span>Victories</span></div>
            <div><b>{{ rate }}%</b><span>Win rate</span></div>
            <div><b>{{ user.stats.best ?? '–' }}</b><span>Swiftest</span></div>
          </div>
          <div class="rate-track"><div class="rate-fill" :style="{ width: rate + '%' }" /></div>
        </section>

        <section class="card">
          <h2>⚔ Recent trials</h2>
          <p v-if="loadingGames" class="muted">Loading…</p>
          <p v-else-if="!games.length" class="muted">No trials yet. <NuxtLink to="/">Face the Oracle.</NuxtLink></p>
          <ul v-else class="games">
            <li v-for="g in games" :key="g.id" :class="g.status">
              <span class="g-icon">{{ g.status === 'won' ? '🏆' : g.status === 'lost' ? '💀' : '⏳' }}</span>
              <span class="g-main">
                <b>{{ g.answer || 'Trial unfinished' }}</b>
                <small class="muted">{{ g.category }} · {{ g.used }} questions</small>
              </span>
              <small class="muted">{{ ago(g.created_at) }}</small>
            </li>
          </ul>
        </section>
      </div>

      <div v-else-if="tab === 'account'" key="a" class="stack-lg">
        <section class="card">
          <h2>✒ Change warrior name</h2>
          <form class="stack" @submit.prevent="saveName">
            <label>Warrior name
              <input v-model="username" required maxlength="20" />
              <small :class="nameValid ? 'ok' : 'bad'">{{ nameValid ? '✓' : '✗' }} 3 to 20 letters, numbers or _</small>
            </label>
            <button :disabled="savingName || !nameValid || !nameChanged">{{ savingName ? 'Carving…' : 'Carve the name' }}</button>
          </form>
        </section>

        <section class="card">
          <h2>🗝 Forge a new key</h2>
          <form class="stack" @submit.prevent="savePassword">
            <label>Current password <PasswordInput v-model="pw.old" /></label>
            <label>New password <PasswordInput v-model="pw.new" autocomplete="new-password" :minlength="8" strength /></label>
            <label>Confirm new password
              <PasswordInput v-model="pw.confirm" autocomplete="new-password" />
              <small v-if="pw.confirm" :class="pwMatch ? 'ok' : 'bad'">{{ pwMatch ? '✓ Passwords match' : '✗ Passwords do not match' }}</small>
            </label>
            <button :disabled="savingPw || !pwMatch || pw.new.length < 8">{{ savingPw ? 'Forging…' : 'Change password' }}</button>
          </form>
          <p class="muted small">Changing your password logs you out on your other devices.</p>
        </section>
      </div>

      <div v-else key="s" class="stack-lg">
        <section class="card">
          <h2>🕯 Rituals</h2>
          <div class="setting">
            <span><b>Screen effects</b><small class="muted">Screen shake, quakes and impact flashes</small></span>
            <button class="switch" :class="{ on: effects }" role="switch" :aria-checked="effects" aria-label="Screen effects" @click="toggleEffects"><span /></button>
          </div>
          <div class="setting">
            <span><b>Sound of the arena</b><small class="muted">Ambient drone, wind, thunder and battle sounds</small></span>
            <button class="switch" :class="{ on: sound }" role="switch" :aria-checked="sound" aria-label="Sound effects" @click="toggleSound"><span /></button>
          </div>
        </section>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.profile-head { display: flex; align-items: center; gap: 20px; background: linear-gradient(135deg, rgba(70, 8, 14, .9), rgba(14, 6, 8, .95)); }
.who { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.id-chip { background: rgba(0, 0, 0, .5); color: var(--gold-bright); text-transform: none; box-shadow: none; font-family: ui-monospace, monospace; font-size: 15px; padding: 6px 12px; border: 1px solid var(--border); }
.id-chip:hover:not(:disabled) { background: var(--soft); }
.id-chip span { opacity: .6; }
.tabs { display: flex; background: rgba(10, 5, 6, .85); border: 1px solid var(--border); padding: 4px; gap: 4px; }
.tabs button { flex: 1; background: transparent; border-color: transparent; box-shadow: none; color: var(--muted); padding: 10px; }
.tabs button.active { background: linear-gradient(180deg, #8f121a, #4a070b); color: var(--bone); border-color: #8a1a1a; }
.tabs button:hover:not(:disabled):not(.active) { background: var(--soft); color: var(--text); }
.stack-lg { display: flex; flex-direction: column; gap: 20px; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.stats div { background: rgba(0, 0, 0, .4); border: 1px solid var(--border); padding: 14px; text-align: center; display: flex; flex-direction: column; }
.stats b { font-size: 28px; font-family: 'Cinzel Decorative', serif; color: var(--gold-bright); }
.stats span { font-size: 11px; color: var(--muted); font-family: Cinzel, serif; letter-spacing: .15em; text-transform: uppercase; }
.rate-track { height: 8px; background: var(--border); border-radius: 6px; overflow: hidden; margin-top: 16px; }
.rate-fill { height: 100%; background: linear-gradient(90deg, var(--blood), var(--gold-bright)); transition: width 1s cubic-bezier(.3, 1.2, .5, 1); }
.games { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
.games li { display: flex; align-items: center; gap: 12px; padding: 10px 12px; background: rgba(0, 0, 0, .35); border-left: 3px solid var(--border); }
.games li.won { border-left-color: var(--green); }
.games li.lost { border-left-color: var(--red); }
.games li.playing { border-left-color: #8e5bd0; }
.g-icon { font-size: 22px; }
.g-main { flex: 1; display: flex; flex-direction: column; }
.g-main b { text-transform: capitalize; }
.ok { color: var(--green); font-weight: 600; }
.bad { color: var(--red); font-weight: 600; }
.small { font-size: 13px; }
.setting { display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--border); }
.setting:last-child { border-bottom: 0; }
.setting > span { display: flex; flex-direction: column; gap: 2px; }
.switch { width: 52px; height: 30px; border-radius: 999px; background: #2a1a16; border-color: var(--border); box-shadow: inset 0 2px 6px #000; padding: 3px; position: relative; flex-shrink: 0; }
.switch:hover:not(:disabled) { background: #2a1a16; filter: none; }
.switch span { display: block; width: 24px; height: 24px; border-radius: 50%; background: var(--bone); transition: transform .25s cubic-bezier(.3, 1.4, .5, 1); box-shadow: 0 1px 4px rgba(0, 0, 0, .25); }
.switch.on, .switch.on:hover:not(:disabled) { background: var(--blood); box-shadow: inset 0 2px 6px #000, 0 0 12px rgba(255, 40, 30, .5); }
.switch.on span { transform: translateX(22px); }
.fade-enter-active, .fade-leave-active { transition: opacity .2s, transform .2s; }
.fade-enter-from { opacity: 0; transform: translateY(8px); }
.fade-leave-to { opacity: 0; }
@media (max-width: 560px) {
  .stats { grid-template-columns: repeat(2, 1fr); }
  .profile-head { flex-direction: column; text-align: center; }
  .who { align-items: center; }
}
</style>
