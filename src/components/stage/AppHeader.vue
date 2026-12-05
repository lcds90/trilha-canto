<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useStreakStore } from '@/stores/streak'
import { useRoutineStore } from '@/stores/routine'
import { usePwa } from '@/composables/usePwa'
import { useVoiceCoach } from '@/composables/useVoiceCoach'
import StreakPanel from '@/components/StreakPanel.vue'

defineProps<{ showShortcuts: boolean }>()
const emit = defineEmits<{ (e: 'update:showShortcuts', v: boolean): void }>()

const authStore = useAuthStore()
const brandHover = ref(false)
const streakStore = useStreakStore()
const routineStore = useRoutineStore()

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

const menuOpen = ref(false)
const streakOpen = ref(false)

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
      <AppLogo :play="brandHover" />
      <span class="greet">{{ firstName ? `Olá, ${firstName}` : 'Trilha de Canto' }}</span>
    </div>

    <div class="actions">
      <button
        type="button"
        class="streak-pill"
        :class="{ lit: litToday }"
        :aria-expanded="streakOpen"
        :aria-label="`Ofensiva: ${streakText}. Hoje: ${stagesDone} de ${stagesTotal} etapas.`"
        @click="streakOpen = !streakOpen"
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

      <button type="button" class="icon-btn shortcuts-btn" aria-label="Atalhos de teclado (H)" title="Atalhos de teclado (H)" @click="emit('update:showShortcuts', true)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
        <kbd class="hide-sm">H</kbd>
      </button>

      <div class="account">
        <button
          v-if="authStore.user"
          type="button"
          class="avatar"
          :class="{ pending: authStore.user.photoURL && !photoLoaded && !photoFailed }"
          :aria-label="`Conta: ${authStore.user.email ?? ''}`"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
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
          <button v-if="canInstall && !isInstalled" type="button" role="menuitem" @click="promptInstall(); menuOpen = false">Instalar app</button>
          <button type="button" role="menuitem" class="danger" @click="authStore.logout(); menuOpen = false">Sair</button>
        </div>
      </div>
    </div>

    <div v-if="streakOpen" class="popover streak-pop">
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
.streak-pill.lit svg { color: var(--accent); }
.streak-pill .today { padding-left: 8px; border-left: 1px solid var(--line-2); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.streak-pill.lit .today { color: var(--ok); }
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
  color: var(--accent); font-weight: 700; overflow: hidden; padding: 0;
}
.avatar { position: relative; display: grid; place-items: center; }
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
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: 0 16px 40px rgba(0,0,0,.5);
  display: flex; flex-direction: column; gap: 4px;
}
.menu-email { padding: 8px 10px; font-size: var(--fs-label); color: var(--text-muted); word-break: break-all; }
.menu button {
  height: 40px; text-align: left; padding: 0 10px; border-radius: 8px; background: transparent; border: 0; color: var(--text); font-size: var(--fs-body);
}
.menu button:hover { background: var(--surface-2); }
.menu .danger { color: var(--danger); }
.popover {
  position: absolute; right: 24px; top: 64px; width: min(360px, calc(100vw - 32px)); padding: 14px; border-radius: 14px;
  background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: 0 16px 40px rgba(0,0,0,.5);
}
.streak-pop :deep(.streak-count) { color: #fff; }
.streak-pop :deep(.calendar-day:not(.practiced)) { background: var(--surface-2); }
.streak-pop :deep(.streak-label), .streak-pop :deep(.streak-stats) { color: var(--text-muted); }
.dialog-backdrop {
  position: fixed; inset: 0; background: rgba(4, 5, 12, .7); display: flex; align-items: center; justify-content: center; z-index: 100; padding: 16px;
}
.dialog {
  width: min(420px, 100%); padding: 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2);
  display: flex; flex-direction: column; gap: 14px;
}
.dialog h2 { font-family: var(--font-display); font-size: var(--fs-title-lg); }
.dialog dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 14px; align-items: center; font-size: var(--fs-body); color: var(--text-soft); }
kbd {
  display: inline-block; min-width: 28px; padding: 3px 8px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--line-2);
  color: var(--accent); font-family: var(--font-display); font-weight: 700; font-size: var(--fs-label); text-align: center;
}
.btn-primary {
  align-self: flex-end; height: 44px; padding: 0 20px; border-radius: 10px; background: var(--accent); border: 0; color: var(--surface-0); font-weight: 700;
}
@media (max-width: 640px) {
  .app-header { padding: 10px 14px; }
  .hide-sm { display: none; }
}
</style>
