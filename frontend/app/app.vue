<script setup>
const { token, user, loadUser, logout } = useAuth()
const { sound, toggleSound, startAmbience } = useSettings()
const { scene, closeGate } = useGate()
const { loadSetup, openSetup } = useSetup()
const route = useRoute()
const menuOpen = ref(false)

watch(() => route.path, () => { menuOpen.value = false })
watch(token, async (value) => {
  if (value && !user.value) {
    try { await loadUser() } catch {}
  }
}, { immediate: true })

function wake() {
  startAmbience()
}
onMounted(() => {
  window.addEventListener('pointerdown', wake, { once: true })
  loadSetup()
})
onBeforeUnmount(() => window.removeEventListener('pointerdown', wake))
</script>

<template>
  <div class="shell">
    <ArenaBackground />
    <div class="grain" aria-hidden="true" />
    <nav v-if="token" class="nav">
      <NuxtLink to="/" class="brand"><span class="logo">ᛟ</span><span class="brand-text">Trial of Twenty</span></NuxtLink>
      <div class="links" :class="{ open: menuOpen }">
        <NuxtLink to="/">⚔ Arena</NuxtLink>
        <NuxtLink to="/leaderboard">🏆 Champions</NuxtLink>
        <NuxtLink to="/profile">📜 Dossier</NuxtLink>
        <button class="ghost mobile-only" @click="logout">Flee</button>
      </div>
      <div class="tools">
        <button class="icon" title="Settings" aria-label="Settings" @click="openSetup">⚙</button>
        <button class="icon" :title="sound ? 'Silence the arena' : 'Awaken the arena'" :aria-label="sound ? 'Mute sounds' : 'Turn sounds on'" @click="toggleSound">{{ sound ? '🔊' : '🔇' }}</button>
        <NuxtLink v-if="user" to="/profile" class="me" :title="user.player_id">
          <Avatar :name="user.username" :seed="user.player_id" :size="32" />
          <span class="me-name">{{ user.username }}</span>
        </NuxtLink>
        <button class="ghost desktop-only" @click="logout">Flee</button>
        <button class="icon mobile-only" aria-label="Menu" @click="menuOpen = !menuOpen">{{ menuOpen ? '✕' : '☰' }}</button>
      </div>
    </nav>
    <div v-else class="corner">
      <button class="icon" title="Settings" aria-label="Settings" @click="openSetup">⚙</button>
      <button class="icon" :aria-label="sound ? 'Mute sounds' : 'Turn sounds on'" @click="toggleSound">{{ sound ? '🔊' : '🔇' }}</button>
    </div>
    <main>
      <NuxtPage />
    </main>
    <Teleport to="body">
      <GateFight v-if="scene" :key="scene.id" :kind="scene.kind" :name="scene.name" @done="closeGate" />
    </Teleport>
    <SetupDialog />
    <Toasts />
  </div>
</template>

<style>
:root {
  --blood: #b3121b; --blood-bright: #ff2a2a; --blood-dark: #5a060b;
  --gold: #c9a227; --gold-bright: #f2cf5b; --bone: #e9dfc8;
  --blue: var(--blood); --blue-dark: var(--blood-dark); --purple: #7a2bb0; --orange: var(--gold);
  --green: var(--gold-bright); --red: var(--blood-bright);
  --bg: #050304; --bg2: #120607; --card: #130b0c; --text: #e9dfc8; --muted: #9a8c80;
  --border: rgba(160, 122, 44, .32); --soft: rgba(255, 255, 255, .04); --input: rgba(0, 0, 0, .55);
  --shadow: 0 14px 40px rgba(0, 0, 0, .75);
  color-scheme: dark;
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body { font-family: Georgia, 'Times New Roman', serif; color: var(--text); background: var(--bg); min-height: 100vh; }
main { position: relative; z-index: 1; max-width: 1060px; margin: 24px auto; padding: 0 16px 60px; }
h1, h2, h3 { font-family: Cinzel, serif; font-weight: 900; letter-spacing: .04em; color: var(--bone); text-shadow: 0 2px 12px rgba(0, 0, 0, .9); }
h1 { margin: 0 0 8px; }
h2 { margin: 0 0 14px; font-size: 19px; }
a { color: var(--gold-bright); }

.grain { position: fixed; inset: -50%; z-index: 2; pointer-events: none; opacity: .06; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); animation: grain .9s steps(4) infinite; }
@keyframes grain { 25% { transform: translate(-4%, 3%); } 50% { transform: translate(3%, -5%); } 75% { transform: translate(-2%, 4%); } }

