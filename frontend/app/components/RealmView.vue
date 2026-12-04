<script setup>
// The walk-around way to play. Spirit shrines each answer three questions and
// then go dark; the relic with the hint appears after ten questions; the secret
// is named at the Oracle's altar in the centre.
import { createRealm, SHRINE_NAMES, SHRINE_CHARGES } from '~/utils/realm3d.js'

const props = defineProps({
  game: { type: Object, required: true },
  entries: { type: Array, required: true },
  busy: Boolean,
  paused: Boolean,
  ask: { type: Function, required: true },
  guess: { type: Function, required: true },
  hint: { type: Function, required: true }
})
const emit = defineEmits(['new-game', 'failed'])
const { play, realmSounds } = useSettings()
let sounds = null

const RUNE = { yes: 'ᛉ Yes', no: 'ᛞ No', sometimes: 'ᛃ Sometimes', unsure: 'ᛜ Unsure', unclear: 'ᛜ Unclear' }
const root = ref(null)
const canvas = ref(null)
const mapCanvas = ref(null)
const field = ref(null)
const text = ref('')
const near = ref(null)
const talking = ref(null)
const journal = ref(false)
const full = ref(false)
const noGl = ref(false)
const pendingText = ref('')
let realm = null
let raf = 0
let last = 0
let observer = null
const keys = new Set()
let drag = null
let dragging = false

// ---------- which shrine answered which question ----------
const storeKey = computed(() => `realm:${props.game.id}`)
const questions = computed(() => props.entries.filter((e) => e.kind === 'question'))
const owners = ref([])

function loadOwners() {
  let saved = []
  try { saved = JSON.parse(localStorage.getItem(storeKey.value) || '[]') } catch {}
  const list = saved.slice(0, questions.value.length)
  const counts = Array(SHRINE_NAMES.length).fill(0)
  list.forEach((i) => counts[i]++)
  while (list.length < questions.value.length) { // older games: fill shrines in order
    const free = counts.findIndex((c) => c < SHRINE_CHARGES)
    list.push(free)
    counts[free]++
  }
  owners.value = list
}
function saveOwners() { localStorage.setItem(storeKey.value, JSON.stringify(owners.value)) }

const charges = computed(() => SHRINE_NAMES.map((_, i) => SHRINE_CHARGES - owners.value.filter((o) => o === i).length))
const byShrine = computed(() => SHRINE_NAMES.map((_, i) => questions.value.filter((_, k) => owners.value[k] === i)))
const hintText = computed(() => props.entries.find((e) => e.kind === 'hint')?.a)
const relicState = computed(() => (props.game.hint_ready ? 'ready' : hintText.value ? 'taken' : 'hidden'))
const wrongGuesses = computed(() => props.entries.filter((e) => e.kind === 'guess' && !e.right).map((e) => e.q))
const left = computed(() => props.game.max - props.game.used)
const playing = computed(() => props.game.status === 'playing')
const hintIn = computed(() => Math.max(0, 10 - props.game.used))
const darkShrines = computed(() => charges.value.filter((c) => c <= 0).length)

watch(() => [props.game.id, questions.value.length], loadOwners, { immediate: true })
watch([charges, relicState], () => realm?.setState({ charges: charges.value, relic: relicState.value }), { deep: true })
watch(() => props.game.id, () => { talking.value = null; realm?.setTalking(null) })
// the picture reddens at the edges as the last five moves run out
const dangerLevel = () => (props.game.status === 'playing' && left.value <= 5 ? (6 - left.value) / 5 : 0)
watch([left, () => props.game.status], () => realm?.setDanger(dangerLevel()))

// ---------- talking ----------
const targetName = (t) => !t ? '' : t.type === 'shrine' ? `Shrine of ${SHRINE_NAMES[t.index]}` : t.type === 'relic' ? 'the relic' : "the Oracle's altar"
const promptText = computed(() => {
  const t = near.value
  if (!t || talking.value || !playing.value) return ''
  if (t.type === 'shrine') return charges.value[t.index] > 0 ? `Speak with the ${targetName(t)}` : `The ${targetName(t)} has gone dark`
  if (t.type === 'relic') return 'Take the relic'
  return 'Name the secret before the Oracle'
})

