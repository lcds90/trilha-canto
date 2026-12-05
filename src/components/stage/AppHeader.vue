<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useKeyboardCapture } from '@/composables/useKeyboardCapture'
import { useAuthStore } from '@/stores/auth'
import { useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { usePwa } from '@/composables/usePwa'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import { useTheme, type ThemePreference } from '@/composables/useTheme'
import StreakHistoryModal from '@/components/StreakHistoryModal.vue'
import PlaylistImportModal from '@/components/PlaylistImportModal.vue'
import CuratorPanel from '@/components/CuratorPanel.vue'
import ReleaseNotesModal from '@/components/ReleaseNotesModal.vue'
import { RELEASE_NOTES } from '@/data/releaseNotes'

const props = defineProps<{ showShortcuts: boolean }>()
const emit = defineEmits<{ (e: 'update:showShortcuts', v: boolean): void }>()

const route = useRoute()
// Modo Teclado do afinador: as teclas tocam notas e os atalhos ficam desativados
const { captured: keysCaptured } = useKeyboardCapture()
const router = useRouter()
const authStore = useAuthStore()
const brandHover = ref(false)
const streakStore = useStreakStore()
const routineStore = useRoutineStore()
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
const { canInstall, isInstalled, promptInstall } = usePwa()
const { isVoiceEnabled, toggleVoice } = useVoiceCoach()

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
function openCurator() {
  close()
  showCurator.value = true
}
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

const SHORTCUTS: Array<[string, string]> = [
  ['Espaço', 'Tocar / pausar o vídeo'],
  ['← / →', 'Card anterior / próximo'],
  ['C', 'Marcar card como feito'],
  ['E', 'Editar card'],
  ['M', 'Ligar / desligar metrônomo'],
  ['T', 'Iniciar / pausar timer'],
  ['V', 'Ativar / desativar voz'],
  ['H', 'Mostrar esta ajuda'],
  ['Esc', 'Fechar edição / diálogos'],
]
</script>

<template>
  <header class="app-header">
    <div class="brand" @mouseenter="brandHover = true" @mouseleave="brandHover = false">
      <AppLogo :play="brandHover" :done="playerStore.activeNode?.completed" />
      <span class="greet" :title="greeting">{{ greeting }}</span>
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

      <!-- Modos livres em tela cheia -->
      <button
        type="button"
        class="icon-btn mode-btn"
        :class="{ on: route.name === 'afinador' }"
        aria-label="Afinador em tela cheia"
        title="Afinador em tela cheia"
        @click="router.push('/afinador')"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2v8a3 3 0 0 0 6 0V2M12 13v9M9 22h6" /></svg>
      </button>
      <button
        type="button"
        class="icon-btn mode-btn"
        :class="{ on: route.name === 'metronomo' }"
        aria-label="Metrônomo em tela cheia"
        title="Metrônomo em tela cheia"
        @click="router.push('/metronomo')"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6l4 18H5L9 3zM12 16l5-9M7 16h10" /></svg>
      </button>

      <button
        type="button"
        class="icon-btn voice-btn"
        :class="{ on: isVoiceEnabled }"
        :aria-pressed="isVoiceEnabled"
        :aria-label="isVoiceEnabled ? 'Voz ativada — desativar (V)' : 'Voz desativada — ativar (V)'"
        :title="isVoiceEnabled ? 'Voz ativada (V para desativar)' : 'Voz desativada (V para ativar)'"
        @click="toggleVoice()"
      >
        <span aria-hidden="true">{{ isVoiceEnabled ? '🔈' : '🔇' }}</span>
        <span class="hide-sm">{{ isVoiceEnabled ? 'Voz' : 'Mudo' }}</span>
      </button>

      <button
        type="button"
        class="icon-btn shortcuts-btn"
        :class="{ captured: keysCaptured }"
        :aria-label="keysCaptured ? 'Atalhos de teclado desativados: o teclado está tocando notas no afinador' : 'Atalhos de teclado (H)'"
        :title="keysCaptured ? 'Atalhos desativados: o teclado está tocando notas' : 'Atalhos de teclado (H)'"
        @click="openShortcuts"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /><path v-if="keysCaptured" d="M3 3l18 18" /></svg>
        <kbd v-if="!keysCaptured" class="hide-sm">H</kbd>
        <span v-else class="hide-sm keys-off">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
          Notas
        </span>
      </button>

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
        <dl :class="{ suspended: keysCaptured }">
          <template v-for="[k, d] in SHORTCUTS" :key="k">
            <dt><kbd>{{ k }}</kbd></dt>
            <dd>{{ d }}</dd>
          </template>
        </dl>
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
.voice-btn.on { border-color: var(--text-muted); color: var(--text); background: var(--surface-2); }
.account { position: relative; }
.avatar {
  width: 44px; height: 44px; border-radius: 999px; background: var(--line-2); border: 2px solid var(--accent);
  color: var(--accent-ink); font-weight: 700; overflow: hidden; padding: 0;
}
.avatar { position: relative; display: grid; place-items: center; }
.avatar.done { border-color: var(--ok); color: var(--ok-ink); }
/* Atalho no botão do cabeçalho: neutro, o amarelo fica reservado ao estado ativo */
.icon-btn kbd { color: var(--text-soft); }
/* Atalhos desativados (teclado tocando notas): tracejado = suspenso, ícone riscado */
.icon-btn.shortcuts-btn.captured { border-style: dashed; color: var(--text-muted); }
.keys-off { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-caption); color: var(--text-soft); }
.captured-note { margin: 0 0 12px; padding: 10px 12px; border-radius: 10px; background: var(--surface-2); border: 1px dashed var(--line-strong); color: var(--text-soft); font-size: var(--fs-caption); line-height: 1.6; }
.captured-note kbd { font-size: 11px; }
dl.suspended { opacity: .5; }
/* Rota ativa: estado neutro e forte (o amarelo fica com o "agora" dentro da tela) */
.icon-btn.mode-btn.on { color: var(--text-strong); border-color: var(--line-strong); }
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
.dialog dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 14px; align-items: center; font-size: var(--fs-body); color: var(--text-soft); }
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
@media (max-width: 420px) { .brand { display: none; } .app-header .actions { gap: 6px; } .app-header.app-header { padding-inline: 10px; } }
@media (max-width: 640px) {
  .app-header { padding: 10px 14px; gap: 10px; }
  .hide-sm { display: none; }
  .actions { gap: 8px; }
  .greet { font-size: var(--fs-body); }
  .streak-pill { gap: 6px; padding: 0 12px; }
  .streak-pill .today { padding-left: 6px; }
  .icon-btn { padding: 0 10px; }
  .icon-btn.mode-btn { min-width: 40px; padding: 0; justify-content: center; }
  /* Mobile: menu e ofensiva viram a mesma folha, ancorada no cabeçalho e
     alinhada às margens dele — nada de caixas soltas em alturas diferentes. */
  .account { position: static; }
  .menu, .popover {
    left: 14px; right: 14px; top: calc(100% + 8px); width: auto; min-width: 0;
    padding: 12px; border-radius: 14px;
  }
}
</style>
