<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { usePwa } from '@/composables/usePwa'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import { useTheme, type ThemePreference } from '@/composables/useTheme'
import StreakPanel from '@/components/StreakPanel.vue'

defineProps<{ showShortcuts: boolean }>()
const emit = defineEmits<{ (e: 'update:showShortcuts', v: boolean): void }>()

const authStore = useAuthStore()
const brandHover = ref(false)
const streakStore = useStreakStore()
const routineStore = useRoutineStore()
const playerStore = usePlayerStore()

// Ofensiva conta dias; o que importa agora é o progresso de hoje
const stagesTotal = computed(() => routineStore.nodes.length)
const stagesDone = computed(() => routineStore.nodes.filter(n => n.completed).length)
const litToday = computed(() => stagesTotal.value > 0 && stagesDone.value === stagesTotal.value)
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
function openShortcuts() {
  close()
  emit('update:showShortcuts', true)
}

const streakBtn = ref<HTMLElement | null>(null)
const streakPop = ref<HTMLElement | null>(null)
const accountEl = ref<HTMLElement | null>(null)
function onDocPointerDown(e: PointerEvent) {
  if (!openPanel.value) return
  const t = e.target as Node
  const inside = [streakBtn.value, streakPop.value, accountEl.value].some(el => el?.contains(t))
  if (!inside) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openPanel.value) close()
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
      <span class="greet">{{ firstName ? `Olá, ${firstName}` : 'Trilha de Canto' }}</span>
    </div>

    <div class="actions">
      <button
        ref="streakBtn"
        type="button"
        class="streak-pill"
        :class="{ lit: litToday }"
        :aria-expanded="streakOpen"
        :aria-label="`Ofensiva: ${streakText}. Hoje: ${stagesDone} de ${stagesTotal} etapas.`"
        @click="toggle('streak')"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" :fill="litToday ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5" /></svg>
        <strong>{{ streakText }}</strong>
        <span class="today">hoje {{ stagesDone }}/{{ stagesTotal }}</span>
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

      <button type="button" class="icon-btn shortcuts-btn" aria-label="Atalhos de teclado (H)" title="Atalhos de teclado (H)" @click="openShortcuts">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
        <kbd class="hide-sm">H</kbd>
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
          <div class="menu-email">{{ authStore.user.email }}</div>
          <div class="theme-field" role="radiogroup" aria-labelledby="theme-label">
            <span id="theme-label" class="theme-label">Tema</span>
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
          <button v-if="canInstall && !isInstalled" type="button" role="menuitem" @click="promptInstall(); close()">Instalar app</button>
          <button type="button" role="menuitem" class="danger" @click="authStore.logout(); close()">Sair</button>
        </div>
      </div>
    </div>

    <div v-if="streakOpen" ref="streakPop" class="popover streak-pop">
      <StreakPanel />
    </div>

    <div v-if="showShortcuts" class="dialog-backdrop" @click.self="emit('update:showShortcuts', false)">
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <h2 id="shortcuts-title">Atalhos de teclado</h2>
        <dl>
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
.app-header {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-0);
  z-index: 30;
}
.brand { display: flex; align-items: center; gap: 12px; }
.greet { font-family: var(--font-display); font-weight: 600; font-size: var(--fs-title); }
.actions { display: flex; align-items: center; gap: 10px; }
.streak-pill {
  display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 14px; border-radius: 999px;
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-body);
}
.streak-pill { white-space: nowrap; }
.streak-pill svg { color: var(--text-dim); flex: none; }
.streak-pill.lit svg { color: var(--accent-ink); }
.streak-pill .today { padding-left: 8px; border-left: 1px solid var(--line-2); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.streak-pill.lit .today { color: var(--ok-ink); }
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
.menu-email { padding: 8px 10px; font-size: var(--fs-label); color: var(--text-muted); word-break: break-all; }
.menu button {
  height: 40px; text-align: left; padding: 0 10px; border-radius: 8px; background: transparent; border: 0; color: var(--text); font-size: var(--fs-body);
}
.menu button:hover { background: var(--surface-2); }
.menu .danger { color: var(--danger); }
.theme-field { display: flex; flex-direction: column; gap: 6px; padding: 6px 10px 10px; margin-bottom: 4px; border-bottom: 1px solid var(--line); }
.theme-label { font-size: var(--fs-caption); color: var(--text-muted); }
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
.streak-pop :deep(.streak-count) { color: var(--text-strong); }
.streak-pop :deep(.calendar-day:not(.practiced)) { background: var(--surface-2); }
.streak-pop :deep(.streak-label), .streak-pop :deep(.streak-stats) { color: var(--text-muted); }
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
@media (max-width: 640px) {
  .app-header { padding: 10px 14px; }
  .hide-sm { display: none; }
  /* Mobile: menu e ofensiva viram a mesma folha, ancorada no cabeçalho e
     alinhada às margens dele — nada de caixas soltas em alturas diferentes. */
  .account { position: static; }
  .menu, .popover {
    left: 14px; right: 14px; top: calc(100% + 8px); width: auto; min-width: 0;
    padding: 12px; border-radius: 14px;
  }
}
</style>
