<script setup>
defineProps({ title: { type: String, required: true }, subtitle: { type: String, default: '' }, icon: { type: String, default: 'ᛟ' } })
</script>

<template>
  <div class="auth">
    <div class="head">
      <p class="game">Trial of Twenty</p>
      <div class="sigil"><span>{{ icon }}</span></div>
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="sub">{{ subtitle }}</p>
    </div>
    <section class="card narrow">
      <slot />
    </section>
  </div>
</template>

<style scoped>
.auth { position: relative; padding: 10px 0 20px; }
.head { text-align: center; margin-bottom: 20px; }
.game { font-family: 'Cinzel Decorative', serif; font-weight: 900; font-size: 15px; letter-spacing: .35em; text-transform: uppercase; color: var(--gold); margin: 0 0 14px; text-shadow: 0 0 14px rgba(201, 162, 39, .4); }
.sigil { width: 76px; height: 76px; margin: 0 auto 14px; border-radius: 50%; display: grid; place-items: center; font-size: 32px; color: var(--gold-bright); background: radial-gradient(circle at 40% 35%, #4a0c12, #0a0203 70%); border: 2px solid var(--gold); box-shadow: 0 0 0 4px rgba(0, 0, 0, .6), 0 0 34px rgba(179, 18, 27, .6); animation: sigil 3s ease-in-out infinite; }
.sigil span { animation: flicker 4s infinite; }
.head h1 { font-size: clamp(26px, 4vw, 34px); text-transform: uppercase; letter-spacing: .08em; }
.sub { margin: 4px 0 0; color: var(--muted); font-style: italic; }
@keyframes sigil { 50% { box-shadow: 0 0 0 4px rgba(0, 0, 0, .6), 0 0 50px rgba(255, 40, 30, .75); } }
@keyframes flicker { 0%, 100% { opacity: 1; } 47% { opacity: 1; } 48% { opacity: .4; } 50% { opacity: 1; } 52% { opacity: .6; } 53% { opacity: 1; } }
</style>
