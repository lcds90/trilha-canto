import { computed, type ComputedRef } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { useClock } from '@/composables/useClock'
import { resolveLogoState, type LogoState } from '@/lib/logoState'

/** Ícone do momento: sessão em curso → próximo horário de hoje → 🎶. */
export function useLogoState(): ComputedRef<LogoState> {
  const sessions = useSessionsStore()
  const calendar = useCalendarStore()
  const trails = useTrailsStore()
  const now = useClock()
  return computed(() => resolveLogoState({ active: sessions.active, events: calendar.trailEvents, trails: trails.trails, now: now.value }))
}