.nav { position: sticky; top: 0; z-index: 40; display: flex; align-items: center; gap: 20px; padding: 10px 24px; background: linear-gradient(180deg, rgba(10, 4, 5, .95), rgba(10, 4, 5, .82)); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); box-shadow: 0 6px 24px rgba(0, 0, 0, .7); }
.brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--bone); font-family: 'Cinzel Decorative', serif; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
.logo { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; color: var(--gold-bright); background: radial-gradient(circle, #3a0a10, #0a0203); border: 2px solid var(--gold); font-size: 18px; box-shadow: 0 0 14px rgba(179, 18, 27, .5); transition: transform .4s; }
.brand:hover .logo { transform: rotate(180deg); }
.links { display: flex; gap: 4px; flex: 1; }
.links a { text-decoration: none; color: var(--muted); font-family: Cinzel, serif; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; font-size: 14px; padding: 8px 12px; border-bottom: 2px solid transparent; transition: color .2s, border-color .2s, text-shadow .2s; }
.links a:hover { color: var(--bone); text-shadow: 0 0 10px rgba(255, 120, 40, .6); }
.links a.router-link-exact-active { color: var(--gold-bright); border-bottom-color: var(--blood); }
.tools { display: flex; align-items: center; gap: 6px; }
.me { display: flex; align-items: center; gap: 8px; text-decoration: none; color: var(--bone); font-family: Cinzel, serif; font-weight: 700; padding: 4px 10px 4px 4px; border-radius: 999px; transition: background .2s; }
.me:hover { background: var(--soft); }
.corner { position: fixed; top: 14px; right: 14px; z-index: 40; }
.mobile-only { display: none; }
.nav a, .nav button { white-space: nowrap; }

.card { position: relative; background: linear-gradient(180deg, rgba(24, 12, 12, .5), rgba(10, 6, 7, .6)); backdrop-filter: blur(1.5px) saturate(1.3); -webkit-backdrop-filter: blur(1.5px) saturate(1.3); border: 1px solid var(--border); border-radius: 6px; padding: 24px; box-shadow: var(--shadow), inset 0 1px 0 rgba(255, 220, 150, .06), inset 0 0 40px rgba(0, 0, 0, .35); }
.card::before, .card::after { content: ''; position: absolute; width: 14px; height: 14px; border: 2px solid var(--gold); opacity: .7; pointer-events: none; }
.card::before { top: -1px; left: -1px; border-right: 0; border-bottom: 0; }
.card::after { bottom: -1px; right: -1px; border-left: 0; border-top: 0; }
.card.narrow { max-width: 420px; margin: 0 auto; }
.page { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }
.stack { display: flex; flex-direction: column; gap: 14px; }
label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-family: Cinzel, serif; font-weight: 700; letter-spacing: .06em; color: var(--bone); }
input { width: 100%; padding: 11px 12px; border: 1px solid var(--border); border-radius: 3px; font-size: 15px; font-family: Georgia, serif; font-weight: 400; letter-spacing: 0; background: var(--input); color: var(--text); transition: border-color .2s, box-shadow .2s; }
input::placeholder { color: #6e6258; }
input:focus { outline: none; border-color: var(--blood-bright); box-shadow: 0 0 0 3px rgba(179, 18, 27, .3), 0 0 18px rgba(179, 18, 27, .25); }
button { padding: 10px 18px; border: 1px solid #8a1a1a; border-radius: 3px; background: linear-gradient(180deg, #8f121a, #4a070b); color: var(--bone); font-family: Cinzel, serif; font-size: 14px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; cursor: pointer; transition: filter .2s, transform .1s, box-shadow .2s; box-shadow: inset 0 1px 0 rgba(255, 200, 180, .2), 0 4px 12px rgba(0, 0, 0, .6); }
button:hover:not(:disabled) { filter: brightness(1.25); box-shadow: inset 0 1px 0 rgba(255, 200, 180, .25), 0 0 18px rgba(255, 40, 30, .35); }
button:active:not(:disabled) { transform: scale(.97); }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible, a:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
button.ghost { background: transparent; border-color: transparent; color: var(--gold); padding: 8px 12px; box-shadow: none; }
button.ghost:hover:not(:disabled) { background: var(--soft); filter: none; }
button.icon { background: transparent; border-color: transparent; padding: 7px 9px; font-size: 18px; line-height: 1; color: var(--text); box-shadow: none; text-transform: none; }
button.icon:hover:not(:disabled) { background: var(--soft); filter: none; }
button.big { padding: 15px 34px; font-size: 17px; letter-spacing: .14em; border-color: var(--gold); background: linear-gradient(180deg, #a3141d, #4a070b); box-shadow: inset 0 1px 0 rgba(255, 220, 180, .3), 0 0 0 1px #000, 0 10px 30px rgba(179, 18, 27, .45); animation: emberPulse 2.4s ease-in-out infinite; }
@keyframes emberPulse { 50% { box-shadow: inset 0 1px 0 rgba(255, 220, 180, .3), 0 0 0 1px #000, 0 10px 40px rgba(255, 50, 30, .65); } }
.error { color: #ff6b6b; font-weight: 600; }
.success { color: var(--gold-bright); font-weight: 600; }
.muted { color: var(--muted); }
.links-row { text-align: center; font-size: 14px; }
kbd { font-family: ui-monospace, monospace; font-size: 11px; padding: 2px 6px; border-radius: 3px; border: 1px solid var(--border); border-bottom-width: 2px; background: rgba(0, 0, 0, .5); color: var(--bone); }
::selection { background: var(--blood); color: #fff; }
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: #3a2018; border-radius: 4px; }
::-webkit-scrollbar-track { background: transparent; }

.page-enter-active, .page-leave-active { transition: opacity .3s ease, transform .3s ease, filter .3s ease; }
.page-enter-from { opacity: 0; transform: scale(.98); filter: blur(4px); }
.page-leave-to { opacity: 0; transform: scale(1.02); filter: blur(4px); }

@media (max-width: 980px) {
  .brand-text, .me-name { display: none; }
}
@media (max-width: 760px) {
  .nav { padding: 10px 14px; gap: 10px; flex-wrap: wrap; }
  .brand-text, .me-name, .desktop-only { display: none; }
  .mobile-only { display: inline-block; }
  .tools { margin-left: auto; }
  .links { display: none; order: 3; flex-basis: 100%; flex-direction: column; padding-top: 8px; }
  .links.open { display: flex; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
}
</style>
