import { getLocalDayISO } from '@/lib/date'
import type { AgendaEvent, SessionRecord, SessionStatus } from '@/types'

/** Classifica a sessão: sem execução real = perdida; extra; concluída ou parcial. */
export function classifySession(input: {
  plannedStart: number
  plannedEnd: number
  realStart: number | null
  realEnd: number | null
  trailCompleted: boolean
  extra: boolean
}): SessionStatus {
  if (input.realStart === null || input.realEnd === null) return 'missed'
  if (input.extra) return 'extra'
  return input.trailCompleted ? 'done' : 'partial'
}

/** Chaves dos documentos de totais (mês e ano), pelo dia local do início. */
export function statsKeys(session: SessionRecord): [month: string, year: string] {
  return [session.date.slice(0, 7), session.date.slice(0, 4)]
}

/** Incrementos (caminhos com ponto) a aplicar nos totais para a sessão. */
export function statsDelta(session: SessionRecord): Record<string, number | true> {
  const minutes = session.status === 'missed' ? 0 : session.minutes
  const d: Record<string, number | true> = { minutes, [session.status]: 1 }
  if (session.instrument) d[`byInstrument.${session.instrument}`] = minutes
  if (session.trailId) d[`byTrail.${session.trailId}`] = minutes
  if (session.status !== 'missed') d[`days.${session.date}`] = true
  return d
}

/** Variação de humor ao trocar de `prev` para `next`. */
export function moodDelta(
  prev: number | null,
  next: number | null,
): { moodSum: number; moodCount: number } {
  return {
    moodSum: (next ?? 0) - (prev ?? 0),
    moodCount: (next !== null ? 1 : 0) - (prev !== null ? 1 : 0),
  }
}

const BACKFILL_DAYS = 90

/** Eventos já encerrados cujo início foi há até 90 dias sem sessão registrada viram sessões perdidas. */
export function missedToBackfill(
  events: AgendaEvent[],
  existingIds: Set<string>,
  now: Date,
): SessionRecord[] {
  const limit = now.getTime() - BACKFILL_DAYS * 86400000
  return events
    // sem trilha não há treino a cobrar
    .filter((e) => e.editable && !!e.trailId && !existingIds.has(e.id) && e.end <= now && e.start.getTime() >= limit)
    .map((e) => ({
      id: e.id,
      date: getLocalDayISO(e.start),
      trailId: e.trailId,
      instrument: null,
      plannedStart: e.start.getTime(),
      plannedEnd: e.end.getTime(),
      realStart: null,
      realEnd: null,
      status: 'missed' as const,
      minutes: 0,
      cardCount: 0,
      cardIds: [],
      mood: null,
      journalId: null,
    }))
}
