<script setup>
const { api, user, loadUser } = useAuth()
const { play, effects } = useSettings()
const { toast } = useToast()

const ANSWERS = ['yes', 'no', 'sometimes', 'unsure', 'unclear']
const RUNES = {
  yes: { icon: 'ᛉ', label: 'Yes' },
  no: { icon: 'ᛞ', label: 'No' },
  sometimes: { icon: 'ᛃ', label: 'Sometimes' },
  unsure: { icon: 'ᛜ', label: 'Unsure' },
  unclear: { icon: 'ᛜ', label: 'Unclear' }
}
const FLAVOR = {
  yes: ['The Oracle nods slowly.', 'A cold smile. You are close…', 'The torches flare.', 'Yes… the secret trembles.'],
  no: ['The Oracle laughs at you.', 'Wrong path, mortal.', 'Darkness thickens.', 'The chains rattle. No.'],
  sometimes: ['The answer shifts like smoke.', 'Sometimes… and sometimes not.', 'Half-truths in the fog.'],
  unsure: ['Even the Oracle cannot see that.', 'The mist hides that answer.', 'Ask more plainly, mortal.'],
  unclear: ['The Oracle does not understand.', 'Speak plainly, mortal.']
}
const REALM_ICONS = { animal: '🐾', food: '🍖', vehicle: '⚙️', object: '🗝️', nature: '🌑', place: '🏛️' }
const GENERAL = ['Is it alive?', 'Is it bigger than a person?', 'Can you hold it in one hand?', 'Is it made by people?', 'Is it found outdoors?']
const BY_CATEGORY = {
  animal: ['Does it have four legs?', 'Can it fly?', 'Can it swim?', 'Is it a pet?', 'Does it have fur?'],
  food: ['Is it sweet?', 'Is it a fruit?', 'Is it cooked?', 'Is it round?', 'Is it eaten hot?'],
  vehicle: ['Does it have an engine?', 'Does it have two wheels?', 'Does it fly?', 'Does it carry many people?'],
  object: ['Is it used at home?', 'Is it electronic?', 'Is it made of wood?', 'Does it make sound?'],
  nature: ['Is it in the sky?', 'Is it hot?', 'Can you touch it?', 'Is it alive?'],
  place: ['Is it a building?', 'Is it very old?', 'Can you visit it?']
}

const game = ref(null)
const text = ref('')
const busy = ref(false)
const pending = ref(null)
const shake = ref(false)
const intro = ref(false)
const trial = ref(1)
const introCategory = ref('')
const showEnd = ref(false)
const showRules = ref(false)
const historyBox = ref(null)
const input = ref(null)
let heart = null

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

const clues = computed(() => {
  const groups = { yes: [], no: [], maybe: [] }
  for (const e of entries.value) {
    if (e.kind !== 'question') continue
    if (e.a === 'yes') groups.yes.push(e.q)
    else if (e.a === 'no') groups.no.push(e.q)
    else groups.maybe.push(e.q)
  }
  return groups
})
const yesCount = computed(() => clues.value.yes.length)
const wrongGuesses = computed(() => entries.value.filter((e) => e.kind === 'guess' && !e.right).map((e) => e.q))
const hintText = computed(() => entries.value.find((e) => e.kind === 'hint')?.a)
const left = computed(() => game.value ? game.value.max - game.value.used : 20)
const danger = computed(() => game.value?.status === 'playing' && left.value <= 5)

const suggestions = computed(() => {
  if (!game.value) return []
  const asked = new Set(entries.value.map((e) => (e.q || '').toLowerCase()))
  return [...(BY_CATEGORY[game.value.category] || []), ...GENERAL].filter((q, i, all) => all.indexOf(q) === i && !asked.has(q.toLowerCase())).slice(0, 5)
})

const hintIn = computed(() => game.value ? Math.max(0, 10 - game.value.used) : 10)
const canSend = computed(() => !busy.value && !intro.value && text.value.trim().length >= 2)

