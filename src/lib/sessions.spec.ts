import { describe, expect, it } from 'vitest'
import { missedToBackfill, moodDelta, statsDelta, statsKeys } from './sessions'
import type { AgendaEvent, SessionRecord } from '@/types'

const base = { plannedStart: 1, plannedEnd: 2, realStart: 1, realEnd: 2, trailCompleted: true, extra: false }
function session(o: Partial<SessionRecord> = {}): SessionRecord {
  return { id: 's', date: '2026-12-11', trailId: 'canto-essencial', instrument: 'canto', plannedStart: 0, plannedEnd: 0,
    realStart: 0, realEnd: 0, status: 'done', minutes: 25, cardCount: 3, cardIds: [], mood: null, journalId: null, ...o }
}
function ev(id: string, start: Date): AgendaEvent {
  return { id, calendarId: 'c', title: id, start, end: new Date(start.getTime() + 1800000), color: '#fff', trailId: 'x', extra: false, recurringEventId: null, editable: true }
}

describe('sessions', () => {
  it('sessão que cruza a meia-noite conta no dia e mês do início', () => {
    const s = session({ plannedStart: +new Date('2026-12-31T23:30:00'), date: '2026-12-31' })
    expect(statsKeys(s)).toEqual(['2026-12', '2026'])
    expect(statsDelta(s)['days.2026-12-31']).toBe(true)
  })
  it('statsDelta soma minutos por instrumento/trilha e omite days em missed', () => {
    const d = statsDelta(session())
    expect(d['minutes']).toBe(25)
    expect(d['byInstrument.canto']).toBe(25)
    expect(d['byTrail.canto-essencial']).toBe(25)
    expect(d['done']).toBe(1)
    expect(statsDelta(session({ status: 'missed' }))['days.2026-12-11']).toBeUndefined()
  })
  it('missedToBackfill ignora existentes, futuros e > 90 dias', () => {
    const now = new Date('2026-12-11T12:00:00')
    const out = missedToBackfill([
      ev('exists', new Date('2026-12-10T10:00:00')),
      ev('future', new Date('2026-12-12T10:00:00')),
      ev('old', new Date(now.getTime() - 100 * 86400000)),
      ev('ok', new Date('2026-12-09T10:00:00')),
    ], new Set(['exists']), now)
    expect(out).toHaveLength(1)
    expect(out[0]!.id).toBe('ok')
    expect(out[0]!.status).toBe('missed')
  })
  it('backfill de evento que cruza a meia-noite usa dia e mês do início', () => {
    const now = new Date('2027-01-05T12:00:00')
    const e = { ...ev('m', new Date('2026-12-31T23:30:00')), end: new Date('2027-01-01T00:30:00') }
    const [s] = missedToBackfill([e], new Set(), now)
    expect(s!.date).toBe('2026-12-31')
    expect(statsKeys(s!)).toEqual(['2026-12', '2026'])
  })
  it('backfill exclui início há 91 dias (mesmo terminando há 89) e evento em andamento', () => {
    const now = new Date('2026-12-11T12:00:00')
    const start = new Date(now.getTime() - 91 * 86400000)
    const longo = { ...ev('longo', start), end: new Date(now.getTime() - 89 * 86400000) }
    const andamento = { ...ev('agora', new Date('2026-12-11T11:30:00')), end: new Date('2026-12-11T12:30:00') }
    expect(missedToBackfill([longo, andamento], new Set(), now)).toEqual([])
  })
  it('moodDelta: novo, troca e remoção', () => {
    expect(moodDelta(null, 4)).toEqual({ moodSum: 4, moodCount: 1 })
    expect(moodDelta(4, 2)).toEqual({ moodSum: -2, moodCount: 0 })
    expect(moodDelta(4, null)).toEqual({ moodSum: -4, moodCount: -1 })
  })

  it('missedToBackfill ignora os eventos criados por treinos', () => {
    const past = { id: 'x', calendarId: 'trail', title: 'x', start: new Date(2026, 11, 1, 9), end: new Date(2026, 11, 1, 10), color: '#000', trailId: 't1', extra: true, recurringEventId: null, editable: true }
    expect(missedToBackfill([past], new Set(), new Date(2026, 11, 2))).toEqual([])
  })
})
