<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import SlotSuggestion from '@/components/focus/SlotSuggestion.vue'
import NextSlotCountdown from '@/components/focus/NextSlotCountdown.vue'
import TodayTimeline from '@/components/focus/TodayTimeline.vue'
import { useStartScreen } from '@/composables/useStartScreen'
import { useSessionTracker } from '@/composables/useSessionTracker'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'

/** O que fazer agora: horário atual ou próximo, agenda de hoje e a sugestão de horário. */
const { openLauncher } = useStartScreen()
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

const running = computed(() => !!(slot.value || sessions.active))
// Sessão começada antes do horário (ou treino extra) não tem "slot": procura o evento dela
const current = computed(() => slot.value ?? calendar.events.find((e) => e.id === sessions.active?.eventId) ?? null)
const currentText = computed(() =>
  current.value ? `Agora ${format(current.value.start, 'HH:mm', { locale: ptBR })} · ${current.value.title}` : 'Treino em andamento')
</script>

<template>
  <div class="focus-session">
    <TodayTimeline :now="now" />
    <div v-if="running" class="session">
      <p class="now">{{ currentText }}</p>
      <span class="sep" aria-hidden="true"></span>
      <div class="actions">
        <button v-if="sessions.active" type="button" class="pill" @click="onEnd">Encerrar treino</button>
        <button v-if="slot" type="button" class="pill" @click="openLauncher()">Outra trilha</button>
      </div>
    </div>
    <NextSlotCountdown
      v-else-if="!idleHidden"
      class="session"
      :next="next"
      :connected="calendar.tokenState === 'connected'"
      :now="now"
      :last-trail-name="trails.activeTrail?.name ?? null"
      @early="run(() => enter($event, 'replace'), 'Não foi possível começar o treino.')"
      @continue-last="idleHidden = true"
      @other="openLauncher()"
    />
    <div v-if="suggestion || actionError" class="extra">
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
      <p v-if="actionError" class="err" role="alert">{{ actionError }}</p>
    </div>
  </div>
</template>

<style scoped>
.focus-session { display: contents; }
.session { flex: 0 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.now { margin: 0 8px 0 0; min-width: 0; font-size: var(--fs-body); color: var(--text); overflow-wrap: anywhere; }
.pill { font: inherit; font-weight: 500; font-size: var(--fs-label); min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); cursor: pointer; }
.extra { flex-basis: 100%; min-width: 0; max-height: 40vh; overflow-y: auto; }
.err { margin: 4px 0 0; font-size: var(--fs-label); color: var(--danger); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
@media (max-width: 640px) { .session { display: contents; } .now { flex: 1 1 200px; margin: 0; } .actions { flex-basis: 100%; } }
</style>
