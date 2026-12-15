import { computed, ref } from 'vue'
import type { AgendaEvent } from '@/types'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { currentSlot, nextSlot } from '@/lib/schedule'
import { FORGOTTEN_MS } from '@/lib/training'
import { useClock } from '@/composables/useClock'

const SNOOZE_MS = 3600_000
// "Ainda estou treinando": compartilhado entre instâncias, só nesta abertura do app
const snoozedUntil = ref(0)

/** Só para testes: zera a memória compartilhada entre instâncias. */
export function resetSessionTracker(): void {
  snoozedUntil.value = 0
}

/** Relógio do Foco: horário em andamento, o próximo e o treino esquecido. Nada começa nem termina sozinho. */
export function useSessionTracker() {
  const calendar = useCalendarStore()
  const sessions = useSessionsStore()
  const now = useClock()

  const slot = computed<AgendaEvent | null>(() => currentSlot(calendar.trailEvents, now.value))
  const next = computed<AgendaEvent | null>(() => nextSlot(calendar.trailEvents, now.value))

  const forgotten = computed(() => {
    const a = sessions.active
    const t = now.value.getTime()
    return !!a && t - a.realStart >= FORGOTTEN_MS && t >= snoozedUntil.value
  })

  function snooze(): void {
    snoozedUntil.value = Date.now() + SNOOZE_MS
  }

  /** Encerrar um treino aberto há horas: volta a perguntar a que horas terminou. */
  function askEnd(): void {
    snoozedUntil.value = 0
  }

  return { now, slot, next, forgotten, snooze, askEnd }
}
