<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { INSTRUMENTS } from '@/types'
import type { Instrument, Trail } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { useAuthStore } from '@/stores/auth'
import { useStartScreen } from '@/composables/useStartScreen'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'

/** Página inicial: escolhe em qual trilha entrar (ou deixa sempre abrir na última). */
const trails = useTrailsStore()
const auth = useAuthStore()
const { alwaysLast, setAlwaysLast, closeLauncher } = useStartScreen()

const lastId = computed(() => trails.activeTrail?.id ?? null)
const firstName = computed(() => auth.user?.displayName?.split(' ')[0] ?? '')
const greeting = computed(() => {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
})

const groups = computed(() => {
  let n = 0
  return INSTRUMENTS
    .map(i => ({
      ...i,
      trails: trails.visibleByInstrument(i.id).map(t => ({ t, order: n++ })),
    }))
    .filter(g => g.trails.length > 0)
})

function progress(t: Trail) {
  const total = t.nodes.length
  const done = t.nodes.filter(n => n.completed).length
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 }
}

const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const chosen = ref<string | null>(null)
const ripple = ref<{ id: string; x: number; y: number; k: number } | null>(null)
let timer = 0

function enter(t: Trail, e?: MouseEvent) {
  if (chosen.value) return
  const el = e?.currentTarget as HTMLElement | undefined
  if (el && e) {
    const r = el.getBoundingClientRect()
    ripple.value = { id: t.id, x: e.clientX - r.left, y: e.clientY - r.top, k: Date.now() }
  }
  chosen.value = t.id
  timer = window.setTimeout(() => {
    trails.activate(t.id)
    closeLauncher()
  }, reduced ? 0 : 560)
}

function continueLast() {
  const t = trails.activeTrail
  if (t) enter(t)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && document.activeElement === document.body) continueLast()
}
onMounted(() => document.addEventListener('keydown', onKey))
onUnmounted(() => { document.removeEventListener('keydown', onKey); window.clearTimeout(timer) })

const icon = (i: Instrument) => INSTRUMENT_ICONS[i]
</script>

<template>
  <main class="launcher" :class="{ leaving: chosen }">
    <div class="glow g1" aria-hidden="true" />
    <div class="glow g2" aria-hidden="true" />

    <header class="hero">
      <p class="hello">{{ greeting }}{{ firstName ? `, ${firstName}` : '' }}</p>
      <h1>Qual trilha vamos praticar hoje?</h1>
      <button v-if="trails.activeTrail" type="button" class="continue" @click="continueLast">
        <span class="play" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z" /></svg>
        </span>
        Continuar em <strong>{{ trails.activeTrail.name }}</strong>
      </button>
    </header>

    <section v-for="(g, gi) in groups" :key="g.id" class="group" :style="{ '--gi': gi }">
      <h2>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="icon(g.id)" /></svg>
        {{ g.label }}
      </h2>
      <div class="grid">
        <button
          v-for="{ t, order } in g.trails"
          :key="t.id"
          type="button"
          class="card"
          :class="{ last: t.id === lastId, chosen: chosen === t.id, dim: chosen && chosen !== t.id }"
          :style="{ '--i': order }"
          :aria-label="`Entrar na trilha ${t.name}`"
          @click="enter(t, $event)"
        >
          <span v-if="ripple?.id === t.id" :key="ripple.k" class="ripple" :style="{ left: `${ripple.x}px`, top: `${ripple.y}px` }" aria-hidden="true" />
          <span class="icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="icon(t.instrument)" /></svg>
          </span>
          <span class="body">
            <span class="name">{{ t.name }}</span>
            <span class="meta">
              <span v-if="t.origin === 'ai'" class="tag ai">IA</span>
              <span v-else-if="t.origin === 'manual'" class="tag">Minha</span>
              {{ progress(t).done }}/{{ progress(t).total }} etapas hoje
            </span>
            <span class="bar" aria-hidden="true"><span :style="{ width: `${progress(t).pct}%` }" /></span>
          </span>
          <span v-if="t.id === lastId" class="badge">Última</span>
          <svg class="arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </div>
    </section>

    <label class="always">
      <input type="checkbox" :checked="alwaysLast" @change="setAlwaysLast(($event.target as HTMLInputElement).checked)" />
      <span class="box" aria-hidden="true">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10" /></svg>
      </span>
      Sempre abrir na última trilha
      <small>Dá para mudar depois no menu da conta</small>
    </label>
  </main>
</template>

<style scoped>
.launcher {
  position: relative; flex: 1; overflow-y: auto; overflow-x: hidden;
  padding: 48px 24px 64px; display: flex; flex-direction: column; align-items: center; gap: 28px;
}
.glow { position: absolute; width: 520px; height: 520px; border-radius: 50%; filter: blur(90px); opacity: .18; pointer-events: none; animation: float 14s ease-in-out infinite alternate; }
.g1 { background: var(--accent); top: -260px; left: -120px; }
.g2 { background: var(--purple); bottom: -280px; right: -160px; animation-delay: -6s; }
@keyframes float { to { transform: translate(60px, 40px) scale(1.15); } }

