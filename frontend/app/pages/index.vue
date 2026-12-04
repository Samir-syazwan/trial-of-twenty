<script setup>
const { api, user, loadUser } = useAuth()
const { play } = useSettings()
const { toast } = useToast()

const ANSWERS = ['yes', 'no', 'sometimes', 'unsure', 'unclear']

const game = ref(null)
const busy = ref(false)
const intro = ref(false)
const trial = ref(1)
const introCategory = ref('')
const showEnd = ref(false)
let heart = null

// The game history turned into questions, guesses and the hint.
const entries = computed(() => {
  const out = []
  const h = game.value?.history || []
  for (let i = 0; i < h.length; i++) {
    const line = h[i]
    const next = h[i + 1]
    if (line.who === 'you' && next?.who === 'host') {
      const answer = next.text.trim().toLowerCase()
      if (ANSWERS.includes(answer)) out.push({ kind: 'question', q: line.text, a: answer, n: out.length })
      else {
        const right = game.value.status === 'won' && i + 2 >= h.length
        out.push({ kind: 'guess', q: line.text.replace(/^It is /, '').replace(/\?$/, ''), right })
      }
      i++
    } else if (line.who === 'host' && line.text.startsWith('Hint:')) {
      out.push({ kind: 'hint', a: line.text.slice(5).trim() })
    } else {
      out.push({ kind: 'note', a: line.text })
    }
  }
  return out
})
const left = computed(() => game.value ? game.value.max - game.value.used : 20)

function setDanger() {
  clearInterval(heart)
  heart = null
  if (!game.value || game.value.status !== 'playing') {
    window.dispatchEvent(new CustomEvent('tq:danger', { detail: 0 }))
    return
  }
  const level = left.value <= 5 ? (6 - left.value) / 5 : 0
  window.dispatchEvent(new CustomEvent('tq:danger', { detail: level }))
  if (level > 0) {
    play('heartbeat')
    heart = setInterval(() => play('heartbeat'), Math.max(700, 1500 - level * 700))
  }
}

function react(before) {
  const g = game.value
  const last = entries.value.at(-1)
  if ((g.status === 'won' || g.status === 'lost') && before !== g.status) {
    showEnd.value = true
    loadUser().catch(() => {})
    return
  }
  if (!last) return
  if (last.kind === 'question') play(last.a === 'yes' ? 'yes' : last.a === 'no' ? 'no' : 'maybe')
  else if (last.kind === 'guess') play('hit')
  else if (last.kind === 'hint') play('hint')
  if (g.hint_ready && g.used === 10) toast('✦ A relic has risen somewhere in the realm. Look for the beam of light.', 'info')
}

async function move(path, body, kind) {
  if (busy.value) return null
  busy.value = true
  try {
    const before = game.value?.status
    const result = await api(path, { method: 'POST', body })
    game.value = result
    if (kind) react(before)
    return result
  } catch (e) {
    toast(e.message, 'error')
    return null
  } finally {
    busy.value = false
    setDanger()
  }
}

async function newGame() {
  showEnd.value = false
  play('click')
  trial.value = (user.value?.stats?.played || 0) + 1
  introCategory.value = ''
  intro.value = true // the fight scene doubles as the loading screen
  window.dispatchEvent(new Event('tq:reset'))
  window.scrollTo({ top: 0, behavior: 'smooth' })
  const g = await move('/games')
  if (g) introCategory.value = g.category
  else intro.value = false
}

function introDone() {
  intro.value = false
}

const ask = (q) => move(`/games/${game.value.id}/ask`, { text: q }, 'ask')
const guess = (g) => move(`/games/${game.value.id}/guess`, { text: g }, 'guess')
const hint = () => move(`/games/${game.value.id}/hint`, undefined, 'hint')

onMounted(async () => {
  try {
    game.value = await api('/games/latest')
    setDanger()
  } catch (e) {
    toast(e.message, 'error')
  }
})
onBeforeUnmount(() => {
  clearInterval(heart)
  window.dispatchEvent(new CustomEvent('tq:danger', { detail: 0 }))
})
</script>

