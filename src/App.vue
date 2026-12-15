<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getLocalDayISO } from '@/lib/date'
import { peekLinkedTrail } from '@/lib/trailLink'
import { useRoutineStore } from '@/stores/routine'
import { useTrailsStore } from '@/stores/trails'
import { buildTodayCards } from '@/lib/historyKeys'
import { useStreakStore } from '@/stores/streak'
import { useAuthStore } from '@/stores/auth'
import { usePlayerStore } from '@/stores/player'
import { useMetronomeStore } from '@/stores/metronome'
import { usePwa } from '@/composables/usePwa'
import { useTheme } from '@/composables/useTheme'
import { useLogoState } from '@/composables/useLogoState'
import { useDynamicFavicon } from '@/composables/useDynamicFavicon'
import { frontIcon } from '@/lib/logoState'
import AppSplash from '@/components/AppSplash.vue'
import LoginScreen from '@/components/LoginScreen.vue'
import ForceUpdateScreen from '@/components/ForceUpdateScreen.vue'
import { useForceUpdate } from '@/composables/useForceUpdate'
import AppHeader from '@/components/stage/AppHeader.vue'
import FocusBar from '@/components/focus/FocusBar.vue'
import { isFocusArea } from '@/lib/shortcuts'
import UndoToast from '@/components/UndoToast.vue'
import AppTabs from '@/components/AppTabs.vue'
import AgendaView from '@/views/AgendaView.vue'
import FocusView from '@/views/FocusView.vue'
import PlansView from '@/views/PlansView.vue'
import DiaryView from '@/views/DiaryView.vue'
import ProfileView from '@/views/ProfileView.vue'
import JournalPromptModal from '@/components/diary/JournalPromptModal.vue'
import TrainingPrompt from '@/components/training/TrainingPrompt.vue'
import WorkoutCelebrationModal from '@/components/WorkoutCelebrationModal.vue'
import { useSessionsStore } from '@/stores/sessions'
import { useAppPrefs } from '@/composables/useAppPrefs'
import { useSessionsOnOpen } from '@/composables/useSessionsOnOpen'
import { useFocusOnOpen } from '@/composables/useFocusOnOpen'
import PlaylistImportModal from '@/components/PlaylistImportModal.vue'
import CuratorPanel from '@/components/CuratorPanel.vue'
import ReleaseNotesModal from '@/components/ReleaseNotesModal.vue'
import { initAppModals, useAppModals } from '@/composables/useAppModals'
import { useStartScreen } from '@/composables/useStartScreen'

// Liga o tema cedo (inclusive na tela de login) e acompanha o sistema
useTheme()
const appLogo = useLogoState()
const { launcherOpen, deciding } = useStartScreen()
useDynamicFavicon(computed(() => frontIcon(appLogo.value)))

// Modos livres em tela cheia, carregados só quando a rota pede
const TunerFullscreen = defineAsyncComponent(() => import('@/views/TunerFullscreen.vue'))
const MetronomeFullscreen = defineAsyncComponent(() => import('@/views/MetronomeFullscreen.vue'))
const route = useRoute()
const routineStore = useRoutineStore()
const streakStore = useStreakStore()
const authStore = useAuthStore() // inicia o listener de autenticação (sync com Firestore ao logar)

const router = useRouter()
function onCelebrationClose() {
  // O treino segue: só a pessoa encerra
  routineStore.dismissCelebration()
}
const showShortcuts = ref(false)

// Tela nova abre no topo (o container persiste entre as rotas)
const appScroll = ref<HTMLElement | null>(null)
function resetScroll() { if (appScroll.value) appScroll.value.scrollTop = 0 }
// Importar garante a migração das chaves antigas de preferências na abertura
useAppPrefs()
// Importar/Curadoria/Novidades valem de qualquer rota (o Perfil só os abre)
initAppModals()
const { showImport, showCurator, showNotes, notesLatestOnly, notesSince, importToast, closeImport, closeCurator, closeNotes, onImported } = useAppModals()