function talk() {
  if (!near.value || !playing.value || props.paused) return
  talking.value = { ...near.value }
  realm?.setTalking(talking.value)
  text.value = ''
  play('click')
  nextTick(() => field.value?.focus())
}
function leave() {
  if (!talking.value) return
  talking.value = null
  realm?.setTalking(null)
  field.value?.blur()
  canvas.value?.focus()
}

async function send() {
  const t = talking.value
  const words = text.value.trim()
  if (!t || props.busy || words.length < 2) return
  pendingText.value = words
  if (t.type === 'shrine') {
    if (charges.value[t.index] <= 0) return
    const before = questions.value.length
    const result = await props.ask(words)
    if (result && questions.value.length > before) {
      owners.value = [...owners.value.slice(0, before), t.index]
      saveOwners()
      realm?.pulse(t, questions.value.at(-1).a)
      text.value = ''
      if (charges.value[t.index] <= 0) setTimeout(() => { if (talking.value?.index === t.index) leave() }, 1600)
    }
  } else if (t.type === 'altar') {
    const result = await props.guess(words)
    if (result) {
      realm?.pulse(t, result.status === 'won' ? 'win' : 'wrong')
      text.value = ''
    }
  }
  pendingText.value = ''
  nextTick(() => field.value?.focus())
}

async function takeRelic() {
  if (props.busy) return
  const result = await props.hint()
  if (result) realm?.pulse({ type: 'altar' }, 'yes')
}

// ---------- keys and mouse ----------
const typing = () => document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA'
const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e', 'shift']

function onKeyDown(e) {
  if (props.paused) return
  const k = e.key.toLowerCase()
  if (typing()) {
    if (k === 'escape') { e.preventDefault(); leave() }
    return
  }
  if (document.querySelector('.backdrop')) return // a dialog (settings) is open
  if (MOVE_KEYS.includes(k)) { keys.add(k); if (k.startsWith('arrow')) e.preventDefault() }
  if (k === 'x') { e.preventDefault(); talking.value ? nextTick(() => field.value?.focus()) : talk() }
  else if (k === 'z' || k === 'escape') leave()
  else if (k === 'f') toggleFull()
  else if (k === 'j') journal.value = !journal.value
}
function onKeyUp(e) { keys.delete(e.key.toLowerCase()) }
function onBlur() { keys.clear() }

function onPointerDown(e) {
  drag = { x: e.clientX, id: e.pointerId }
  canvas.value?.setPointerCapture?.(e.pointerId)
  canvas.value?.focus()
}
function onPointerMove(e) {
  if (!drag) return
  realm?.rotate(e.clientX - drag.x)
  drag.x = e.clientX
  dragging = true
}
function onPointerUp() { drag = null; dragging = false }

// touch / click movement pad for people without a keyboard
const pad = reactive({ forward: false, back: false, left: false, right: false })

function toggleFull() {
  if (!document.fullscreenElement) root.value?.requestFullscreen?.().catch(() => {})
  else document.exitFullscreen?.()
}
function onFullChange() { full.value = document.fullscreenElement === root.value }