<template>
  <div>
    <Teleport to="body">
      <TrialIntro v-if="intro" :category="introCategory" :trial="trial" :player="user?.username || 'Challenger'" @done="introDone" />
      <DeathScreen v-if="showEnd && game?.status === 'lost'" :answer="game.answer" :used="game.used" @retry="newGame" @close="showEnd = false" />
      <VictoryScreen v-if="showEnd && game?.status === 'won'" :answer="game.answer" :used="game.used" @again="newGame" @close="showEnd = false" />
    </Teleport>

    <section v-if="!game" class="card hero">
      <Oracle3D class="oracle">
        <svg class="oracle-flat" viewBox="0 0 200 220" aria-hidden="true">
          <defs>
            <radialGradient id="eye" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fff2c0" />
              <stop offset="40%" stop-color="#ff5a1f" />
              <stop offset="100%" stop-color="#ff1a1a" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="robe" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2a0e14" />
              <stop offset="100%" stop-color="#050203" />
            </linearGradient>
          </defs>
          <path d="M100 8 C58 12 40 60 42 96 C30 130 18 180 8 218 L192 218 C182 180 170 130 158 96 C160 60 142 12 100 8 Z" fill="url(#robe)" stroke="#6b4a1e" stroke-width="1.5" />
          <path d="M100 30 C72 34 62 66 64 96 C66 116 80 128 100 130 C120 128 134 116 136 96 C138 66 128 34 100 30 Z" fill="#000" />
          <g class="eyes">
            <circle cx="84" cy="86" r="14" fill="url(#eye)" />
            <circle cx="116" cy="86" r="14" fill="url(#eye)" />
            <circle cx="84" cy="86" r="3.5" fill="#fff" />
            <circle cx="116" cy="86" r="3.5" fill="#fff" />
          </g>
          <path d="M70 160 L100 140 L130 160" fill="none" stroke="#c9a227" stroke-width="2" opacity=".6" />
          <circle cx="100" cy="168" r="9" fill="none" stroke="#c9a227" stroke-width="2" opacity=".7" />
        </svg>
      </Oracle3D>
      <p class="kicker">The Oracle awaits</p>
      <h1>Do you dare, {{ user?.username || 'mortal' }}?</h1>
      <p class="muted lead">The Oracle hides a secret in its realm. Walk the dark plateau, question the spirit shrines, find the relic, and name the secret at the altar within <b>twenty</b> moves.</p>
      <button class="big" :disabled="busy" @click="newGame">⚔ Begin the trial</button>
      <div class="features">
        <div><span>ᛉ</span>Seven shrines, three answers each</div>
        <div><span>✦</span>A relic appears after ten moves</div>
        <div><span>🗡</span>Name the secret at the altar</div>
      </div>
    </section>

    <div v-else class="realm-page">
      <RealmView :game="game" :entries="entries" :busy="busy" :paused="intro || showEnd" :ask="ask" :guess="guess" :hint="hint" @new-game="newGame" />
    </div>
  </div>
</template>

<style scoped>
.hero { text-align: center; max-width: 640px; margin: 10px auto; padding: 30px 28px 34px; }
.oracle { width: 230px; height: 250px; filter: drop-shadow(0 0 30px rgba(180, 20, 20, .45)); }
.oracle-flat { width: 100%; height: 100%; animation: hover 5s ease-in-out infinite; }
.oracle-flat .eyes { animation: blink 6s infinite; transform-origin: 100px 86px; }
.kicker { font-family: Cinzel, serif; color: var(--gold); letter-spacing: .35em; text-transform: uppercase; font-size: 12px; margin: 10px 0 4px; }
.hero h1 { font-size: clamp(26px, 4vw, 38px); }
.lead { font-size: 16px; margin: 8px 0 24px; line-height: 1.6; }
.features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 30px; }
.features div { background: rgba(0, 0, 0, .18); border: 1px solid var(--border); padding: 14px 10px; font-size: 13px; font-family: Cinzel, serif; display: flex; flex-direction: column; gap: 6px; align-items: center; color: var(--bone); }
.features span { font-size: 24px; color: var(--gold); }
.realm-page { margin-top: -8px; }
@keyframes hover { 50% { transform: translateY(-8px); } }
@keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }
@media (max-width: 520px) {
  .features { grid-template-columns: 1fr; }
}
</style>
