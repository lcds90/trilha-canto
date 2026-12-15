import { getLocalDayISO } from '@/lib/date'
import type { AgendaEvent, SessionRecord } from '@/types'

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

/** Variação dos totais ao corrigir (`next`) ou excluir (`null`) um treino. Os dias marcados não são desfeitos. */
export function statsChange(prev: SessionRecord, next: SessionRecord | null): Record<string, number | true> {
  const before = statsDelta(prev)
  const after = next ? statsDelta(next) : {}
  const out: Record<string, number | true> = {}
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = after[k]
    if (a === true) out[k] = true
    else if (before[k] !== true) out[k] = (a ?? 0) - ((before[k] as number | undefined) ?? 0)
  }
  return out
}

/** Registro de um horário que passou sem treino. O id é o do evento. */
export function missedRecord(eventId: string, trailId: string | null, start: number, end: number): SessionRecord {
  return {
    id: eventId,
    date: getLocalDayISO(new Date(start)),
    trailId,
    instrument: null,
    plannedStart: start,
    plannedEnd: end,
    realStart: null,
    realEnd: null,
    status: 'missed',
    minutes: 0,
    cardCount: 0,
    cardIds: [],
    mood: null,
    journalId: null,
  }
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
    .filter((e) => e.editable && !e.extra && !!e.trailId && !existingIds.has(e.id) && e.end <= now && e.start.getTime() >= limit)
    .map((e) => missedRecord(e.id, e.trailId, e.start.getTime(), e.end.getTime()))
}