function flavor(e) {
  const list = FLAVOR[e.a] || FLAVOR.unsure
  return list[e.n % list.length]
}

function scrollDown() {
  nextTick(() => {
    if (historyBox.value) historyBox.value.scrollTo({ top: historyBox.value.scrollHeight, behavior: 'smooth' })
  })
}

function wobble() {
  if (!effects.value) return
  shake.value = false
  requestAnimationFrame(() => { shake.value = true })
}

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
  if (g.status === 'won' && before !== 'won') {
    showEnd.value = true
    loadUser().catch(() => {})
    return
  }
  if (g.status === 'lost' && before !== 'lost') {
    showEnd.value = true
    loadUser().catch(() => {})
    return
  }
  if (!last) return
  const fight = (kind) => window.dispatchEvent(new CustomEvent('tq:fight', { detail: kind }))
  if (last.kind === 'question') {
    play(last.a === 'yes' ? 'yes' : last.a === 'no' ? 'no' : 'maybe')
    fight(last.a === 'yes' ? 'yes' : last.a === 'no' ? 'no' : 'maybe')
  }
  else if (last.kind === 'guess') {
    play('hit')
    window.dispatchEvent(new Event('tq:hit'))
    wobble()
  } else if (last.kind === 'hint') {
    play('hint')
    fight('hint')
  }
  if (g.hint_ready && g.used === 10) toast('🕯 The Oracle will accept an offering — a hint awaits.', 'info')
}

async function move(path, body, kind) {
  if (busy.value) return null
  busy.value = true
  pending.value = body?.text ? { kind, text: body.text } : kind === 'hint' ? { kind, text: 'I make an offering…' } : null
  scrollDown()
  try {
    const before = game.value?.status
    const result = await api(path, { method: 'POST', body })
    game.value = result
    text.value = ''
    if (kind) react(before)
    return result
  } catch (e) {
    toast(e.message, 'error')
    wobble()
    return null
  } finally {
    busy.value = false
    pending.value = null
    scrollDown()
    setDanger()
    nextTick(() => input.value?.focus())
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
  nextTick(() => input.value?.focus())
}

const ask = (q) => move(`/games/${game.value.id}/ask`, { text: typeof q === 'string' ? q : text.value }, 'ask')
const guess = () => move(`/games/${game.value.id}/guess`, { text: text.value }, 'guess')
const hint = () => move(`/games/${game.value.id}/hint`, undefined, 'hint')

function onKey(e) {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault()
    if (!canSend.value) return
    if (e.shiftKey) guess()
    else ask()
  } else if (e.key === 'Escape') {
    text.value = ''
  }
}

