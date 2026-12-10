<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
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
import { usePwa } from '@/composables/usePwa'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import { useStartScreen } from '@/composables/useStartScreen'
import { useTheme, type ThemePreference } from '@/composables/useTheme'
import StreakHistoryModal from '@/components/StreakHistoryModal.vue'
import PlaylistImportModal from '@/components/PlaylistImportModal.vue'
import CuratorPanel from '@/components/CuratorPanel.vue'
import { useCuratorRequest } from '@/composables/useCuratorRequest'
import TrailsPage from '@/components/TrailsPage.vue'
import ReleaseNotesModal from '@/components/ReleaseNotesModal.vue'
import { RELEASE_NOTES } from '@/data/releaseNotes'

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
  { to: '/', label: 'Lições', tip: 'Lições', icon: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z' },
  { to: '/afinador', label: 'Afinador em tela cheia', tip: 'Afinador', icon: 'M9 2v8a3 3 0 0 0 6 0V2M12 13v9M9 22h6' },
  { to: '/metronomo', label: 'Metrônomo em tela cheia', tip: 'Metrônomo', icon: 'M9 3h6l4 18H5L9 3zM12 16l5-9M7 16h10' },
] as const
const { canInstall, isInstalled, promptInstall } = usePwa()
const { isVoiceEnabled, toggleVoice } = useVoiceCoach()
// Página inicial: "sempre abrir na última trilha" e voltar para a escolha de trilha
const { alwaysLast, toggleAlwaysLast, openLauncher } = useStartScreen()
function goToLauncher() {
  close()
  if (route.name !== 'home') void router.push('/')
  openLauncher()
}

const { preference: themePref, setTheme } = useTheme()
const THEMES: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]

// Só um painel (menu da conta ou ofensiva) aberto por vez; clique fora ou Esc fecha
type Panel = 'menu' | 'streak' | null
const openPanel = ref<Panel>(null)
const menuOpen = computed(() => openPanel.value === 'menu')
const streakOpen = computed(() => openPanel.value === 'streak')
function toggle(p: Exclude<Panel, null>) {
  openPanel.value = openPanel.value === p ? null : p
}
function close() { openPanel.value = null }
// Importar playlist do YouTube (modal com revisão antes de adicionar)
const showImport = ref(false)
const importToast = ref('')
function openImport() {
  close()
  showImport.value = true
}
// Curadoria de canais das sugestões diárias (CRUD só para o admin)
const showCurator = ref(false)
const { requested: curatorRequested } = useCuratorRequest()
watch(curatorRequested, () => openCurator())
function openCurator() {
  close()
  showCurator.value = true
}
// Minhas trilhas (também aberta por trailsPageRequest, ex.: instrumento sem trilha visível)
const showTrails = ref(false)
const trailsFilter = ref<Instrument | null>(null)
function openTrails() {
  close()
  trailsFilter.value = null
  showTrails.value = true
}
watch(() => trailsStore.trailsPageRequest, (i) => {
  if (!i) return
  trailsFilter.value = i
  showTrails.value = true
}, { immediate: true })
// Novidades: após uma atualização com notas, abre sozinho uma única vez só com a
// versão mais recente (não na primeira instalação); ao fechar, não abre mais.
const SEEN_KEY = 'trilha-canto-seen-version'
const showNotes = ref(false)
const notesUnseen = ref(false)
const notesLatestOnly = ref(false)
{
  const seen = localStorage.getItem(SEEN_KEY)
  const hasNotes = RELEASE_NOTES.some(n => n.version === __APP_VERSION__)
  if (!seen) localStorage.setItem(SEEN_KEY, __APP_VERSION__)
  else if (seen !== __APP_VERSION__ && hasNotes) { notesUnseen.value = true; notesLatestOnly.value = true; showNotes.value = true }
}
function openNotes() {
  close()
  notesLatestOnly.value = false
  showNotes.value = true
}
function closeNotes() {
  showNotes.value = false
  notesUnseen.value = false
  localStorage.setItem(SEEN_KEY, __APP_VERSION__)
}
function onImported(count: number) {
  showImport.value = false
  importToast.value = `${count} exercício${count === 1 ? '' : 's'} adicionado${count === 1 ? '' : 's'} à rotina`
  setTimeout(() => { importToast.value = '' }, 3500)
}
function openShortcuts() {
  close()
  emit('update:showShortcuts', true)
}

