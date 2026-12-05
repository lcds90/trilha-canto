<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { getLocalDayISO } from '@/lib/date'
import { useRoutineStore } from '@/stores/routine'
import { useStreakStore } from '@/stores/streak'
import { useAuthStore } from '@/stores/auth'
import { usePwa } from '@/composables/usePwa'
import AppSplash from '@/components/AppSplash.vue'
import LoginScreen from '@/components/LoginScreen.vue'
import AppHeader from '@/components/stage/AppHeader.vue'
import StageMap from '@/components/stage/StageMap.vue'
import StageView from '@/components/stage/StageView.vue'
import WorkoutCelebrationModal from '@/components/WorkoutCelebrationModal.vue'

const routineStore = useRoutineStore()
const streakStore = useStreakStore()
const authStore = useAuthStore() // inicia o listener de autenticação (sync com Firestore ao logar)

const showShortcuts = ref(false)

// ============ PWA: aviso de atualização ============
const { needRefresh, offlineReady, applyUpdate, dismissUpdate } = usePwa()

// Registra a ofensiva quando todas as etapas do dia forem concluídas
watch(() => routineStore.isAllCompleted, done => {
  if (done) {
    const ids = routineStore.nodes.filter(n => n.completed).map(n => n.id)
    streakStore.recordPractice(ids, routineStore.totalDuration)
  }
})

onMounted(() => {
  const today = getLocalDayISO()
  if (localStorage.getItem('trilha-canto-last-active') !== today) {
    routineStore.resetDaily()
    localStorage.setItem('trilha-canto-last-active', today)
  }
})
</script>

<template>
  <Transition name="splash" mode="out-in">
  <AppSplash v-if="!authStore.ready" />
  <LoginScreen v-else-if="!authStore.user" />
  <div v-else class="app-layout">
    <AppHeader v-model:show-shortcuts="showShortcuts" />
    <div class="app-body">
      <StageMap />
      <StageView v-model:shortcuts-open="showShortcuts" />
    </div>

    <!-- Toast PWA: nova versão / pronto offline -->
    <Transition name="toast">
      <div v-if="needRefresh" class="pwa-toast" role="status">
        <span>Nova versão disponível</span>
        <div class="pwa-toast-actions">
          <button type="button" class="pwa-toast-btn primary" @click="applyUpdate">Atualizar</button>
          <button type="button" class="pwa-toast-btn" @click="dismissUpdate">Depois</button>
        </div>
      </div>
      <div v-else-if="offlineReady" class="pwa-toast" role="status">
        <span>Pronto para usar offline</span>
      </div>
    </Transition>

    <!-- Modal de Celebração: Treino Concluído -->
    <WorkoutCelebrationModal
      v-if="routineStore.showCompletionCelebration"
      @close="routineStore.dismissCelebration"
    />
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
</style>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

.app-body {
  flex: 1;
  min-height: 0;
  display: flex;
}

@media (max-width: 900px) {
  .app-layout { height: auto; min-height: 100dvh; overflow: visible; }
  .app-body { flex-direction: column; }
}

/* Saída do splash: o app assume sem corte seco */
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
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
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
  color: #000;
  border-color: var(--accent);
}

.toast-enter-active,
.toast-leave-active { transition: opacity 0.3s ease, transform 0.3s ease; }
.toast-enter-from,
.toast-leave-to { opacity: 0; transform: translate(-50%, 20px); }
</style>