.hero { text-align: center; max-width: 640px; animation: rise .6s cubic-bezier(.2,.7,.2,1) both; }
.hello { color: var(--accent-ink); font-weight: 600; margin: 0 0 6px; letter-spacing: .02em; }
.hero h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(1.6rem, 4vw, 2.4rem); line-height: 1.15; margin: 0 0 20px; color: var(--text-strong); }
.continue {
  display: inline-flex; align-items: center; gap: 10px; padding: 10px 18px 10px 10px; border-radius: 999px;
  background: var(--accent); color: var(--on-accent); border: 0; font: inherit; font-weight: 500; cursor: pointer;
  box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 50%, transparent); animation: pulse 2.4s ease-out 1s infinite;
  transition: transform .18s cubic-bezier(.2,.7,.2,1);
}
.continue:hover { transform: translateY(-2px) scale(1.02); }
.continue:active { transform: scale(.96); }
.continue .play { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--on-accent); color: var(--accent); }
@keyframes pulse { 70% { box-shadow: 0 0 0 14px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }

.group { width: 100%; max-width: 880px; animation: rise .5s cubic-bezier(.2,.7,.2,1) both; animation-delay: calc(120ms + var(--gi) * 60ms); }
.group h2 { display: flex; align-items: center; gap: 8px; font-size: .8rem; text-transform: uppercase; letter-spacing: .08em; color: var(--text-muted); margin: 0 0 10px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }

.card {
  position: relative; overflow: hidden; display: flex; align-items: center; gap: 14px; text-align: left;
  padding: 16px; border-radius: 16px; border: 1px solid var(--line-2); color: var(--text); font: inherit; cursor: pointer;
  background: color-mix(in srgb, var(--surface-1) 80%, transparent); backdrop-filter: blur(12px);
  animation: pop .55s cubic-bezier(.2,.9,.3,1.2) both; animation-delay: calc(180ms + var(--i) * 55ms);
  transition: transform .22s cubic-bezier(.2,.7,.2,1), border-color .2s, box-shadow .22s, opacity .3s, filter .3s;
}
.card:hover { transform: translateY(-3px); border-color: var(--line-strong); box-shadow: 0 10px 30px -12px rgba(0,0,0,.6); }
.card:hover .arrow { transform: translateX(3px); opacity: 1; }
.card:hover .icon { transform: rotate(-8deg) scale(1.08); }
.card:active { transform: scale(.97); }
.card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.card.last { border-color: var(--accent-line); background: color-mix(in srgb, var(--accent-tint) 85%, transparent); }
.card.chosen { animation: chosen .56s cubic-bezier(.2,.7,.2,1) forwards; border-color: var(--accent); z-index: 1; }
.card.dim { opacity: 0; transform: scale(.94) translateY(8px); filter: blur(2px); pointer-events: none; }

.icon { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: var(--surface-2); color: var(--accent-ink); transition: transform .25s cubic-bezier(.2,.9,.3,1.3); }
.body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.name { font-weight: 600; color: var(--text-strong); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta { display: flex; align-items: center; gap: 6px; font-size: .8rem; color: var(--text-muted); }
.tag { font-size: .68rem; padding: 1px 6px; border-radius: 6px; background: var(--surface-2); color: var(--text-soft); }
.tag.ai { background: var(--purple-tint); color: var(--purple-soft); }
.bar { height: 4px; border-radius: 4px; background: var(--line-2); overflow: hidden; margin-top: 4px; }
.bar span { display: block; height: 100%; border-radius: inherit; background: var(--ok); transform-origin: left; animation: grow .9s cubic-bezier(.2,.7,.2,1) both; animation-delay: calc(400ms + var(--i) * 55ms); }
.badge { position: absolute; top: 8px; right: 10px; font-size: .66rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--on-accent); background: var(--accent); padding: 2px 7px; border-radius: 999px; }
.arrow { flex: none; color: var(--text-muted); opacity: .5; transition: transform .2s, opacity .2s; }
.card.last .arrow { margin-top: 14px; }

.ripple { position: absolute; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: var(--accent); opacity: .35; pointer-events: none; animation: ripple .6s ease-out forwards; }

.always { position: relative; display: grid; grid-template-columns: auto 1fr; column-gap: 10px; align-items: center; cursor: pointer; color: var(--text-soft); animation: rise .5s ease-out both; animation-delay: .5s; user-select: none; }
.always small { grid-column: 2; color: var(--text-dim); font-size: .75rem; }
.always input { position: absolute; opacity: 0; pointer-events: none; }
.box { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; border: 1.5px solid var(--line-strong); color: var(--on-accent); transition: background-color .18s, border-color .18s, transform .18s cubic-bezier(.2,.9,.3,1.5); }
.box svg { stroke-dasharray: 24; stroke-dashoffset: 24; transition: stroke-dashoffset .25s ease-out .05s; }
.always input:checked + .box { background: var(--accent); border-color: var(--accent); transform: scale(1.1); }
.always input:checked + .box svg { stroke-dashoffset: 0; }
.always input:focus-visible + .box { outline: 2px solid var(--accent); outline-offset: 2px; }
.always:active .box { transform: scale(.85); }

.leaving .hero, .leaving .always, .leaving .group h2 { opacity: 0; transform: translateY(-10px); transition: opacity .3s, transform .3s; }

@keyframes rise { from { opacity: 0; transform: translateY(14px); } }
@keyframes pop { from { opacity: 0; transform: translateY(18px) scale(.96); } }
@keyframes grow { from { transform: scaleX(0); } }
@keyframes ripple { to { transform: scale(40); opacity: 0; } }
@keyframes chosen {
  30% { transform: scale(1.04); box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 35%, transparent), 0 20px 50px -10px color-mix(in srgb, var(--accent) 40%, transparent); }
  100% { transform: scale(1.02) translateY(-6px); opacity: 0; filter: blur(2px); }
}

@media (max-width: 640px) {
  .launcher { padding: 28px 16px 48px; gap: 22px; }
  .grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .launcher *, .launcher { animation: none !important; transition: none !important; }
}
</style>
