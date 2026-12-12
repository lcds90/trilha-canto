<script setup lang="ts">
import { onMounted, ref } from 'vue'
import StageMap from '@/components/stage/StageMap.vue'
import StageView from '@/components/stage/StageView.vue'
import TrailLauncher from '@/components/TrailLauncher.vue'
import SlotSuggestion from '@/components/focus/SlotSuggestion.vue'
import NextSlotCountdown from '@/components/focus/NextSlotCountdown.vue'
import TodayTimeline from '@/components/focus/TodayTimeline.vue'
import { useStartScreen } from '@/composables/useStartScreen'
import { useSessionTracker } from '@/composables/useSessionTracker'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'

// A ajuda de atalhos é aberta pelo cabeçalho; o estado vive no App.vue
const shortcutsOpen = defineModel<boolean>('shortcutsOpen', { default: false })
// Escolha da trilha no lugar do palco enquanto o launcher estiver aberto
const { launcherOpen, openLauncher } = useStartScreen()
const calendar = useCalendarStore()
const sessions = useSessionsStore()
const trails = useTrailsStore()
const { now, slot, next, conflict, suggestion, enter, enterWithTrail, swapSlotTrail, endNow } = useSessionTracker()

// Garante os horários frescos (usa cache e validade, então é barato)
onMounted(() => { void calendar.loadWindow(new Date()).catch(() => {}) })

const idleHidden = ref(false)
// Erro das ações do Foco (encerrar, começar antes): fica visível mesmo depois que a sessão some
const actionError = ref('')
async function run(fn: () => Promise<void>, fallback: string) {
  actionError.value = ''
  try { await fn() } catch (e) { actionError.value = e instanceof Error ? e.message : fallback }
}
const onEnd = () => run(endNow, 'Não foi possível encerrar o treino.')
</script>

<template>
  <TrailLauncher v-if="launcherOpen" />
  <div v-else class="foco">
    <div class="top">
      <SlotSuggestion
        v-if="suggestion"
        :key="suggestion.id"
        :event="suggestion"
        :conflict="conflict"
        :on-enter="(ev) => enter(ev, 'replace')"
        :on-enter-with-trail="enterWithTrail"
        :on-swap="swapSlotTrail"
        :on-extra="(ev) => enter(ev, 'extra')"
      />
      <NextSlotCountdown
        v-else-if="!slot && !idleHidden"
        :next="next"
        :now="now"
        :last-trail-name="trails.activeTrail?.name ?? null"
        @early="run(() => enter($event, 'replace'), 'Não foi possível começar o treino.')"
        @continue-last="idleHidden = true"
        @other="openLauncher()"
      />
      <TodayTimeline :now="now" />
      <div v-if="slot || sessions.active" class="row">
        <button v-if="slot" type="button" class="link" @click="openLauncher()">Treinar outra trilha</button>
        <button v-if="sessions.active" type="button" class="end-btn" @click="onEnd">Encerrar treino</button>
      </div>
      <p v-if="actionError" class="err" role="alert">{{ actionError }}</p>
    </div>
    <div class="app-body">
      <StageMap />
      <StageView v-model:shortcuts-open="shortcutsOpen" />
    </div>
  </div>
</template>

<style scoped>
.foco { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.top { flex: none; display: flex; flex-direction: column; gap: 8px; padding: 8px 12px; max-height: 40vh; overflow-y: auto; }
.top:empty { display: none; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; }
.link { background: none; border: 0; min-height: 40px; padding: 2px; font: inherit; font-size: var(--fs-label); color: var(--text-soft); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.link:focus-visible, .end-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.end-btn { font: inherit; font-size: var(--fs-label); min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); cursor: pointer; }
.err { margin: 4px 0 0; font-size: .8rem; color: var(--danger); }
.app-body {
  flex: 1;
  min-height: 0;
  display: flex;
}

@media (max-width: 900px) {
  .app-body { flex-direction: column; }
}
</style>