// ---------- minimap ----------
function drawMap(state) {
  const c = mapCanvas.value
  if (!c || !realm) return
  const g = c.getContext('2d')
  const S = c.width
  const L = realm.layout
  const k = (S / 2 - 8) / L.radius
  const X = (x) => S / 2 + x * k
  const Y = (z) => S / 2 + z * k
  g.clearRect(0, 0, S, S)
  g.fillStyle = 'rgba(10,4,6,.82)'
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.fill()
  g.strokeStyle = 'rgba(201,162,39,.6)'; g.lineWidth = 2; g.stroke()
  g.fillStyle = '#ff3a1a'
  g.beginPath(); g.arc(X(0), Y(0), 6, 0, Math.PI * 2); g.fill()
  L.shrines.forEach((s, i) => {
    const alive = charges.value[i] > 0
    g.fillStyle = alive ? '#8fe8ff' : '#3a3a44'
    g.beginPath(); g.arc(X(s.x), Y(s.z), 5, 0, Math.PI * 2); g.fill()
    if (alive) { g.fillStyle = '#d8f6ff'; g.font = '9px Georgia'; g.textAlign = 'center'; g.fillText(charges.value[i], X(s.x), Y(s.z) - 8) }
  })
  if (relicState.value === 'ready') {
    const pulse = 5 + Math.sin(performance.now() / 200) * 2
    g.fillStyle = '#ffc040'
    g.beginPath(); g.arc(X(L.relic.x), Y(L.relic.z), pulse, 0, Math.PI * 2); g.fill()
  }
  // the player: an arrow pointing where they face
  g.save()
  g.translate(X(state.x), Y(state.z))
  g.rotate(-state.heading + Math.PI)
  g.fillStyle = '#f2cf5b'
  g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill()
  g.restore()
}

// ---------- loop ----------
function frame(now) {
  raf = requestAnimationFrame(frame)
  const dt = last ? (now - last) / 1000 : 0.016
  last = now
  if (!realm) return
  const on = (...names) => names.some((n) => keys.has(n))
  const input = props.paused ? {} : {
    forward: on('w', 'arrowup') || pad.forward,
    back: on('s', 'arrowdown') || pad.back,
    left: on('a') || pad.left,
    right: on('d') || pad.right,
    turn: (on('q', 'arrowleft') ? 1 : 0) - (on('e', 'arrowright') ? 1 : 0),
    run: on('shift'),
    dragging
  }
  // arrow keys turn the view; A and D step sideways
  const state = realm.update(dt, input)
  const n = state.near
  if ((n?.type !== near.value?.type || n?.index !== near.value?.index)) {
    near.value = n
    if (talking.value && (!n || n.type !== talking.value.type || n.index !== talking.value.index)) leave()
  }
  sounds?.update(state)
  drawMap(state)
}

function fit() {
  const el = canvas.value
  if (el && realm) realm.resize(el.clientWidth, el.clientHeight)
}

onMounted(() => {
  try {
    realm = createRealm(canvas.value, { seed: props.game.id, still: window.matchMedia('(prefers-reduced-motion: reduce)').matches })
  } catch {
    noGl.value = true
    emit('failed')
    return
  }
  realm.setState({ charges: charges.value, relic: relicState.value })
  realm.setDanger(dangerLevel())
  fit()
  observer = new ResizeObserver(fit)
  observer.observe(canvas.value)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  document.addEventListener('fullscreenchange', onFullChange)
  raf = requestAnimationFrame(frame)
  window.dispatchEvent(new CustomEvent('tq:rest', { detail: true }))
  sounds = realmSounds()
  canvas.value.focus()
})
onBeforeUnmount(() => {
  window.dispatchEvent(new CustomEvent('tq:rest', { detail: false }))
  cancelAnimationFrame(raf)
  observer?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onBlur)
  document.removeEventListener('fullscreenchange', onFullChange)
  if (document.fullscreenElement === root.value) document.exitFullscreen?.()
  sounds?.stop()
  sounds = null
  realm?.dispose()
  realm = null
})
</script>