const streakBtn = ref<HTMLElement | null>(null)
const accountEl = ref<HTMLElement | null>(null)
function onDocPointerDown(e: PointerEvent) {
  // A ofensiva é um modal: ele mesmo cuida do fechamento
  if (!openPanel.value || openPanel.value === 'streak') return
  const t = e.target as Node
  const inside = [streakBtn.value, accountEl.value].some(el => el?.contains(t))
  if (!inside) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openPanel.value) close()
  // Nas telas cheias o StageView não está montado: o próprio cabeçalho fecha a ajuda
  else if (e.key === 'Escape' && props.showShortcuts && route.name !== 'home') emit('update:showShortcuts', false)
  else goToModeByKey(e)
}
// Atalhos 1/2/3: trocam entre Lições, Afinador e Metrônomo (vale em todas as telas)
function goToModeByKey(e: KeyboardEvent) {
  if (keysCaptured.value || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  const t = e.target as HTMLElement
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return
  // Edição da rotina/card aberta: não sai da tela no meio da edição
  if (playerStore.routineEditing || playerStore.editingCardId) return
  if (e.key.toLowerCase() === 'i' && !pickerOpen.value) { close(); pickerOpen.value = true; return }
  const link = MODE_LINKS[Number(e.key) - 1]
  if (!link || route.path === link.to) return
  close()
  emit('update:showShortcuts', false)
  router.push(link.to)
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
    ['1', 'Ir para Lições'],
    ['2', 'Ir para o Afinador'],
    ['3', 'Ir para o Metrônomo'],
  ] },
  { title: 'Geral', items: [
    ['H', 'Mostrar esta ajuda'],
    ['Esc', 'Fechar edição / diálogos'],
  ] },
]
</script>

