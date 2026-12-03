<script setup>
const { api, user } = useAuth()
const { toast } = useToast()
const rows = ref([])
const loading = ref(true)
const refreshing = ref(false)
const search = ref('')
const sortBy = ref('wins')
let timer = null

const SORTS = { wins: 'Victories', rate: 'Win rate', best: 'Swiftest' }

const ranked = computed(() => rows.value.map((r, i) => ({ ...r, rank: i + 1, rate: r.played ? Math.round((r.wins / r.played) * 100) : 0 })))
const sorted = computed(() => {
  const list = [...ranked.value]
  if (sortBy.value === 'rate') list.sort((a, b) => b.rate - a.rate || b.wins - a.wins)
  if (sortBy.value === 'best') list.sort((a, b) => (a.best ?? 99) - (b.best ?? 99) || b.wins - a.wins)
  return list
})
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return q ? sorted.value.filter((r) => r.username.toLowerCase().includes(q) || r.player_id.toLowerCase().includes(q)) : sorted.value
})
const podium = computed(() => {
  const top = ranked.value.slice(0, 3)
  return [top[1], top[0], top[2]].filter(Boolean)
})
const mine = computed(() => user.value && ranked.value.find((r) => r.player_id === user.value.player_id))

async function load(manual = false) {
  refreshing.value = true
  try {
    rows.value = await api('/leaderboard')
    if (manual) toast('The hall has been updated', 'success', 1800)
  } catch (e) {
    toast(e.message, 'error')
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

onMounted(() => {
  load()
  timer = setInterval(load, 30000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="page">
    <section class="card">
      <div class="head">
        <div>
          <h1>🏆 Hall of Champions</h1>
          <p class="muted">Warriors who bested the Oracle — ranked by victories, then by the swiftest kill. The hall updates every 30 seconds.</p>
        </div>
        <button class="icon refresh" :class="{ spin: refreshing }" aria-label="Refresh" title="Refresh" @click="load(true)">🔄</button>
      </div>

      <div v-if="loading" class="skeleton">
        <div v-for="n in 4" :key="n" class="sk-row" />
      </div>

      <div v-else-if="!rows.length" class="empty">
        <div class="empty-icon">🕸</div>
        <p>The hall stands empty. Be the first to claim glory.</p>
        <NuxtLink to="/"><button>⚔ Enter the arena</button></NuxtLink>
      </div>

      <template v-else>
        <div class="podium">
          <div v-for="p in podium" :key="p.player_id" class="step" :class="'r' + p.rank">
            <div class="medal">{{ ['👑', '⚔', '🛡'][p.rank - 1] }}</div>
            <Avatar :name="p.username" :seed="p.player_id" :size="p.rank === 1 ? 58 : 46" />
            <b class="p-name">{{ p.username }}</b>
            <small class="muted">{{ p.wins }} {{ p.wins === 1 ? 'victory' : 'victories' }}</small>
            <div class="block">{{ p.rank }}</div>
          </div>
        </div>

        <div v-if="mine" class="mine">
          <span>Your standing</span>
          <b>#{{ mine.rank }}</b>
          <span class="muted">{{ mine.wins }} {{ mine.wins === 1 ? 'win' : 'wins' }} · {{ mine.rate }}% win rate · best {{ mine.best ?? '–' }}</span>
        </div>

        <div class="controls">
          <input v-model="search" placeholder="🔍 Seek a warrior or mark…" />
          <div class="tabs" role="tablist">
            <button v-for="(label, key) in SORTS" :key="key" role="tab" :aria-selected="sortBy === key" :class="{ active: sortBy === key }" @click="sortBy = key">{{ label }}</button>
          </div>
        </div>

        <TransitionGroup tag="div" name="row" class="table">
          <div key="head" class="tr th">
            <span>#</span><span>Warrior</span><span>Wins</span><span>Trials</span><span>Rate</span><span>Best</span>
          </div>
          <div v-for="(r, i) in filtered" :key="r.player_id" class="tr" :class="{ me: user && r.player_id === user.player_id }" :style="{ transitionDelay: i * 0.02 + 's' }">
            <span class="rank">{{ r.rank <= 3 ? ['👑', '⚔', '🛡'][r.rank - 1] : r.rank }}</span>
            <span class="player">
              <Avatar :name="r.username" :seed="r.player_id" :size="34" />
              <span><b>{{ r.username }}</b><small class="muted id">{{ r.player_id }}</small></span>
            </span>
            <span><b>{{ r.wins }}</b></span>
            <span>{{ r.played }}</span>
            <span class="rate"><span class="rate-bar"><span :style="{ width: r.rate + '%' }" /></span>{{ r.rate }}%</span>
            <span>{{ r.best ?? '–' }}</span>
          </div>
        </TransitionGroup>
        <p v-if="!filtered.length" class="muted center">No players match “{{ search }}”.</p>
      </template>
    </section>
  </div>
</template>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 10px; }
.refresh { font-size: 20px; }
.spin { animation: spin .8s linear infinite; }
.skeleton { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
.sk-row { height: 52px; background: linear-gradient(90deg, rgba(255,255,255,.03), rgba(160,122,44,.18), rgba(255,255,255,.03)); background-size: 200% 100%; animation: shimmer 1.2s infinite; }
.empty { text-align: center; padding: 30px 0 10px; }
.empty-icon { font-size: 52px; }

.podium { display: flex; justify-content: center; align-items: flex-end; gap: 14px; margin: 24px 0 18px; }
.step { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 120px; animation: rise .6s backwards cubic-bezier(.2, 1.3, .4, 1); }
.step.r1 { animation-delay: .25s; }
.step.r2 { animation-delay: .1s; }
.step.r3 { animation-delay: .4s; }
.medal { font-size: 26px; }
.p-name { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.block { width: 100%; margin-top: 6px; border-radius: 2px; display: grid; place-items: center; color: #1a0e04; font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: 24px; border: 1px solid rgba(0, 0, 0, .6); box-shadow: inset 0 2px 0 rgba(255, 255, 255, .3), inset 0 -10px 20px rgba(0, 0, 0, .35), 0 10px 20px rgba(0, 0, 0, .6); }
.r1 .block { height: 96px; background: linear-gradient(180deg, #f2cf5b, #8a6414); box-shadow: inset 0 2px 0 rgba(255, 255, 255, .3), 0 0 30px rgba(242, 207, 91, .35); }
.r2 .block { height: 70px; background: linear-gradient(180deg, #b9b3a8, #4e4840); }
.r3 .block { height: 52px; background: linear-gradient(180deg, #b0603a, #4e1f0e); }

.mine { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 16px; background: rgba(179, 18, 27, .14); border: 1px solid rgba(179, 18, 27, .45); margin-bottom: 16px; font-family: Cinzel, serif; }
.mine b { font-size: 24px; color: var(--gold-bright); }
.controls { display: flex; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.controls input { flex: 1; min-width: 180px; }
.tabs { display: flex; background: rgba(0, 0, 0, .45); border: 1px solid var(--border); padding: 3px; gap: 3px; }
.tabs button { background: transparent; border-color: transparent; box-shadow: none; color: var(--muted); padding: 7px 12px; font-size: 12px; }
.tabs button.active { background: linear-gradient(180deg, #8f121a, #4a070b); color: var(--bone); border-color: #8a1a1a; }
.tabs button:hover:not(:disabled):not(.active) { background: transparent; color: var(--text); }

.table { display: flex; flex-direction: column; }
.tr { display: grid; grid-template-columns: 44px minmax(0, 1fr) 60px 64px 110px 50px; gap: 8px; align-items: center; padding: 10px 8px; border-bottom: 1px solid var(--border); border-radius: 10px; transition: background .2s; }
.tr:not(.th):hover { background: var(--soft); }
.th { font-size: 11px; color: var(--gold); text-transform: uppercase; letter-spacing: .15em; font-weight: 700; font-family: Cinzel, serif; }
.tr.me { background: rgba(179, 18, 27, .15); box-shadow: inset 3px 0 0 var(--blood-bright); }
.rank { font-size: 18px; font-weight: 700; text-align: center; }
.player { display: flex; align-items: center; gap: 10px; min-width: 0; }
.player > span { display: flex; flex-direction: column; min-width: 0; }
.player b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.id { font-family: ui-monospace, monospace; font-size: 11px; }
.rate { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.rate-bar { flex: 1; height: 6px; background: var(--border); border-radius: 4px; overflow: hidden; }
.rate-bar span { display: block; height: 100%; background: linear-gradient(90deg, var(--blood), var(--gold-bright)); border-radius: 4px; transition: width .6s; }
.center { text-align: center; }
.row-enter-active, .row-leave-active { transition: all .35s ease; }
.row-enter-from, .row-leave-to { opacity: 0; transform: translateX(-16px); }
.row-move { transition: transform .4s ease; }

@keyframes spin { to { transform: rotate(360deg); } }
@keyframes shimmer { to { background-position: -200% 0; } }
@keyframes rise { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: none; } }

@media (max-width: 600px) {
  .tr { grid-template-columns: 36px minmax(0, 1fr) 46px 46px; }
  .tr > span:nth-child(5), .tr > span:nth-child(6) { display: none; }
  .step { width: 92px; }
}
</style>