// Instrumento sem trilha visível pede a página de trilhas: agora é a aba Planos
const requestStore = useTrailsStore()
watch(() => requestStore.trailsPageRequest, (i) => {
  if (!i) return
  requestStore.trailsPageRequest = null
  void router.push({ path: '/planos', query: { instrumento: i } })
}, { immediate: true })

// Sessões perdidas e horário vencido: conferidos na abertura, depois do login
const sessionsStore = useSessionsStore()
useSessionsOnOpen()
// Abertura caiu na Agenda antes dos horários chegarem: vai para o Foco se houver horário agora
useFocusOnOpen(router)

// ============ PWA: aviso de atualização ============
const { needRefresh, offlineReady } = usePwa()
// Versão abaixo da mínima publicada: bloqueia tudo, inclusive o login
const { mustUpdate, refreshVersion } = useForceUpdate()
const playerStore = usePlayerStore()
const metronomeStore = useMetronomeStore()

// Nova versão disponível também bloqueia o app (sem "Depois"), mas espera
// o player/metrônomo parar para não cortar um exercício no meio.
const blockForNewVersion = computed(() =>
  needRefresh.value && !playerStore.isPlaying && !metronomeStore.isPlaying,
)
// Busca o número da nova versão para exibir na tela de atualização
watch(needRefresh, v => { if (v) refreshVersion() })

// Reset diário antes do watch da ofensiva (evita contar progresso de ontem hoje)
{
  const today = getLocalDayISO()
  if (localStorage.getItem('trilha-canto-last-active') !== today) {
    routineStore.resetDaily()
    localStorage.setItem('trilha-canto-last-active', today)
  }
}

// Ofensiva: o dia conta assim que pelo menos 1 etapa for concluída
// (e o registro do dia é atualizado a cada nova etapa concluída)
// Também guarda os cards concluídos no dia, para o detalhe no histórico da ofensiva
// (só os nomes, agrupados por etapa, para ocupar pouco no Firestore)
const trailsStore = useTrailsStore()
// Link da agenda (/?trilha=…): aplica logo; o sync da nuvem aplica de novo por cima das preferências
watch(() => authStore.ready, (ready) => {
  const id = ready ? peekLinkedTrail() : null
  if (id) trailsStore.applyLinkedTrail(id)
}, { immediate: true })

// O tempo do dia é o dos treinos encerrados (nulo enquanto não foi lido)
watch(
  () => [JSON.stringify(buildTodayCards(trailsStore.trails)), sessionsStore.todaySeconds] as const,
  () => {
    const { cards, instruments, completedNodes } = buildTodayCards(trailsStore.trails)
    streakStore.syncToday(completedNodes, sessionsStore.todaySeconds, cards, instruments)
  },
  { immediate: true },
)
</script>