<template>
  <header class="app-header" :class="{ 'picker-open': pickerOpen }">
    <div class="brand" @mouseenter="brandHover = true" @mouseleave="brandHover = false">
      <AppLogo :play="brandHover" :done="playerStore.activeNode?.completed" />
      <span class="greet" v-tooltip="greeting">{{ greeting }}</span>
    </div>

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
      <nav class="mode-nav" aria-label="Telas">
        <RouterLink
          v-for="(m, i) in MODE_LINKS"
          :key="m.to"
          :to="m.to"
          class="mode-btn"
          exact-active-class="is-current"
          :aria-label="m.label"
          :aria-keyshortcuts="String(i + 1)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="m.icon" /></svg>
          <span class="mode-tip" aria-hidden="true">{{ m.tip }} <kbd v-if="!keysCaptured" class="hide-sm">{{ i + 1 }}</kbd></span>
        </RouterLink>
      </nav>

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

      <div class="instrument-wrap">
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

      <div ref="accountEl" class="account">
        <button
          v-if="authStore.user"
          type="button"
          class="avatar"
          :class="{ pending: authStore.user.photoURL && !photoLoaded && !photoFailed, done: playerStore.activeNode?.completed }"
          :aria-label="`Conta: ${authStore.user.email ?? ''}`"
          :aria-expanded="menuOpen"
          @click="toggle('menu')"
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
        </button>

        <div v-if="menuOpen && authStore.user" class="menu" role="menu">
          <div class="menu-email"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg><span>{{ authStore.user.email }}</span></div>
          <div class="theme-field" role="radiogroup" aria-labelledby="theme-label">
            <span id="theme-label" class="theme-label"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A4.6 4.6 0 0 0 21 9.8C21 6 17 3 12 3z" /><circle cx="7.5" cy="10.5" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="16.5" cy="10.5" r="1" /></svg>Tema</span>
            <div class="theme-seg">
              <button
                v-for="t in THEMES"
                :key="t.value"
                type="button"
                role="radio"
                :aria-checked="themePref === t.value"
                :class="{ on: themePref === t.value }"
                @click="setTheme(t.value)"
              >
                <svg v-if="t.value === 'system'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
                <svg v-else-if="t.value === 'light'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
                {{ t.label }}
              </button>
            </div>
          </div>
          <!-- Voz do coach: liga/desliga sem fechar o menu (atalho V continua valendo) -->
          <button
            type="button"
            role="menuitemcheckbox"
            class="voice-item"
            :aria-checked="isVoiceEnabled"
            @click="toggleVoice()"
          >
            <svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z" /><path v-if="isVoiceEnabled" d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /><path v-else d="M22 9l-6 6M16 9l6 6" /></svg>
            Voz do coach
            <span class="switch" :class="{ on: isVoiceEnabled }" aria-hidden="true"><span /></span>
            <kbd class="menu-kbd">V</kbd>
          </button>
          <!-- Página inicial: pula a escolha e abre direto na última trilha usada -->
          <button
            type="button"
            role="menuitemcheckbox"
            class="voice-item"
            :aria-checked="alwaysLast"
            @click="toggleAlwaysLast()"
          >
            <svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>
            Abrir na última trilha
            <span class="switch" :class="{ on: alwaysLast }" aria-hidden="true"><span /></span>
          </button>
          <button type="button" role="menuitem" @click="goToLauncher"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10" /></svg>Página inicial</button>
          <button type="button" role="menuitem" @click="openTrails"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h12" /></svg>Minhas trilhas</button>
          <button type="button" role="menuitem" @click="openImport"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h12M3 12h12M3 18h7" /><path d="M18 14v7M15 18l3 3 3-3" /></svg>Importar playlist</button>
          <button type="button" role="menuitem" @click="openCurator"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></svg>Curadoria de canais</button>
          <button v-if="canInstall && !isInstalled" type="button" role="menuitem" @click="promptInstall(); close()"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>Instalar app</button>
          <button type="button" role="menuitem" @click="openNotes"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8-5-3.6-5 3.6 1.9-5.8L4 8.8h6.1z" /></svg>Novidades<span v-if="notesUnseen" class="new-dot" aria-label="não lidas" /></button>
          <button type="button" role="menuitem" class="danger" @click="authStore.logout(); close()"><svg class="mi" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></svg>Sair</button>
        </div>
      </div>
    </div>

    <StreakHistoryModal v-if="streakOpen" @close="close" />

    <PlaylistImportModal v-if="showImport" @close="showImport = false" @done="onImported" />
    <TrailsPage v-if="showTrails" :initial-instrument="trailsFilter" @close="showTrails = false" />
    <CuratorPanel v-if="showCurator" @close="showCurator = false" />
    <ReleaseNotesModal v-if="showNotes" :latest-only="notesLatestOnly" @close="closeNotes" @see-all="notesLatestOnly = false" />
    <p v-if="importToast" class="import-toast" role="status">{{ importToast }}</p>

    <div v-if="showShortcuts" class="dialog-backdrop" @click.self="emit('update:showShortcuts', false)">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <h2 id="shortcuts-title">Atalhos de teclado</h2>
        <p v-if="keysCaptured" class="captured-note">
          Desativados agora: no modo Teclado do afinador, as teclas tocam notas
          (<kbd>A</kbd>…<kbd>;</kbd>, <kbd>Z</kbd>/<kbd>X</kbd> mudam a oitava). Volte para "Notas" ou saia do afinador para reativá-los.
        </p>
        <div class="shortcut-groups" :class="{ suspended: keysCaptured }">
          <section v-for="g in SHORTCUT_GROUPS" :key="g.title" class="shortcut-group">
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
.new-dot { width: 8px; height: 8px; margin-left: auto; border-radius: 50%; background: #ffe500; }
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
.mode-nav { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); }
.mode-btn {
  width: 40px; height: 36px; display: grid; place-items: center; border-radius: 999px; color: var(--text-soft);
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
.menu {
  position: absolute; right: 0; top: 52px; min-width: 220px; padding: 8px; border-radius: 12px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop);
  display: flex; flex-direction: column; gap: 4px;
}
.menu-email { display: flex; align-items: center; gap: 10px; padding: 8px 10px; font-size: var(--fs-label); color: var(--text-muted); word-break: break-all; }
.menu button {
  height: 40px; text-align: left; padding: 0 10px; border-radius: 8px; background: transparent; border: 0; color: var(--text); font-size: var(--fs-body);
}
.menu > button { display: flex; align-items: center; gap: 10px; }
.mi { flex-shrink: 0; }
.menu-email .mi { color: var(--text-muted); }
.menu-email span { min-width: 0; }
.menu button:hover { background: var(--surface-2); }
.menu .danger { color: var(--danger); }
.voice-item .switch { margin-left: auto; width: 34px; height: 20px; padding: 2px; border-radius: 999px; background: var(--line-2); transition: background-color .15s ease-out; }
.voice-item .switch span { display: block; width: 16px; height: 16px; border-radius: 999px; background: var(--text-muted); transition: transform .15s ease-out, background-color .15s ease-out; }
.voice-item .switch.on { background: var(--text-muted); }
.voice-item .switch.on span { transform: translateX(14px); background: var(--text-strong); }
.menu-kbd { min-width: 22px; padding: 1px 6px; color: var(--text-muted); font-size: var(--fs-caption); }
@media (pointer: coarse) { .menu-kbd { display: none; } }
@media (prefers-reduced-motion: reduce) { .voice-item .switch, .voice-item .switch span { transition: none; } }
.theme-field { display: flex; flex-direction: column; gap: 6px; padding: 6px 10px 10px; margin-bottom: 4px; border-bottom: 1px solid var(--line); }
.theme-label { display: flex; align-items: center; gap: 10px; font-size: var(--fs-caption); color: var(--text-muted); }
.theme-seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 3px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-2); }
.menu .theme-seg button {
  height: 40px; padding: 0 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  text-align: center; border-radius: 7px; color: var(--text-muted); font-size: var(--fs-caption); font-weight: 600;
  transition: background-color .15s ease-out, color .15s ease-out;
}
.menu .theme-seg button:hover { background: var(--surface-1); color: var(--text); }
.menu .theme-seg button.on { background: var(--surface-1); color: var(--text-strong); box-shadow: 0 1px 2px rgba(0, 0, 0, .18); }
@media (prefers-reduced-motion: reduce) { .menu .theme-seg button { transition: none; } }
.popover {
  position: absolute; right: 24px; top: 64px; width: min(360px, calc(100vw - 32px)); padding: 14px; border-radius: 14px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop);
}
.import-toast {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 110; padding: 10px 16px; border-radius: 10px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); font-size: var(--fs-label);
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
  .mode-btn { width: 36px; }
  /* Mobile: menu e ofensiva viram a mesma folha, ancorada no cabeçalho e
     alinhada às margens dele — nada de caixas soltas em alturas diferentes. */
  .account { position: static; }
  .menu, .popover {
    left: 14px; right: 14px; top: calc(100% + 8px); width: auto; min-width: 0;
    padding: 12px; border-radius: 14px;
  }
}
</style>
