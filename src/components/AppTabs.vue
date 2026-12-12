<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import gsap from 'gsap'
import { usePlayerStore } from '@/stores/player'
import { LOGO_FIGURES } from '@/lib/logoArt'

/** Abas Agenda/Foco/Planos/Diário: no topo (desktop) ou fixas embaixo (mobile). */
const props = defineProps<{ mode: 'top' | 'bottom' }>()

const TABS = [
  { to: '/agenda', label: 'Agenda', icon: LOGO_FIGURES.agenda.stroke },
  { to: '/foco', label: 'Foco', icon: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 12h.01' },
  { to: '/planos', label: 'Planos', icon: 'M3 6h18M3 12h18M3 18h12' },
  { to: '/diario', label: 'Diário', icon: 'M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM9 8h6M9 12h6' },
] as const

const route = useRoute()
const playerStore = usePlayerStore()
const nav = ref<HTMLElement | null>(null)
const indicator = ref<HTMLElement | null>(null)
const activeIndex = computed(() => TABS.findIndex(t => route.path === t.to || route.path.startsWith(`${t.to}/`)))

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
let placed = false
function moveIndicator(animate = true) {
  const el = indicator.value
  const link = nav.value?.querySelectorAll<HTMLElement>('.tab')[activeIndex.value]
  if (!el || !link) { if (el) gsap.set(el, { opacity: 0 }); return }
  const target = { x: link.offsetLeft, width: link.offsetWidth }
  if (!animate || !placed || reduced()) {
    gsap.killTweensOf(el)
    // Sem animação de deslize: só aparece (fade sob movimento reduzido)
    gsap.set(el, { ...target })
    gsap.to(el, { opacity: 1, duration: placed ? .15 : 0 })
  } else {
    gsap.to(el, { ...target, opacity: 1, duration: .25, ease: 'power2.out' })
  }
  placed = true
}
const onResize = () => moveIndicator(false)
watch(activeIndex, () => nextTick(() => moveIndicator()))

// Barra de baixo some com o bottom sheet aberto (body.sheet-lock) ou durante a prática
const sheetLocked = ref(false)
let observer: MutationObserver | null = null
// A largura das abas muda depois da montagem (fonte que chega tarde, zoom): mede de novo
let sizes: ResizeObserver | null = null
onMounted(() => {
  nextTick(() => moveIndicator())
  if (typeof ResizeObserver !== 'undefined') {
    sizes = new ResizeObserver(() => moveIndicator(false))
    if (nav.value) sizes.observe(nav.value)
    nav.value?.querySelectorAll('.tab').forEach((t) => sizes!.observe(t, { box: 'border-box' }))
  }
  window.addEventListener('resize', onResize)
  sheetLocked.value = document.body.classList.contains('sheet-lock')
  observer = new MutationObserver(() => { sheetLocked.value = document.body.classList.contains('sheet-lock') })
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] })
})
onUnmounted(() => {
  sizes?.disconnect()
  window.removeEventListener('resize', onResize)
  observer?.disconnect()
  if (indicator.value) gsap.killTweensOf(indicator.value)
})
const hidden = computed(() => props.mode === 'bottom' && (sheetLocked.value || playerStore.isPlaying))

// Altura ocupada pela barra de baixo: outras barras fixas (ex.: .mobile-bar) sobem junto
const mobileMq = window.matchMedia('(max-width: 768px)')
const isMobile = ref(mobileMq.matches)
const onMq = () => { isMobile.value = mobileMq.matches }
mobileMq.addEventListener('change', onMq)
watch([hidden, isMobile], () => {
  if (props.mode !== 'bottom') return
  const on = isMobile.value && !hidden.value
  document.documentElement.style.setProperty('--tabbar-h', on ? 'calc(64px + env(safe-area-inset-bottom))' : '0px')
}, { immediate: true })
onUnmounted(() => {
  mobileMq.removeEventListener('change', onMq)
  if (props.mode === 'bottom') document.documentElement.style.setProperty('--tabbar-h', '0px')
})
</script>

<template>
  <nav ref="nav" class="app-tabs" :class="[`is-${mode}`, { hidden }]" :inert="hidden || undefined" aria-label="Seções do app">
    <span ref="indicator" class="indicator" aria-hidden="true" />
    <RouterLink
      v-for="(t, i) in TABS"
      :key="t.to"
      :to="t.to"
      class="tab"
      :aria-keyshortcuts="['A', 'F', 'P', 'D'][i]"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="t.icon" /></svg>
      <span class="tab-label">{{ t.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.app-tabs { position: relative; display: flex; align-items: center; gap: 4px; }
.tab {
  position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 0 14px; border-radius: 999px; color: var(--text-muted);
  text-decoration: none; font-size: var(--fs-body); font-weight: 600; transition: color .15s;
}
.tab:hover { color: var(--text); }
.tab[aria-current='page'] { color: var(--text-strong); }
.indicator { position: absolute; left: 0; top: 50%; height: 44px; margin-top: -22px; width: 0; opacity: 0; border-radius: 999px; background: var(--surface-2); box-shadow: inset 0 0 0 1px var(--line-strong); }

/* Desktop: dentro do cabeçalho; mobile mostra só a barra de baixo */
.app-tabs.is-top { display: flex; }
.app-tabs.is-bottom { display: none; }

@media (max-width: 768px) {
  .app-tabs.is-top { display: none; }
  .app-tabs.is-bottom {
    display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 35; gap: 0;
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
    background: var(--surface-0); border-top: 1px solid var(--line);
    transition: transform .25s cubic-bezier(.16, 1, .3, 1), visibility 0s .25s;
  }
  .app-tabs.is-bottom.hidden { transform: translateY(100%); visibility: hidden; }
  .is-bottom .tab { flex: 1; flex-direction: column; gap: 2px; min-height: 52px; padding: 0 4px; font-size: var(--fs-caption); }
  .is-bottom .indicator { top: 6px; margin-top: 0; height: 52px; }
}
@media (prefers-reduced-motion: reduce) {
  .app-tabs.is-bottom { transition: none; }
}
</style>