<template>
  <Transition name="splash" mode="out-in">
  <ForceUpdateScreen v-if="mustUpdate" mode="required" />
  <ForceUpdateScreen v-else-if="blockForNewVersion" mode="available" />
  <AppSplash v-else-if="!authStore.ready" />
  <LoginScreen v-else-if="!authStore.user" />
  <div v-else class="app-layout">
    <AppHeader v-model:show-shortcuts="showShortcuts" />
    <!-- Mobile: única área de rolagem; cabeçalho e barras de baixo ficam fixos -->
    <div ref="appScroll" class="app-scroll">
    <FocusBar v-if="isFocusArea(route.name) && !((launcherOpen || deciding) && route.name === 'foco')" />
    <!-- Modos livres em tela cheia: substituem mapa e etapa enquanto a rota estiver ativa -->
    <!-- Troca de rota: a tela atual sai rápido e a nova sobe e assenta -->
    <Transition name="route" mode="out-in" @before-enter="resetScroll">
      <TunerFullscreen v-if="route.name === 'afinador'" key="afinador" />
      <MetronomeFullscreen v-else-if="route.name === 'metronomo'" key="metronomo" />
      <AgendaView v-else-if="route.name === 'agenda'" key="agenda" />
      <PlansView v-else-if="route.name === 'planos'" key="planos" />
      <DiaryView v-else-if="route.name === 'diario'" key="diario" />
      <ProfileView v-else-if="route.name === 'perfil'" key="perfil" />
      <FocusView v-else key="foco" v-model:shortcuts-open="showShortcuts" />
    </Transition>
    </div>
    <AppTabs mode="bottom" />
    <!-- Desfazer vale em todas as telas (ex.: excluir trilha em Planos) -->
    <UndoToast />
    <!-- Iniciar, trocar de trilha ou treino esquecido aberto -->
    <TrainingPrompt />

    <PlaylistImportModal v-if="showImport" @close="closeImport" @done="onImported" />
    <CuratorPanel v-if="showCurator" @close="closeCurator" />
    <ReleaseNotesModal v-if="showNotes" :latest-only="notesLatestOnly" :since="notesSince" @close="closeNotes" @see-all="notesLatestOnly = false" />
    <p v-if="importToast" class="import-toast" role="status">{{ importToast }}</p>

    <!-- Toast PWA: pronto offline (nova versão vira tela cheia de bloqueio) -->
    <Transition name="toast">
      <div v-if="offlineReady" class="pwa-toast" role="status">
        <span>Pronto para usar offline</span>
      </div>
    </Transition>

    <!-- Modal de Celebração: Treino Concluído -->
    <WorkoutCelebrationModal
      v-if="routineStore.showCompletionCelebration"
      @close="onCelebrationClose"
    />
    <!-- Anotação do treino: só depois da celebração fechar e da sessão gravada -->
    <JournalPromptModal v-if="sessionsStore.pendingJournal && !routineStore.showCompletionCelebration" />
  </div>
  </Transition>
</template>

<style>
/* Fontes auto-hospedadas: o PWA instalado renderiza igual offline */
@font-face { font-family: 'Inter'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('./assets/fonts/inter-latin.woff2') format('woff2'); }
@font-face { font-family: 'Space Grotesk'; font-style: normal; font-weight: 100 900; font-display: swap; src: url('./assets/fonts/space-grotesk-latin.woff2') format('woff2'); }

:root {
  --bg: #080A16;
  --surface-0: #0B0E1E;
  --surface-1: #0F1228;
  --surface-2: #151933;
  --line: #1C2036;
  --line-2: #262B4A;
  --line-3: #1F2442;
  --text: #E8EAF4;
  --text-soft: #C9CDE6;
  --text-muted: #9AA0C3;
  --text-dim: #8C92B8;
  --accent: #FACC15;
  --ok: #22C55E;
  --purple: #8B5CF6;
  --purple-soft: #C4B5FD;
  --danger: #FDA4AF;
  /* Papéis derivados: cada cor de significado ganha tinta (texto), fundo e linha */
  --text-strong: #FFFFFF;
  --line-strong: #383E63;
  --on-accent: #0B0E1E;
  --accent-ink: #FACC15;
  --accent-ink-soft: #FDE68A;
  --accent-tint: #17160C;
  --accent-line: #4A400F;
  --ok-ink: #22C55E;
  --ok-tint: #0B1F14;
  --purple-tint: #1C1533;
  --danger-tint: #2A1018;
  --danger-line: #5B1E2E;
  --info: #7DD3FC;
  --info-tint: #0C2A3A;
  --warm: #FDBA74;
  --warm-tint: #2A1F0A;
  --inverse-bg: #E8EAF4;
  --inverse-fg: #0B0E1E;
  --map-bg: #070914;
  --map-glow: #141838;
  --surface-node: #0D1024;
  --path-base: #2A2F50;
  --thumb-a: #252B52;
  --thumb-b: #11142C;
  --star: #FFFFFF;
  --scrim: rgba(4, 5, 12, .72);
  --shadow-pop: 0 16px 40px rgba(0, 0, 0, .5);
  --font-display: 'Space Grotesk', Inter, system-ui, sans-serif;
  /* Escala tipográfica por papel. Piso de 12px: a prática é lida a distância. */
  --fs-caption: 12px;
  --fs-label: 13px;
  --fs-body: 14px;
  --fs-lead: 16px;
  --fs-title: 18px;
  --fs-title-lg: 20px;
  --fs-readout: 24px;
  --fs-display-sm: 30px;
  --fs-display: 42px;
  color-scheme: dark;
}