function onGlobalKey(e) {
  if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault()
    input.value?.focus()
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onGlobalKey)
  try {
    game.value = await api('/games/latest')
    scrollDown()
    setDanger()
  } catch (e) {
    toast(e.message, 'error')
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKey)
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
      <p class="muted lead">The Oracle hides a secret in the dark. You have <b>twenty</b> questions to name it. Fail, and your soul is forfeit.</p>
      <button class="big" :disabled="busy" @click="newGame">⚔ Begin the trial</button>
      <div class="features">
        <div><span>ᛉ</span>Ask yes / no questions</div>
        <div><span>🗡</span>Strike with a guess any time</div>
        <div><span>🕯</span>One offering after ten</div>
      </div>
    </section>

    <div v-else class="arena-layout" :class="{ danger }">
      <HealthBars class="hudbar" :name="user?.username || 'Challenger'" :id="user?.player_id || ''" :used="game.used" :max="game.max" :yes="yesCount" :status="game.status" />

      <section class="card chat-card" :class="{ shake }" @animationend="shake = false">
        <header class="chat-head">
          <div class="realm">
            <span class="realm-icon">{{ REALM_ICONS[game.category] || '❔' }}</span>
            <div>
              <small>Realm</small>
              <b>{{ game.category }}</b>
            </div>
          </div>
          <div class="status-chip" :class="game.status">
            {{ game.status === 'playing' ? (danger ? 'Death draws near' : 'Trial in progress') : game.status === 'won' ? 'Victorious' : 'Soul forfeit' }}
          </div>
        </header>

        <div ref="historyBox" class="history">
          <div v-if="!entries.length && !pending" class="empty">
            <div class="empty-icon">👁</div>
            <p>The Oracle watches in silence.<br />Ask your first question… if you dare.</p>
          </div>

          <template v-for="(e, i) in entries" :key="i">
            <template v-if="e.kind === 'question'">
              <div class="msg you"><div class="bubble you">{{ e.q }}</div></div>
              <div class="msg host">
                <span class="host-avatar">👁</span>
                <div class="answer">
                  <div class="rune" :class="e.a"><span class="rune-icon">{{ RUNES[e.a].icon }}</span>{{ RUNES[e.a].label }}</div>
                  <small class="flavor">{{ flavor(e) }}</small>
                </div>
              </div>
            </template>
            <template v-else-if="e.kind === 'guess'">
              <div class="msg you"><div class="bubble you striking"><small class="tag">🗡 Strike</small>Is it {{ e.q }}?</div></div>
              <div class="msg host">
                <span class="host-avatar">👁</span>
                <div class="bubble host" :class="e.right ? 'right' : 'wrong'">
                  {{ e.right ? 'NO… You have named my secret!' : 'Your blade cuts only shadow. That is not it.' }}
                </div>
              </div>
            </template>
            <div v-else-if="e.kind === 'hint'" class="msg host">
              <span class="host-avatar">👁</span>
              <div class="bubble offering"><small class="tag">🕯 The Oracle whispers</small>{{ e.a }}</div>
            </div>
            <div v-else class="msg host">
              <span class="host-avatar">👁</span>
              <div class="bubble host">{{ e.a }}</div>
            </div>
          </template>

          <template v-if="pending">
            <div class="msg you"><div class="bubble you sending">{{ pending.text }}</div></div>
            <div class="msg host">
              <span class="host-avatar">👁</span>
              <div class="bubble host typing"><em>The Oracle stirs</em><span /><span /><span /></div>
            </div>
          </template>
        </div>

        <div v-if="game.status === 'playing'" class="composer">
          <div v-if="suggestions.length" class="chips">
            <small class="whisper">Whispers:</small>
            <button v-for="s in suggestions" :key="s" type="button" class="chip" :disabled="busy || intro" @click="ask(s)">{{ s }}</button>
          </div>
          <div class="input-row">
            <div class="input-wrap">
              <input ref="input" v-model="text" maxlength="200" placeholder="Speak your question, or name the secret…" :disabled="busy || intro" @keydown="onKey" />
              <span class="count" :class="{ near: text.length > 180 }">{{ text.length }}/200</span>
            </div>
            <button type="button" :disabled="!canSend" @click="ask()">Ask</button>
            <button type="button" class="strike-btn" :disabled="!canSend" @click="guess">🗡 Strike</button>
          </div>
          <p class="keys muted"><kbd>Enter</kbd> ask · <kbd>Shift</kbd>+<kbd>Enter</kbd> strike · <kbd>Esc</kbd> clear · <kbd>/</kbd> focus</p>
        </div>

        <div v-else class="end" :class="game.status">
          <p v-if="game.status === 'lost'">Your soul was forfeit. The secret was <b>{{ game.answer }}</b>.</p>
          <p v-else>You named <b>{{ game.answer }}</b> in {{ game.used }} {{ game.used === 1 ? 'question' : 'questions' }}.</p>
          <button class="big" :disabled="busy" @click="newGame">{{ game.status === 'lost' ? '⚔ Rise again' : '⚔ Fight again' }}</button>
        </div>
      </section>

      <aside class="side">
        <div class="card side-card offering-card">
          <h2>🕯 Offering</h2>
          <button v-if="game.hint_ready" class="offer-btn" :disabled="busy || intro" @click="hint">Make an offering</button>
          <p v-else-if="hintText" class="muted small">Your offering was accepted.</p>
          <p v-else-if="game.status === 'playing'" class="muted small">The Oracle accepts one offering after {{ hintIn }} more {{ hintIn === 1 ? 'question' : 'questions' }}.</p>
          <p v-else class="muted small">No offering was made.</p>
        </div>

        <div class="card side-card">
          <h2>📖 Grimoire</h2>
          <p v-if="!clues.yes.length && !clues.no.length && !clues.maybe.length" class="muted small">Every answer is inscribed here.</p>
          <TransitionGroup tag="ul" name="clue" class="clues">
            <li v-for="(q, i) in clues.yes" :key="'y' + i" class="yes"><span>ᛉ</span>{{ q }}</li>
            <li v-for="(q, i) in clues.maybe" :key="'m' + i" class="maybe"><span>ᛃ</span>{{ q }}</li>
            <li v-for="(q, i) in clues.no" :key="'n' + i" class="no"><span>ᛞ</span>{{ q }}</li>
          </TransitionGroup>
          <div v-if="hintText" class="note hint-note">🕯 {{ hintText }}</div>
          <div v-if="wrongGuesses.length" class="note">
            <small class="muted">Not it:</small>
            <span v-for="(g, i) in wrongGuesses" :key="i" class="strike">{{ g }}</span>
          </div>
        </div>

        <div class="card side-card">
          <button class="rules-toggle" @click="showRules = !showRules">
            <span>📜 Laws of the Trial</span><span :class="{ rot: showRules }">▾</span>
          </button>
          <Transition name="fold">
            <ul v-if="showRules" class="rules">
              <li>Every question, failed strike and offering costs one of your twenty heartbeats.</li>
              <li>The Oracle answers only yes, no, sometimes or unsure.</li>
              <li>“an elephant”, “the bike” and plurals all count.</li>
              <li>The offering (hint) is accepted once, after ten questions.</li>
            </ul>
          </Transition>
        </div>
      </aside>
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

