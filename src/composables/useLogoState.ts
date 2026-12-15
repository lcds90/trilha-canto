import { computed, type ComputedRef } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { useClock } from '@/composables/useClock'
import { resolveLogoState, type LogoState } from '@/lib/logoState'
import { FORGOTTEN_MS } from '@/lib/training'

/** Ícone do momento: sessão em curso → próximo horário de hoje → 🎶. */
export function useLogoState(): ComputedRef<LogoState> {
  const sessions = useSessionsStore()
  const calendar = useCalendarStore()
  const trails = useTrailsStore()
  const now = useClock()
  // O treino não tem fim marcado: vale até o limite de "esquecido"
  return computed(() => {
    const a = sessions.active
    const active = a ? { eventId: a.id, trailId: a.trailId, plannedStart: a.realStart, plannedEnd: a.realStart + FORGOTTEN_MS } : null
    return resolveLogoState({ active, events: calendar.trailEvents, trails: trails.trails, now: now.value })
  })
}
