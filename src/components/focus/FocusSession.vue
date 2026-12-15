<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import NextSlotCountdown from '@/components/focus/NextSlotCountdown.vue'
import TodayTimeline from '@/components/focus/TodayTimeline.vue'
import { FORGOTTEN_MS } from '@/lib/training'
import { useSessionTracker } from '@/composables/useSessionTracker'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'

/** O que fazer agora: iniciar ou encerrar o treino, horário atual ou próximo e a agenda de hoje. */
const calendar = useCalendarStore()
const sessions = useSessionsStore()
const trails = useTrailsStore()
const { now, slot, next, askEnd } = useSessionTracker()

// Garante os horários frescos (usa cache e validade, então é barato)
onMounted(() => { void calendar.loadWindow(new Date()).catch(() => {}) })

// Erro das ações do Foco (iniciar, encerrar): fica visível mesmo depois que o treino some
const actionError = ref('')
async function run(fn: () => unknown, fallback: string) {
  actionError.value = ''
  try { await fn() } catch (e) { actionError.value = e instanceof Error ? e.message : fallback }
}
// Treino esquecido: sem perguntar a hora, "agora" somaria horas que não foram treinadas
const onEnd = () => run(() => {
  const a = sessions.active
  if (a && now.value.getTime() - a.realStart >= FORGOTTEN_MS) return askEnd()
  return sessions.finish()
}, 'Não foi possível encerrar o treino.')
const onStart = (trailId: string) => run(() => {
  trails.activate(trailId)
  sessions.start(trailId)
}, 'Não foi possível começar o treino.')

const running = computed(() => {
  const a = sessions.active
  if (!a) return null
  return {
    name: trails.trails.find((t) => t.id === a.trailId)?.name ?? 'treino',
    minutes: Math.max(0, Math.floor((now.value.getTime() - a.realStart) / 60000)),
  }
})
const open = computed(() => trails.activeTrail)
// Horário em andamento de outra trilha: dá para começar o dele sem trocar a trilha antes
const slotTrail = computed(() => {
  const id = slot.value?.trailId
  return id && id !== open.value?.id && trails.trails.some((t) => t.id === id) ? id : null
})
</script>

<template>
  <div class="focus-session">
    <TodayTimeline :now="now" />
    <div v-if="running" class="session">
      <p class="now">Treinando {{ running.name }} · <strong class="readout">{{ running.minutes }} min</strong></p>
      <span class="sep" aria-hidden="true"></span>
      <div class="actions">
        <button type="button" class="pill" data-training-toggle aria-keyshortcuts="S" @click="onEnd">Encerrar treino</button>
      </div>
    </div>
    <template v-else>
      <p v-if="slot" class="now">Agora {{ format(slot.start, 'HH:mm', { locale: ptBR }) }} · {{ slot.title }}</p>
      <NextSlotCountdown
        v-else-if="next || calendar.tokenState === 'connected'"
        class="session"
        :next="next"
        :connected="calendar.tokenState === 'connected'"
        :now="now"
      />
      <div v-if="open" class="actions">
        <!-- Com o cartão "Iniciar o treino?" aberto, o amarelo fica só nele -->
        <button type="button" class="pill" :class="{ primary: sessions.prompt?.kind !== 'start' }" data-training-toggle aria-keyshortcuts="S" @click="onStart(open.id)">Iniciar treino de {{ open.name }}</button>
        <button v-if="slotTrail" type="button" class="pill" @click="onStart(slotTrail)">Iniciar {{ slot!.title }}</button>
      </div>
    </template>
    <div v-if="actionError" class="extra">
      <p class="err" role="alert">{{ actionError }}</p>
    </div>
  </div>
</template>

<style scoped>
.focus-session { display: contents; }
.session { flex: 0 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.now { margin: 0 8px 0 0; min-width: 0; font-size: var(--fs-body); color: var(--text); overflow-wrap: anywhere; }
.readout { font-family: var(--font-display); font-size: var(--fs-title); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--text-strong); }
.pill { font: inherit; font-weight: 500; font-size: var(--fs-label); min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); cursor: pointer; }
.extra { flex-basis: 100%; min-width: 0; max-height: 40vh; overflow-y: auto; }
.err { margin: 4px 0 0; font-size: var(--fs-label); color: var(--danger); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.pill.primary { background: var(--accent); color: var(--on-accent); border-color: transparent; }
.pill:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 640px) { .session { display: contents; } .now { flex: 1 1 200px; margin: 0; } .actions { flex-basis: 100%; } }
</style>
