import type { AgendaEvent } from '@/types'
import { currentSlot } from '@/lib/schedule'

/** Rota de abertura: Foco quando há horário agora e a preferência permite; senão a Agenda. */
export function resolveInitialRoute(input: {
  now: Date
  trailEvents: AgendaEvent[]
  focusOnOpen: boolean
}): '/foco' | '/agenda' {
  if (input.focusOnOpen && currentSlot(input.trailEvents, input.now)) return '/foco'
  return '/agenda'
}