.arena-layout { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 18px; align-items: start; }
.hudbar { grid-column: 1 / -1; position: sticky; top: 64px; z-index: 20; }
.chat-card { padding: 0; overflow: hidden; display: flex; flex-direction: column; }
.danger .chat-card { box-shadow: 0 0 0 1px rgba(200, 20, 20, .5), 0 0 40px rgba(200, 20, 20, .25), var(--shadow); animation: dangerGlow 1.6s ease-in-out infinite; }
.chat-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid var(--border); background: rgba(0, 0, 0, .25); }
.realm { display: flex; gap: 12px; align-items: center; }
.realm-icon { font-size: 24px; width: 44px; height: 44px; display: grid; place-items: center; background: rgba(0, 0, 0, .45); border: 1px solid var(--border); border-radius: 50%; }
.realm small { display: block; font-size: 11px; letter-spacing: .25em; text-transform: uppercase; color: var(--muted); }
.realm b { font-family: Cinzel, serif; text-transform: uppercase; letter-spacing: .1em; font-size: 17px; color: var(--gold-bright); }
.status-chip { font-family: Cinzel, serif; font-size: 12px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; padding: 6px 12px; border: 1px solid var(--border); color: var(--muted); }
.status-chip.playing { color: var(--bone); }
.danger .status-chip.playing { color: var(--blood-bright); border-color: var(--blood); animation: pulse 1s infinite; }
.status-chip.won { color: var(--gold-bright); border-color: var(--gold); }
.status-chip.lost { color: var(--blood-bright); border-color: var(--blood); }

