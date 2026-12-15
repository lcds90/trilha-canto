import { addDays, endOfDay, startOfWeek } from 'date-fns'
import type { AgendaEvent, SessionRecord } from '@/types'
import { eventIdOf } from '@/lib/training'

/** Evento da agenda Trilha Musical em andamento agora (ignora eventos pessoais). */
export function currentSlot(events: AgendaEvent[], now: Date): AgendaEvent | null {
  return events.find((e) => e.editable && e.start <= now && now < e.end) ?? null
}

/** Próximo evento da agenda Trilha Musical que ainda não começou. */
export function nextSlot(events: AgendaEvent[], now: Date): AgendaEvent | null {
  const future = events.filter((e) => e.editable && e.start > now)
  future.sort((a, b) => a.start.getTime() - b.start.getTime())
  return future[0] ?? null
}

export type TimelineState = 'done' | 'missed' | 'now' | 'upcoming'

/** Linha do tempo de hoje: cada evento com seu estado. */
export function todayTimeline(
  events: AgendaEvent[],
  sessions: SessionRecord[],
  now: Date,
): Array<{ event: AgendaEvent; state: TimelineState }> {
  return events
    .filter((e) => e.editable)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .map((event) => {
      const found = sessions.filter((x) => eventIdOf(x) === event.id)
      let state: TimelineState
      // Status antigos (parcial, extra) também são treino feito
      if (found.length) state = found.some((s) => s.status !== 'missed') ? 'done' : 'missed'
      else if (event.start <= now && now < event.end) state = 'now'
      else if (event.end <= now) state = 'missed'
      else state = 'upcoming'
      return { event, state }
    })
}

/** Janela de busca: semana do âncora ±7 dias (de 7 dias antes da segunda até o fim da segunda de duas semanas depois). */
export function weekWindow(anchor: Date): { timeMin: Date; timeMax: Date } {
  const monday = startOfWeek(anchor, { weekStartsOn: 1 })
  const timeMin = addDays(monday, -7)
  // Fim do dia da segunda-feira seguinte à próxima semana (inclusivo, 23:59:59.999 local)
  const timeMax = endOfDay(addDays(monday, 14))
  return { timeMin, timeMax }
}
