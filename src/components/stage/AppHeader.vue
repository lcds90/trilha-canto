<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
import { useLogoState } from '@/composables/useLogoState'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKeyboardCapture } from '@/composables/useKeyboardCapture'
import { useAuthStore } from '@/stores/auth'
import { useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { useTrailsStore } from '@/stores/trails'
import InstrumentPicker from '@/components/stage/InstrumentPicker.vue'
import { INSTRUMENTS } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import type { Instrument } from '@/types'
import { usePlayerStore } from '@/stores/player'
import StreakHistoryModal from '@/components/StreakHistoryModal.vue'
import AppTabs from '@/components/AppTabs.vue'

const props = defineProps<{ showShortcuts: boolean }>()
const emit = defineEmits<{ (e: 'update:showShortcuts', v: boolean): void }>()

const route = useRoute()
// Modo Teclado do afinador: as teclas tocam notas e os atalhos ficam desativados
const { captured: keysCaptured } = useKeyboardCapture()
// Troca "H" ↔ "Notas": anima a largura do botão (FLIP) para não dar salto
const shortcutsBtn = ref<HTMLButtonElement | null>(null)
watch(keysCaptured, async () => {
  const el = shortcutsBtn.value
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = el.getBoundingClientRect().width
  await nextTick()
  const to = el.getBoundingClientRect().width
  if (Math.abs(from - to) < 1) return
  el.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' })
}, { flush: 'pre' })
const router = useRouter()
const authStore = useAuthStore()
const brandHover = ref(false)
const logo = useLogoState()
const streakStore = useStreakStore()
const routineStore = useRoutineStore()
const trailsStore = useTrailsStore()

// Seletor de instrumento (atalho I); sem trilha visível → pede a página de trilhas
const pickerOpen = ref(false)
const instrumentBtn = ref<HTMLButtonElement | null>(null)
watch(pickerOpen, (o) => { if (!o) nextTick(() => instrumentBtn.value?.focus()) })
const instrumentLabel = computed(() => INSTRUMENTS.find(i => i.id === trailsStore.activeInstrument)?.label ?? '')
function chooseInstrument(i: Instrument) {
  pickerOpen.value = false
  if (trailsStore.visibleByInstrument(i).length === 0) { trailsStore.openTrailsPage(i); return }
  trailsStore.setInstrument(i)
}
const playerStore = usePlayerStore()

// Ofensiva conta dias; o que importa agora é o progresso de hoje
const stagesTotal = computed(() => routineStore.nodes.length)
const stagesDone = computed(() => routineStore.nodes.filter(n => n.completed).length)
const litToday = computed(() => stagesTotal.value > 0 && stagesDone.value === stagesTotal.value)
// Chama acesa quando o dia de hoje já conta para a ofensiva (≥1 etapa concluída)
const flameLit = computed(() => !!streakStore.todayRecord)
const plural = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`
const streakTip = computed(() =>
  `Recorde: ${plural(streakStore.longestStreak)} · ${plural(streakStore.history.length)} ${streakStore.history.length === 1 ? 'praticado' : 'praticados'} no total`)
const streakText = computed(() => {
  const n = streakStore.currentStreak
  if (n === 0) return 'Comece hoje'
  return `${n} ${n === 1 ? 'dia' : 'dias'}`
})
// Telas navegáveis do cabeçalho; RouterLink marca a atual com .is-current e aria-current="page"
const MODE_LINKS = [
  { to: '/foco', label: 'Foco', tip: 'Foco', icon: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z' },
  { to: '/afinador', label: 'Afinador em tela cheia', tip: 'Afinador', icon: 'M9 2v8a3 3 0 0 0 6 0V2M12 13v9M9 22h6' },
  { to: '/metronomo', label: 'Metrônomo em tela cheia', tip: 'Metrônomo', icon: 'M9 3h6l4 18H5L9 3zM12 16l5-9M7 16h10' },
] as const
// Afinador, Metrônomo, Instrumento (e seus atalhos 1/2/3/I) só existem na aba Foco e nas suas telas cheias
// Na tela de Foco a aba "Foco" já está ativa; o atalho só aparece nas telas cheias, como caminho de volta. Atalhos 1/2/3 seguem a ordem original.
const modeLinks = computed(() => MODE_LINKS.map((m, i) => ({ ...m, key: i + 1 })).filter(m => !(m.to === '/foco' && route.name === 'foco')))
const inFocusArea = computed(() => route.name === 'foco' || route.name === 'afinador' || route.name === 'metronomo')
watch(inFocusArea, on => { if (!on) pickerOpen.value = false })
// Painel da ofensiva; clique fora ou Esc fecha
type Panel = 'streak' | null
const openPanel = ref<Panel>(null)
const streakOpen = computed(() => openPanel.value === 'streak')
function toggle(p: Exclude<Panel, null>) {
  openPanel.value = openPanel.value === p ? null : p
}
function close() { openPanel.value = null }
function openShortcuts() {
  close()
  emit('update:showShortcuts', true)
}

const streakBtn = ref<HTMLElement | null>(null)
function onDocPointerDown(e: PointerEvent) {
  // A ofensiva é um modal: ele mesmo cuida do fechamento
  if (!openPanel.value || openPanel.value === 'streak') return
  const t = e.target as Node
  const inside = [streakBtn.value].some(el => el?.contains(t))
  if (!inside) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openPanel.value) close()
  // Nas telas cheias o StageView não está montado: o próprio cabeçalho fecha a ajuda
  else if (e.key === 'Escape' && props.showShortcuts && route.name !== 'foco') emit('update:showShortcuts', false)
  else goToModeByKey(e)
}
// Atalhos 1/2/3: trocam entre Foco, Afinador e Metrônomo (só na aba Foco e suas telas cheias)
function goToModeByKey(e: KeyboardEvent) {
  if (keysCaptured.value || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  const t = e.target as HTMLElement
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return
  // Edição da rotina/card aberta: não sai da tela no meio da edição
  if (playerStore.routineEditing || playerStore.editingCardId) return
  if (e.key.toLowerCase() === 'i' && inFocusArea.value && !pickerOpen.value) { close(); pickerOpen.value = true; return }
  const byLetter: Record<string, string> = { a: '/agenda', f: '/foco', p: '/planos', d: '/diario' }
  const byDigit = inFocusArea.value ? MODE_LINKS[Number(e.key) - 1]?.to : undefined
  const dest = byLetter[e.key.toLowerCase()] ?? byDigit
  if (!dest || route.path === dest) return
  close()
  emit('update:showShortcuts', false)
  router.push(dest)
}
onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
  document.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onKey)
})

// A foto do Google chega depois do resto: mostra a inicial e troca sem salto
const photoLoaded = ref(false)
const photoFailed = ref(false)

const firstName = computed(() => authStore.user?.displayName?.split(' ')[0] ?? '')
const initial = computed(() => (firstName.value || authStore.user?.email || '?').charAt(0).toUpperCase())
const greeting = computed(() => (firstName.value ? `Olá, ${firstName.value}` : 'Trilha de Canto'))

// Uma tecla por linha, em grupos: o leitor acha o atalho pela tarefa
const SHORTCUT_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  { title: 'Prática', items: [
    ['Espaço', 'Tocar / pausar o vídeo'],
    ['←', 'Card anterior'],
    ['→', 'Próximo card'],
    ['C', 'Marcar card como feito'],
    ['E', 'Editar card'],
    ['I', 'Trocar instrumento'],
  ] },
  { title: 'Ferramentas', items: [
    ['M', 'Ligar / desligar metrônomo'],
    ['T', 'Iniciar / pausar timer'],
    ['V', 'Ativar / desativar voz'],
  ] },
  { title: 'Telas', items: [
    ['1', 'Ir para o Foco'],
    ['2', 'Ir para o Afinador'],
    ['3', 'Ir para o Metrônomo'],
    ['A', 'Ir para a Agenda'],
    ['F', 'Ir para o Foco'],
    ['P', 'Ir para os Planos'],
    ['D', 'Ir para o Diário'],
  ] },
  { title: 'Geral', items: [
    ['H', 'Mostrar esta ajuda'],
    ['Esc', 'Fechar edição / diálogos'],
  ] },
]
// Fora do Foco, a ajuda omite o que só existe lá: ferramentas, atalhos do card, instrumento e 1/2/3
const FOCUS_ONLY_KEYS = ['1', '2', '3', 'I', 'Espaço', '←', '→', 'C', 'E']
const shortcutGroups = computed(() => inFocusArea.value
  ? SHORTCUT_GROUPS
  : SHORTCUT_GROUPS
    .filter(g => g.title !== 'Ferramentas')
    .map(g => ({ ...g, items: g.items.filter(([k]) => !FOCUS_ONLY_KEYS.includes(k)) }))
    .filter(g => g.items.length > 0))
</script>

<template>
  <header class="app-header" :class="{ 'picker-open': pickerOpen }">
    <div
      class="brand"
      :title="logo.label ?? undefined"
      :aria-label="logo.label ?? undefined"
      :role="logo.label ? 'img' : undefined"
      @mouseenter="brandHover = true"
      @mouseleave="brandHover = false"
    >
      <AppLogo :play="brandHover" :done="playerStore.activeNode?.completed" :state="logo" />
      <span class="greet" v-tooltip="greeting">{{ greeting }}</span>
    </div>

    <AppTabs mode="top" class="header-tabs" />

    <div class="actions">
      <button
        ref="streakBtn"
        type="button"
        class="streak-pill"
        :class="{ lit: litToday }"
        aria-haspopup="dialog"
        :aria-label="`Ofensiva: ${streakText}. Hoje: ${stagesDone} de ${stagesTotal} etapas. ${streakTip}.`"
        @click="toggle('streak')"
      >
        <svg class="flame" :class="{ on: flameLit }" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22c4 0 7-2.7 7-7 0-3-1.6-5.4-3.3-7.2-.4 1.6-1.3 2.7-2.7 3.2.3-3.3-1-6.4-3.5-9-.1 3-1.4 5-3.1 6.9C4.9 10.4 5 12.4 5 15c0 4.3 3 7 7 7Z" /></svg>
        <strong>{{ streakText }}</strong>
        <span class="today"><span class="hide-sm">hoje </span><b class="done-n" :class="{ some: stagesDone > 0 }">{{ stagesDone }}</b>/{{ stagesTotal }}</span>
        <span class="pill-tip" role="tooltip">{{ streakTip }}</span>
      </button>

      <!-- Telas do app: Lições (rotina), Afinador e Metrônomo em tela cheia.
           Um só grupo segmentado, para caber no cabeçalho do celular sem apertar. -->
      <Transition name="mode-fade">
      <nav v-if="inFocusArea" class="mode-nav" aria-label="Telas">
        <RouterLink
          v-for="m in modeLinks"
          :key="m.to"
          :to="m.to"
          class="mode-btn"
          exact-active-class="is-current"
          :aria-label="m.label"
          :aria-keyshortcuts="String(m.key)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="m.icon" /></svg>
          <span class="mode-tip" aria-hidden="true">{{ m.tip }} <kbd v-if="!keysCaptured" class="hide-sm">{{ m.key }}</kbd></span>
        </RouterLink>
      </nav>
      </Transition>

      <button
        type="button"
        ref="shortcutsBtn"
        class="icon-btn shortcuts-btn"
        :class="{ captured: keysCaptured }"
        :aria-label="keysCaptured ? 'Atalhos de teclado desativados: o teclado está tocando notas no afinador' : 'Atalhos de teclado (H)'"
        v-tooltip="keysCaptured ? 'Atalhos desativados: o teclado está tocando notas' : 'Atalhos de teclado (H)'"
        @click="openShortcuts"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /><path v-if="keysCaptured" d="M3 3l18 18" /></svg>
        <kbd v-if="!keysCaptured" class="hide-sm">H</kbd>
        <span v-else class="hide-sm keys-off">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
          Notas
        </span>
      </button>

      <Transition name="mode-fade">
      <div v-if="inFocusArea" class="instrument-wrap">
        <button
          ref="instrumentBtn"
          type="button"
          class="icon-btn instrument-btn"
          :aria-label="`Instrumento: ${instrumentLabel} (I)`"
          :aria-expanded="pickerOpen"
          aria-haspopup="listbox"
          v-tooltip="`Instrumento (I)`"
          @click="pickerOpen = !pickerOpen"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[trailsStore.activeInstrument]" /></svg>
          <span class="hide-sm">{{ instrumentLabel }}</span>
        </button>
        <InstrumentPicker v-if="pickerOpen" @close="pickerOpen = false" @select="chooseInstrument" @trails="i => { pickerOpen = false; trailsStore.openTrailsPage(i) }" />
      </div>
      </Transition>

      <div class="account">
        <router-link
          v-if="authStore.user"
          to="/perfil"
          class="avatar"
          :class="{ pending: authStore.user.photoURL && !photoLoaded && !photoFailed, done: playerStore.activeNode?.completed }"
          :aria-label="`Conta: ${authStore.user.email ?? ''}. Abrir perfil e ajustes`"
        >
          <span v-if="!photoLoaded" class="avatar-initial">{{ initial }}</span>
          <img
            v-if="authStore.user.photoURL && !photoFailed"
            :src="authStore.user.photoURL"
            :class="{ loaded: photoLoaded }"
            alt=""
            referrerpolicy="no-referrer"
            @load="photoLoaded = true"
            @error="photoFailed = true"
          />
        </router-link>
      </div>
    </div>

    <StreakHistoryModal v-if="streakOpen" @close="close" />

    <div v-if="showShortcuts" class="dialog-backdrop" @click.self="emit('update:showShortcuts', false)">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <h2 id="shortcuts-title">Atalhos de teclado</h2>
        <p v-if="keysCaptured" class="captured-note">
          Desativados agora: no modo Teclado do afinador, as teclas tocam notas
          (<kbd>A</kbd>…<kbd>;</kbd>, <kbd>Z</kbd>/<kbd>X</kbd> mudam a oitava). Volte para "Notas" ou saia do afinador para reativá-los.
        </p>
        <div class="shortcut-groups" :class="{ suspended: keysCaptured }">
          <section v-for="g in shortcutGroups" :key="g.title" class="shortcut-group">
            <h3>{{ g.title }}</h3>
            <dl>
              <div v-for="[k, d] in g.items" :key="k" class="shortcut-row">
                <dt><kbd>{{ k }}</kbd></dt>
                <dd>{{ d }}</dd>
              </div>
            </dl>
          </section>
        </div>
        <button type="button" class="btn-primary" @click="emit('update:showShortcuts', false)">Fechar</button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  /* Fixo no topo ao rolar (no mobile a página inteira rola) */
  position: sticky;
  top: 0;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-0);
  z-index: 30;
}
/* Seletor de instrumento aberto: header acima da barra do player (z 40) para o seletor cobrir a tela no mobile */
.app-header.picker-open { z-index: 45; }
.brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.brand > :first-child { flex: none; }
.greet { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-display); font-weight: 600; font-size: var(--fs-title); }
.actions { display: flex; align-items: center; gap: 10px; flex: none; margin-left: auto; }
.streak-pill {
  display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 14px; border-radius: 999px;
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-body);
}
.streak-pill { white-space: nowrap; }
.streak-pill svg { color: var(--text-dim); flex: none; }
.streak-pill.lit svg { color: var(--accent-ink); }
.streak-pill .today { padding-left: 8px; border-left: 1px solid var(--line-2); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.streak-pill.lit .today { color: var(--ok-ink); }
.streak-pill .done-n { font-weight: 700; color: var(--text-soft); }
.streak-pill .done-n.some { color: var(--ok-ink); }
/* Chama acesa: laranja com leve tremular (sem animação em reduzir movimento) */
.streak-pill svg.flame.on { color: #fb923c; fill: rgb(251 146 60 / 0.3); transform-origin: 50% 90%; animation: flicker 1.6s ease-in-out infinite; }
@keyframes flicker {
  0%, 100% { transform: scale(1) rotate(0deg); filter: drop-shadow(0 0 0 rgb(251 146 60 / 0)); }
  30% { transform: scale(1.12, 1.18) rotate(-4deg); filter: drop-shadow(0 1px 3px rgb(251 146 60 / 0.55)); }
  60% { transform: scale(0.96, 1.04) rotate(3deg); }
}
@media (prefers-reduced-motion: reduce) { .streak-pill svg.flame.on { animation: none; } }
/* Tooltip com recorde e total (hover e foco de teclado) */
.streak-pill { position: relative; }
.pill-tip { position: absolute; top: calc(100% + 8px); left: 50%; z-index: 50; padding: 6px 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); box-shadow: 0 8px 20px rgb(0 0 0 / 0.35); color: var(--text-soft); font-size: var(--fs-label); font-weight: 500; white-space: nowrap; pointer-events: none; opacity: 0; transform: translate(-50%, -4px); transition: opacity .15s ease-out, transform .15s ease-out; }
@media (hover: hover) { .streak-pill:hover .pill-tip { opacity: 1; transform: translate(-50%, 0); transition-delay: .3s; } }
.streak-pill:focus-visible .pill-tip { opacity: 1; transform: translate(-50%, 0); }
/* Atalhos só fazem sentido com teclado */
@media (pointer: coarse), (max-width: 640px) { .icon-btn.shortcuts-btn { display: none; } }
.icon-btn {
  height: 44px; min-width: 44px; padding: 0 12px; border-radius: 10px; display: flex; align-items: center; gap: 6px;
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-body);
}
.account { position: relative; }
.instrument-wrap { position: relative; margin-right: -6px; }
.instrument-btn { border-radius: 999px 0 0 999px; }
.avatar {
  width: 44px; height: 44px; border-radius: 999px; background: var(--surface-2); border: 2px solid var(--line-strong);
  color: var(--text-soft); font-weight: 700; overflow: hidden; padding: 0;
}
.avatar { position: relative; display: grid; place-items: center; }
.avatar.done { border-color: var(--ok); color: var(--ok-ink); }
/* Atalho no botão do cabeçalho: neutro, o amarelo fica reservado ao estado ativo */
.icon-btn kbd { color: var(--text-soft); }
/* Atalhos desativados (teclado tocando notas): tracejado = suspenso, ícone riscado */
.icon-btn.shortcuts-btn.captured { border-style: dashed; color: var(--text-muted); }
/* Entrada suave do conteúdo trocado (H ↔ Notas) */
.shortcuts-btn { overflow: hidden; transition: border-color .2s ease-out, color .2s ease-out; }
.shortcuts-btn kbd, .shortcuts-btn .keys-off { animation: keys-swap .22s ease-out; }
@keyframes keys-swap { from { opacity: 0; transform: translateY(3px); } }
@media (prefers-reduced-motion: reduce) { .shortcuts-btn kbd, .shortcuts-btn .keys-off { animation: none; } .shortcuts-btn { transition: none; } }
.keys-off { white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-caption); color: var(--text-soft); }
.captured-note { margin: 0 0 12px; padding: 10px 12px; border-radius: 10px; background: var(--surface-2); border: 1px dashed var(--line-strong); color: var(--text-soft); font-size: var(--fs-caption); line-height: 1.6; }
.captured-note kbd { font-size: 11px; }
.shortcut-groups.suspended { opacity: .5; }
/* Grupo segmentado de telas: um contêiner, três alvos colados (cabe no celular) */
.mode-fade-enter-active, .mode-fade-leave-active { transition: opacity .2s ease-out; }
.mode-fade-enter-from, .mode-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .mode-fade-enter-active, .mode-fade-leave-active { transition: none; } }
.mode-nav { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); }
.mode-btn {
  width: 40px; height: 40px; display: grid; place-items: center; border-radius: 999px; color: var(--text-soft);
  transition: background-color .15s ease-out, color .15s ease-out;
}
.mode-btn:hover { color: var(--text); background: var(--surface-1); }
.mode-btn:focus-visible { outline: 2px solid var(--text-muted); outline-offset: 1px; }
/* Rota ativa: superfície elevada + contorno + texto forte. Neutro de propósito:
   o amarelo fica com o "agora" dentro da tela (The One Light Rule). */
.mode-btn.is-current { color: var(--text-strong); background: var(--surface-1); box-shadow: inset 0 0 0 1px var(--line-strong); }
/* Tooltip próprio (não title): aparece no hover com atraso curto e no foco de teclado */
.mode-btn { position: relative; }
.mode-tip { position: absolute; top: calc(100% + 10px); left: 50%; z-index: 50; padding: 6px 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); box-shadow: 0 8px 20px rgb(0 0 0 / 0.35); color: var(--text-soft); font-size: var(--fs-label); font-weight: 500; white-space: nowrap; pointer-events: none; opacity: 0; transform: translate(-50%, -4px); transition: opacity .15s ease-out, transform .15s ease-out; }
@media (hover: hover) { .mode-btn:hover .mode-tip { opacity: 1; transform: translate(-50%, 0); transition-delay: .3s; } }
.mode-btn:focus-visible .mode-tip { opacity: 1; transform: translate(-50%, 0); }
@media (prefers-reduced-motion: reduce) { .mode-btn, .mode-tip { transition: none; } }
.avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .3s ease; }
.avatar img.loaded { opacity: 1; }
.avatar.pending .avatar-initial { animation: avatar-pulse 1.4s ease-in-out infinite; }
@keyframes avatar-pulse { 50% { opacity: .45 } }
@media (prefers-reduced-motion: reduce) {
  .avatar img { transition: none; }
  .avatar.pending .avatar-initial { animation: none; }
}
.popover {
  position: absolute; right: 24px; top: 64px; width: min(360px, calc(100vw - 32px)); padding: 14px; border-radius: 14px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop);
}
.dialog-backdrop {
  position: fixed; inset: 0; background: var(--scrim); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px;
}
.dialog {
  width: min(420px, 100%); padding: 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2);
  display: flex; flex-direction: column; gap: 14px;
}
.dialog h2 { font-family: var(--font-display); font-size: var(--fs-title-lg); }
.dialog { max-height: calc(100dvh - 32px); }
.shortcut-groups { display: flex; flex-direction: column; gap: 16px; overflow-y: auto; margin-inline: -4px; padding-inline: 4px; }
.shortcut-group h3 {
  margin: 0 0 4px; font-size: var(--fs-caption); font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted);
}
.shortcut-group dl { margin: 0; }
.shortcut-row {
  display: grid; grid-template-columns: 64px 1fr; align-items: center; gap: 12px; min-height: 36px;
  border-top: 1px solid var(--line-2);
}
.shortcut-row:first-child { border-top: 0; }
.shortcut-row dt { margin: 0; }
.shortcut-row dd { margin: 0; font-size: var(--fs-body); color: var(--text); }
.shortcut-row kbd { color: var(--text); border-bottom-width: 2px; }
kbd {
  display: inline-block; min-width: 28px; padding: 3px 8px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--line-2);
  color: var(--accent-ink); font-family: var(--font-display); font-weight: 700; font-size: var(--fs-label); text-align: center;
}
.btn-primary {
  align-self: flex-end; height: 44px; padding: 0 20px; border-radius: 10px; background: var(--accent); border: 0; color: var(--on-accent); font-weight: 700;
}
/* Telas bem estreitas: a saudação cede espaço às ações (o logo fica) */
@media (max-width: 480px) { .greet { display: none; } }
/* Com os atalhos de afinador e metrônomo, o logo cede espaço em telas muito estreitas */
@media (max-width: 420px) { .brand { display: none; } .app-header .actions { gap: 8px; } .app-header.app-header { padding-inline: 12px; } }
@media (max-width: 640px) {
  .app-header { padding: 10px 14px; gap: 10px; }
  .hide-sm { display: none; }
  /* Mobile: ações centralizadas no espaço livre (sem logo, no centro do cabeçalho) */
  .actions { gap: 10px; margin-inline: auto; }
  .greet { font-size: var(--fs-body); }
  .streak-pill { gap: 6px; padding: 0 14px 0 12px; }
  .streak-pill .today { padding-left: 6px; }
  .icon-btn { padding: 0 10px; }
  .mode-btn { width: 40px; }
  /* Mobile: a ofensiva vira folha ancorada no cabeçalho, alinhada às margens dele */
  .account { position: static; }
  .popover {
    left: 14px; right: 14px; top: calc(100% + 8px); width: auto; min-width: 0;
    padding: 12px; border-radius: 14px;
  }
}
</style>