.history { height: 440px; overflow-y: auto; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; scroll-behavior: smooth; }
.empty { margin: auto; text-align: center; color: var(--muted); font-family: Cinzel, serif; line-height: 1.7; }
.empty-icon { font-size: 42px; opacity: .7; animation: blink 5s infinite; }
.msg { display: flex; align-items: flex-end; gap: 8px; animation: rise .35s ease-out; }
.msg.you { justify-content: flex-end; }
.host-avatar { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: radial-gradient(circle, #3a0a12, #0a0204); border: 1px solid var(--border); font-size: 15px; flex-shrink: 0; }
.bubble { max-width: 78%; padding: 10px 14px; line-height: 1.45; word-wrap: break-word; border: 1px solid var(--border); }
.bubble.you { background: linear-gradient(180deg, #2a1a12, #1a0f0a); color: var(--bone); border-color: rgba(201, 162, 39, .35); border-radius: 12px 12px 2px 12px; }
.bubble.you.striking { background: linear-gradient(180deg, #3a0a0e, #1e0406); border-color: var(--blood); }
.bubble.sending { opacity: .55; }
.bubble.host { background: rgba(0, 0, 0, .5); border-radius: 12px 12px 12px 2px; }
.bubble.host.right { color: var(--gold-bright); border-color: var(--gold); font-family: Cinzel, serif; font-weight: 700; }
.bubble.host.wrong { color: #ff8a8a; border-color: rgba(179, 18, 27, .6); }
.offering { background: linear-gradient(180deg, rgba(60, 40, 10, .6), rgba(20, 12, 4, .7)); border-color: rgba(201, 162, 39, .5); border-radius: 12px 12px 12px 2px; font-style: italic; }
.tag { display: block; font-size: 10px; font-weight: 700; letter-spacing: .15em; margin-bottom: 3px; text-transform: uppercase; font-style: normal; color: var(--gold); }
.answer { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.rune { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px 6px 6px; font-family: Cinzel, serif; font-weight: 900; letter-spacing: .12em; text-transform: uppercase; border: 1px solid; animation: stamp .4s cubic-bezier(.2, 1.6, .4, 1); }
.rune-icon { width: 24px; height: 24px; display: grid; place-items: center; font-size: 15px; color: #000; }
.rune.yes { color: var(--gold-bright); border-color: var(--gold); background: rgba(201, 162, 39, .12); box-shadow: 0 0 14px rgba(201, 162, 39, .25); }
.rune.yes .rune-icon { background: var(--gold); }
.rune.no { color: #ff6b6b; border-color: var(--blood); background: rgba(179, 18, 27, .15); box-shadow: 0 0 14px rgba(179, 18, 27, .3); }
.rune.no .rune-icon { background: var(--blood-bright); }
.rune.sometimes, .rune.unsure, .rune.unclear { color: #c9a0ff; border-color: #6c3aa0; background: rgba(108, 58, 160, .15); }
.rune.sometimes .rune-icon, .rune.unsure .rune-icon, .rune.unclear .rune-icon { background: #8e5bd0; }
.flavor { font-size: 12px; font-style: italic; color: var(--muted); padding-left: 2px; }
.typing { display: flex; gap: 5px; align-items: center; padding: 10px 14px; }
.typing em { font-family: Cinzel, serif; font-size: 12px; color: var(--muted); margin-right: 4px; }
.typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--blood-bright); animation: dots 1.2s infinite ease-in-out; }
.typing span:nth-child(3) { animation-delay: .15s; }
.typing span:nth-child(4) { animation-delay: .3s; }

.composer { border-top: 1px solid var(--border); padding: 14px 20px 10px; background: rgba(0, 0, 0, .25); }
.chips { display: flex; gap: 8px; align-items: center; overflow-x: auto; padding-bottom: 10px; scrollbar-width: thin; }
.whisper { font-family: Cinzel, serif; color: var(--muted); font-size: 12px; flex-shrink: 0; font-style: italic; }
.chip { flex-shrink: 0; background: rgba(0, 0, 0, .4); color: var(--bone); border: 1px solid var(--border); padding: 5px 12px; font-size: 13px; font-family: inherit; font-weight: 400; letter-spacing: 0; text-transform: none; }
.chip:hover:not(:disabled) { background: rgba(179, 18, 27, .2); border-color: var(--blood); color: #fff; }
.input-row { display: flex; gap: 8px; }
.input-wrap { position: relative; flex: 1; }
.input-wrap input { padding-right: 64px; }
.count { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-size: 11px; color: var(--muted); }
.count.near { color: var(--blood-bright); font-weight: 700; }
.strike-btn { background: linear-gradient(180deg, #5a0a10, #2a0306); border-color: var(--blood); }
.keys { font-size: 12px; margin: 10px 0 0; text-align: center; }

.end { text-align: center; padding: 22px 20px 26px; border-top: 1px solid var(--border); }
.end b { color: var(--gold-bright); text-transform: capitalize; }
.end.lost b { color: var(--blood-bright); }

.side { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 190px; }
.side-card { padding: 18px; }
.side-card h2 { font-size: 15px; margin-bottom: 10px; }
.offer-btn { width: 100%; background: linear-gradient(180deg, #6b4a10, #2e1e04); border-color: var(--gold); animation: glow 1.6s ease-in-out infinite; }
.small { font-size: 13px; margin: 0; }
.clues { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto; }
.clues li { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; padding: 6px 8px; background: rgba(0, 0, 0, .35); border-left: 2px solid var(--border); }
.clues li span { font-weight: 800; width: 14px; flex-shrink: 0; }
.clues li.yes { border-left-color: var(--gold); }
.clues li.yes span { color: var(--gold-bright); }
.clues li.no { opacity: .75; border-left-color: var(--blood); }
.clues li.no span { color: var(--blood-bright); }
.clues li.maybe { border-left-color: #6c3aa0; }
.clues li.maybe span { color: #c9a0ff; }
.note { margin-top: 10px; font-size: 13px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.hint-note { background: rgba(201, 162, 39, .1); border: 1px solid rgba(201, 162, 39, .3); padding: 8px 10px; font-style: italic; }
.strike { text-decoration: line-through; color: #ff7b7b; background: rgba(0, 0, 0, .4); padding: 2px 8px; text-transform: capitalize; }
.rules-toggle { width: 100%; display: flex; justify-content: space-between; background: transparent; border: 0; color: var(--bone); padding: 0; font-size: 14px; box-shadow: none; }
.rules-toggle:hover:not(:disabled) { background: transparent; }
.rules-toggle span:last-child { transition: transform .25s; }
.rules-toggle .rot { transform: rotate(180deg); }
.rules { margin: 12px 0 0; padding-left: 18px; font-size: 13px; color: var(--muted); display: flex; flex-direction: column; gap: 6px; }

.shake { animation: shake .45s; }
.clue-enter-active { transition: all .35s ease; }
.clue-enter-from { opacity: 0; transform: translateX(-12px); }
.fold-enter-active, .fold-leave-active { transition: all .25s ease; overflow: hidden; }
.fold-enter-from, .fold-leave-to { opacity: 0; max-height: 0; }
.fold-enter-to, .fold-leave-from { max-height: 220px; }

@keyframes hover { 50% { transform: translateY(-8px); } }
@keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes stamp { from { transform: scale(1.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes dots { 0%, 80%, 100% { opacity: .3; } 40% { opacity: 1; } }
@keyframes glow { 50% { box-shadow: 0 0 18px rgba(201, 162, 39, .55); } }
@keyframes pulse { 50% { opacity: .55; } }
@keyframes dangerGlow { 50% { box-shadow: 0 0 0 1px rgba(255, 30, 30, .8), 0 0 60px rgba(220, 20, 20, .4), var(--shadow); } }
@keyframes shake { 15%, 55% { transform: translate(-10px, 3px); } 35%, 75% { transform: translate(10px, -3px); } }

@media (max-width: 860px) {
  .arena-layout { grid-template-columns: 1fr; }
  .side { position: static; }
  .hudbar { top: 56px; }
  .history { height: 380px; }
}
@media (max-width: 520px) {
  .features { grid-template-columns: 1fr; }
  .input-row { flex-wrap: wrap; }
  .input-wrap { flex-basis: 100%; }
  .input-row button { flex: 1; }
  .keys { display: none; }
}
</style>