/* Tema claro: a mesma trilha à luz do dia. Mesmo matiz índigo nas neutras;
   o amarelo segue como preenchimento, e o texto "agora" vira âmbar escuro
   para manter contraste sobre o branco. */
:root[data-theme='light'] {
  --bg: #F3F4F9;
  --surface-0: #FFFFFF;
  --surface-1: #FFFFFF;
  --surface-2: #ECEEF6;
  --line: #E1E4EF;
  --line-2: #D2D6E5;
  --line-3: #E6E8F2;
  --line-strong: #B9BFD6;
  --text: #151831;
  --text-strong: #080A16;
  --text-soft: #343A5E;
  --text-muted: #565C82;
  --text-dim: #636A90;
  --accent: #FACC15;
  --on-accent: #1A1400;
  --accent-ink: #8A5300;
  --accent-ink-soft: #6B4400;
  --accent-tint: #FEF7D6;
  --accent-line: #F2DD86;
  --ok: #22C55E;
  --ok-ink: #15803D;
  --ok-tint: #E3F8EA;
  --purple: #7C3AED;
  --purple-soft: #6D28D9;
  --purple-tint: #F1EBFE;
  --danger: #BE123C;
  --danger-tint: #FFE8EC;
  --danger-line: #FBC2CD;
  --info: #0369A1;
  --info-tint: #E2F2FB;
  --warm: #9A4A06;
  --warm-tint: #FDEFE0;
  --inverse-bg: #151831;
  --inverse-fg: #FFFFFF;
  --map-bg: #EBEDF6;
  --map-glow: #FFFFFF;
  --surface-node: #FFFFFF;
  --path-base: #C3C8DD;
  --thumb-a: #DCE0EE;
  --thumb-b: #C9CEE2;
  --star: #9AA0C3;
  --scrim: rgba(21, 24, 49, .38);
  --shadow-pop: 0 16px 40px rgba(21, 24, 49, .16), 0 2px 6px rgba(21, 24, 49, .06);
  color-scheme: light;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html,
body {
  height: 100%;
  overscroll-behavior: none;
}

body {
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  background-color: var(--bg);
  color: var(--text);
  /* Texto claro sobre fundo escuro pede entrelinha um pouco mais aberta */
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}

button { font-family: inherit; cursor: pointer; }
button:disabled { cursor: default; }
input, textarea, select { font-family: inherit; }
h1, h2, h3, h4 { text-wrap: balance; }
p, li { text-wrap: pretty; }
::selection { background: rgba(250, 204, 21, .28); color: var(--text); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
html { scrollbar-color: var(--line-2) var(--bg); }


@keyframes tw { 0%, 100% { opacity: .15 } 50% { opacity: 1 } }
@keyframes glow { 0%, 100% { box-shadow: 0 0 14px rgba(250, 204, 21, .35) } 50% { box-shadow: 0 0 34px rgba(250, 204, 21, .75) } }
@keyframes flow { to { stroke-dashoffset: -40 } }
@keyframes drift { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }

/* Evita zoom automático do iOS ao focar campos com fonte < 16px */
@media (max-width: 768px) and (pointer: coarse) {
  input,
  select,
  textarea,
  [contenteditable='true'] {
    font-size: 16px !important;
  }
}
/* Tooltip global do v-tooltip (src/directives/tooltip.ts): substitui o title nativo */
.app-tooltip { position: fixed; top: 0; left: 0; z-index: 10000; max-width: min(320px, calc(100vw - 12px)); padding: 6px 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); box-shadow: 0 8px 20px rgb(0 0 0 / 0.35); color: var(--text-soft); font-size: var(--fs-label); font-weight: 500; line-height: 1.35; white-space: normal; pointer-events: none; opacity: 0; transform: translateY(-4px); transition: opacity .15s ease-out, transform .15s ease-out; }
.app-tooltip.on { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { .app-tooltip { transition: none; } }
</style>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

/* No desktop o wrapper não participa do layout */
.app-scroll { display: contents; }
@media (max-width: 900px) {
  .app-scroll { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
  .app-scroll::-webkit-scrollbar { display: none; }
  /* As telas crescem dentro dele: sem rolagem dentro de rolagem */
  .app-scroll > :deep(*) { flex: 1 0 auto; min-height: auto; }
  .app-scroll > :deep(.focus-bar) { flex: none; }
  /* Agenda: ocupa só a altura da tela; o cabeçalho fica e quem rola é o corpo (grade, relógio ou lista) */
  .app-scroll > :deep(.ag-view) { flex: 1 1 0; min-height: 0; }
}
/* Mobile: espaço para a barra de abas fixa embaixo não cobrir o conteúdo */
@media (max-width: 768px) {
  .app-layout { padding-bottom: var(--tabbar-h, 0px); }
}

/* Saída do splash: o app assume sem corte seco */
/* Transição entre rotas (mapa ↔ afinador ↔ metrônomo) */
.route-leave-active { transition: opacity .14s cubic-bezier(.4, 0, 1, 1), transform .14s cubic-bezier(.4, 0, 1, 1); }
.route-enter-active { transition: opacity .32s cubic-bezier(.16, 1, .3, 1), transform .32s cubic-bezier(.16, 1, .3, 1); }
.route-enter-from { opacity: 0; transform: translateY(14px) scale(.99); }
.route-leave-to { opacity: 0; transform: translateY(-6px); }
@media (prefers-reduced-motion: reduce) {
  .route-enter-active, .route-leave-active { transition: opacity .12s linear; }
  .route-enter-from, .route-leave-to { transform: none; }
}

.splash-leave-active { transition: opacity .25s ease; }
.splash-enter-active { transition: opacity .3s cubic-bezier(.16, 1, .3, 1); }
.splash-enter-from, .splash-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .splash-enter-active, .splash-leave-active { transition: none; }
}

/* ============ Toast PWA ============ */
.pwa-toast {
  position: fixed;
  left: 50%;
  bottom: calc(88px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 10000;
  background: var(--surface-1);
  color: var(--text);
  border: 1px solid rgba(250, 204, 21, 0.5);
  box-shadow: var(--shadow-pop);
  border-radius: 12px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: var(--fs-body);
  font-weight: 700;
  max-width: calc(100vw - 24px);
  flex-wrap: wrap;
  justify-content: center;
}

.pwa-toast-actions { display: flex; gap: 8px; }

.pwa-toast-btn {
  background: transparent;
  color: var(--text);
  border: 1px solid var(--line-2);
  border-radius: 8px;
  padding: 6px 10px;
  font-weight: 700;
  font-size: var(--fs-label);
}

.pwa-toast-btn.primary {
  background: var(--accent);
  color: var(--on-accent);
  border-color: var(--accent);
}

.toast-enter-active,
.toast-leave-active { transition: opacity 0.3s ease, transform 0.3s ease; }
.toast-enter-from,
.toast-leave-to { opacity: 0; transform: translate(-50%, 20px); }
.import-toast {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 110; padding: 10px 16px; border-radius: 10px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); font-size: var(--fs-label);
}
</style>