<template>
  <div ref="root" class="realm" :class="{ full }">
    <canvas ref="canvas" class="scene" tabindex="0" aria-label="The realm. Walk with W A S D, talk with X."
            @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp" />
    <div v-if="noGl" class="nogl panel">
      <h3>The realm cannot be drawn</h3>
      <p class="muted">Your browser or graphics driver has 3D (WebGL) turned off. Turn on hardware acceleration in the browser
        settings, update the graphics driver, or open the game in Chrome, Edge or Firefox, then reload the page.</p>
    </div>

    <!-- top bar -->
    <div class="hud top">
      <div class="stat">
        <small>Moves left</small>
        <b :class="{ low: left <= 5 }">{{ left }}<span>/{{ game.max }}</span></b>
      </div>
      <div class="stat">
        <small>Realm</small>
        <b class="cap">{{ game.category }}</b>
      </div>
      <div class="stat">
        <small>Shrines</small>
        <b>{{ SHRINE_NAMES.length - darkShrines }}<span> lit</span></b>
      </div>
      <div class="stat">
        <small>Relic</small>
        <b class="small-b">{{ relicState === 'ready' ? '✦ Revealed' : relicState === 'taken' ? 'Claimed' : `in ${hintIn}` }}</b>
      </div>
    </div>

    <canvas ref="mapCanvas" class="minimap" width="170" height="170" aria-label="Map" />

    <!-- what is close -->
    <Transition name="rise">
      <div v-if="promptText" class="prompt">
        <kbd v-if="near?.type !== 'shrine' || charges[near.index] > 0">X</kbd>{{ promptText }}
      </div>
    </Transition>

    <!-- talking -->
    <Transition name="rise">
      <div v-if="talking && playing" class="dialog card">
        <header>
          <h3>{{ talking.type === 'shrine' ? `Shrine of ${SHRINE_NAMES[talking.index]}` : talking.type === 'relic' ? 'The Relic' : "The Oracle's Altar" }}</h3>
          <span v-if="talking.type === 'shrine'" class="pips">
            <i v-for="k in 3" :key="k" :class="{ on: k <= charges[talking.index] }" />
          </span>
          <button class="ghost close" title="Leave (Z)" @click="leave">Leave <kbd>Z</kbd></button>
        </header>

        <template v-if="talking.type === 'shrine'">
          <ul class="said">
            <li v-for="(q, i) in byShrine[talking.index]" :key="i"><span class="q">{{ q.q }}</span><span class="a" :class="q.a">{{ RUNE[q.a] }}</span></li>
            <li v-if="pendingText && busy" class="q waiting">{{ pendingText }} <em>the spirit stirs…</em></li>
          </ul>
          <p v-if="!byShrine[talking.index].length" class="muted small">A spirit lingers here. It will answer three questions with yes, no, sometimes or unsure.</p>
          <form v-if="charges[talking.index] > 0" class="row" @submit.prevent="send">
            <input ref="field" v-model="text" maxlength="200" placeholder="Ask a yes / no question…" :disabled="busy" />
            <button :disabled="busy || text.trim().length < 2">Ask</button>
          </form>
          <p v-else class="muted small">The spirit has gone silent. Seek another shrine.</p>
        </template>

        <template v-else-if="talking.type === 'altar'">
          <p class="muted small">Speak the secret's name. A wrong name costs a move. You have {{ left }} {{ left === 1 ? 'move' : 'moves' }} left.</p>
          <p v-if="wrongGuesses.length" class="small">Not it: <s v-for="(g, i) in wrongGuesses" :key="i">{{ g }}</s></p>
          <form class="row" @submit.prevent="send">
            <input ref="field" v-model="text" maxlength="200" placeholder="It is…" :disabled="busy" />
            <button class="strike" :disabled="busy || text.trim().length < 2">🗡 Name it</button>
          </form>
        </template>

        <template v-else>
          <p v-if="hintText" class="hint">🕯 {{ hintText }}</p>
          <template v-else>
            <p class="muted small">A golden chalice hums with the Oracle's whisper. Taking it reveals one hint.</p>
            <button class="take" :disabled="busy" @click="takeRelic">{{ busy ? 'The relic speaks…' : '✦ Take the relic' }}</button>
          </template>
        </template>
      </div>
    </Transition>

    <!-- journal -->
    <Transition name="slide">
      <aside v-if="journal" class="journal card">
        <h3>📖 Journal <button class="ghost close" @click="journal = false">✕</button></h3>
        <p v-if="!questions.length && !hintText" class="muted small">Every answer the spirits give is written here.</p>
        <section v-for="(list, i) in byShrine" v-show="list.length" :key="i">
          <h4>Shrine of {{ SHRINE_NAMES[i] }}</h4>
          <ul class="said"><li v-for="(q, k) in list" :key="k"><span class="q">{{ q.q }}</span><span class="a" :class="q.a">{{ RUNE[q.a] }}</span></li></ul>
        </section>
        <p v-if="hintText" class="hint">🕯 {{ hintText }}</p>
        <p v-if="wrongGuesses.length" class="small">Not it: <s v-for="(g, i) in wrongGuesses" :key="i">{{ g }}</s></p>
      </aside>
    </Transition>

    <!-- end of the trial -->
    <div v-if="!playing" class="ended card">
      <p v-if="game.status === 'won'">You named <b>{{ game.answer }}</b> in {{ game.used }} moves.</p>
      <p v-else>The secret was <b>{{ game.answer }}</b>.</p>
      <button class="big" :disabled="busy" @click="emit('new-game')">⚔ New trial</button>
    </div>

    <div v-show="!talking" class="keys">
      <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span>
      <span><kbd>←</kbd><kbd>→</kbd> / drag look</span>
      <span><kbd>Shift</kbd> run</span>
      <span><kbd>X</kbd> talk</span>
      <span><kbd>Z</kbd> leave</span>
      <span><kbd>J</kbd> journal</span>
      <span><kbd>F</kbd> full screen</span>
    </div>

    <div class="pad" aria-label="Movement buttons">
      <button v-for="dir in ['forward', 'left', 'back', 'right']" :key="dir" :class="dir" type="button" :aria-label="dir"
              @pointerdown.prevent="pad[dir] = true" @pointerup="pad[dir] = false" @pointerleave="pad[dir] = false">
        {{ { forward: '▲', back: '▼', left: '◀', right: '▶' }[dir] }}
      </button>
      <button class="talk" type="button" :disabled="!near" @click="talking ? leave() : talk()">{{ talking ? 'Z' : 'X' }}</button>
    </div>
  </div>
