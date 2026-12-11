import { addDays, endOfDay, startOfWeek } from 'date-fns'
import type { AgendaEvent, SessionRecord, Trail } from '@/types'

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

export type TimelineState = 'done' | 'partial' | 'missed' | 'now' | 'upcoming'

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
      const s = sessions.find((x) => x.id === event.id)
      let state: TimelineState
      if (s && (s.status === 'done' || s.status === 'partial' || s.status === 'missed')) state = s.status
      else if (event.start <= now && now < event.end) state = 'now'
      else if (event.end <= now) state = 'missed'
      else state = 'upcoming'
      return { event, state }
    })
}

/** Duração dos vídeos de um card em segundos (mesma regra de `exerciseDuration` na store). */
function cardSeconds(e: Trail['nodes'][number]['exercises'][number]): number {
  if (e.media && e.media.length > 0) return e.media.reduce((a, m) => a + (m.duration || 0), 0)
  if (e.videos && e.videos.length > 0) return e.videos.reduce((a, v) => a + (v.duration || 0), 0)
  return e.videoDuration || 0
}

/** Estimativa da sessão em minutos, arredondada para cima a múltiplos de 5 (30 sem vídeos). */
export function estimateMinutes(trail: Trail): number {
  let seconds = 0
  for (const n of trail.nodes) {
    for (const e of n.exercises) if (!e.archived) seconds += cardSeconds(e)
  }
  if (seconds <= 0) return 30
  return Math.ceil(seconds / 60 / 5) * 5
}

/** Janela de busca: semana do âncora ±7 dias (de 7 dias antes da segunda até o fim da segunda de duas semanas depois). */
export function weekWindow(anchor: Date): { timeMin: Date; timeMax: Date } {
  const monday = startOfWeek(anchor, { weekStartsOn: 1 })
  const timeMin = addDays(monday, -7)
  // Fim do dia da segunda-feira seguinte à próxima semana (inclusivo, 23:59:59.999 local)
  const timeMax = endOfDay(addDays(monday, 14))
  return { timeMin, timeMax }
}