</template>

<style scoped>
.realm { position: relative; width: min(1400px, 96vw); left: 50%; transform: translateX(-50%); height: calc(100vh - 150px); min-height: 520px; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; background: #0a0405; box-shadow: var(--shadow); user-select: none; }
.nogl { position: absolute; inset: 0; margin: auto; width: min(460px, 90%); height: fit-content; padding: 20px 24px; text-align: center; z-index: 5; }
.realm.full { width: 100vw; height: 100vh; left: 0; transform: none; border: 0; border-radius: 0; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; cursor: grab; touch-action: none; }
.scene:active { cursor: grabbing; }
.hud.top { position: absolute; top: 12px; left: 12px; display: flex; gap: 8px; pointer-events: none; }
.stat { background: rgba(10, 4, 6, .78); border: 1px solid var(--border); border-radius: 4px; padding: 6px 12px; min-width: 84px; }
.stat small { display: block; font-family: Cinzel, serif; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.stat b { font-family: Cinzel, serif; font-size: 20px; color: var(--bone); }
.stat b span { font-size: 12px; color: var(--muted); }
.stat b.low { color: var(--blood-bright); }
.stat .cap { text-transform: capitalize; font-size: 16px; }
.stat .small-b { font-size: 14px; color: var(--gold-bright); }
.minimap { position: absolute; top: 12px; right: 12px; width: 150px; height: 150px; pointer-events: none; }
.prompt { position: absolute; left: 50%; bottom: 84px; transform: translateX(-50%); background: rgba(10, 4, 6, .85); border: 1px solid var(--gold); border-radius: 4px; padding: 10px 18px; font-family: Cinzel, serif; font-weight: 700; letter-spacing: .06em; color: var(--bone); display: flex; gap: 10px; align-items: center; white-space: nowrap; pointer-events: none; }
.dialog { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); width: min(560px, calc(100% - 24px)); padding: 16px 18px; background: linear-gradient(180deg, rgba(26, 12, 14, .93), rgba(10, 5, 6, .95)); backdrop-filter: blur(4px); display: flex; flex-direction: column; gap: 10px; }
.dialog header, .journal h3 { display: flex; align-items: center; gap: 10px; margin: 0; }
.dialog h3 { margin: 0; font-size: 17px; }
.close { margin-left: auto; font-size: 12px; padding: 4px 8px; }
.pips { display: flex; gap: 5px; }
.pips i { width: 10px; height: 10px; border-radius: 50%; background: #1a1a20; border: 1px solid #4a5a66; }
.pips i.on { background: #8fe8ff; box-shadow: 0 0 8px #4ac8ff; border-color: #8fe8ff; }
.said { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; max-height: 150px; overflow-y: auto; }
.said li { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; padding: 4px 8px; background: rgba(255, 255, 255, .03); border-radius: 3px; }
.said .a { font-family: Cinzel, serif; font-weight: 700; white-space: nowrap; }
.a.yes { color: var(--gold-bright); }
.a.no { color: var(--blood-bright); }
.a.sometimes, .a.unsure, .a.unclear { color: #b9a4ff; }
.waiting em { color: var(--muted); }
.row { display: flex; gap: 8px; }
.row input { flex: 1; }
.strike { border-color: var(--gold); }
.take { align-self: flex-start; border-color: var(--gold); background: linear-gradient(180deg, #8a6a12, #3a2806); }
.hint { margin: 0; padding: 8px 10px; border-left: 3px solid var(--gold); background: rgba(201, 162, 39, .1); color: var(--gold-bright); }
.small { font-size: 13px; margin: 0; }
s { margin-left: 8px; color: var(--muted); }
.journal { position: absolute; top: 70px; left: 12px; bottom: 60px; width: min(320px, calc(100% - 24px)); overflow-y: auto; padding: 14px 16px; background: rgba(12, 6, 7, .92); }
.journal h3 { font-size: 16px; margin-bottom: 10px; }
.journal h4 { margin: 12px 0 6px; font-family: Cinzel, serif; font-size: 12px; letter-spacing: .1em; color: #8fe8ff; text-transform: uppercase; }
.ended { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); text-align: center; padding: 20px 28px; background: rgba(12, 6, 7, .9); }
.ended p { margin: 0 0 14px; font-size: 17px; }
.keys { position: absolute; left: 12px; bottom: 10px; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--muted); pointer-events: none; max-width: calc(100% - 200px); }
.keys kbd { margin-right: 2px; }
.pad { display: none; position: absolute; right: 14px; bottom: 14px; width: 150px; height: 150px; }
.pad button { position: absolute; width: 46px; height: 46px; padding: 0; font-size: 16px; background: rgba(20, 8, 10, .75); border-color: var(--border); }
.pad .forward { left: 52px; top: 0; }
.pad .back { left: 52px; bottom: 0; }
.pad .left { left: 0; top: 52px; }
.pad .right { right: 0; top: 52px; }
.pad .talk { left: 52px; top: 52px; border-color: var(--gold); }
@media (hover: none), (max-width: 760px) {
  .pad { display: block; }
  .keys { display: none; }
  .hud.top { flex-wrap: wrap; right: 120px; }
  .stat { min-width: 0; padding: 4px 8px; }
  .minimap { width: 100px; height: 100px; }
  .dialog { bottom: 170px; }
  .prompt { bottom: 175px; }
}
.rise-enter-active, .rise-leave-active { transition: opacity .2s, transform .2s; }
.rise-enter-from, .rise-leave-to { opacity: 0; transform: translate(-50%, 10px); }
.slide-enter-active, .slide-leave-active { transition: opacity .2s, transform .2s; }
.slide-enter-from, .slide-leave-to { opacity: 0; transform: translateX(-20px); }
</style>
