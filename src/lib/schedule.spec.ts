import { describe, expect, it } from 'vitest'
import { todayTimeline, currentSlot, nextSlot, weekWindow } from './schedule'
import { getLocalDayISO } from './date'
import type { AgendaEvent, SessionRecord } from '@/types'

function ev(id: string, s: string, e: string, trailId: string | null): AgendaEvent {
  return { id, calendarId: 'c', title: id, start: new Date(`2026-12-11T${s}:00`), end: new Date(`2026-12-11T${e}:00`), color: '#fff', trailId, extra: false, recurringEventId: null, editable: true }
}

describe('schedule', () => {
  it('currentSlot acha o evento de trilha em andamento', () => {
    expect(currentSlot([ev('a', '10:00', '10:30', 'canto-essencial')], new Date('2026-12-11T10:15:00'))?.id).toBe('a')
  })
  it('currentSlot ignora evento pessoal (trailId null e não editável)', () => {
    expect(currentSlot([{ ...ev('p', '10:00', '11:00', null), editable: false }], new Date('2026-12-11T10:15:00'))).toBeNull()
  })
  it('nextSlot devolve o próximo evento futuro', () => {
    expect(nextSlot([ev('b', '12:00', '13:00', null), ev('a', '11:00', '12:00', null)], new Date('2026-12-11T10:15:00'))?.id).toBe('a')
  })
  it('weekWindow cobre a semana ±7 dias', () => {
    const w = weekWindow(new Date('2026-12-11T12:00:00'))
    expect(getLocalDayISO(w.timeMin)).toBe('2026-11-30')
    expect(getLocalDayISO(w.timeMax)).toBe('2026-12-21')
  })
  describe('todayTimeline', () => {
    const sess = (id: string, status: SessionRecord['status']) => ({ id, status }) as SessionRecord
    it('qualquer treino gravado é feito: parcial e extra antigos inclusive', () => {
      const evs = [ev('a', '08:00', '09:00', 't'), ev('b', '09:00', '10:00', 't'), ev('c', '10:00', '11:00', 't'), ev('d', '11:00', '12:00', 't')]
      const r = todayTimeline(evs, [sess('a', 'done'), sess('b', 'partial'), sess('c', 'missed'), sess('d', 'extra')], new Date('2026-12-11T20:00:00'))
      expect(r.map((x) => x.state)).toEqual(['done', 'done', 'missed', 'done'])
    })
    it('casa o treino pelo eventId, e o feito vence o perdido do mesmo horário', () => {
      const evs = [ev('a', '08:00', '09:00', 't'), ev('b', '09:00', '10:00', 't')]
      const linked = (id: string, eventId: string | null) => ({ id, eventId, status: 'done' }) as SessionRecord
      const r = todayTimeline(evs, [sess('a', 'missed'), linked('r1', 'a'), linked('b', null)], new Date('2026-12-11T20:00:00'))
      expect(r.map((x) => x.state)).toEqual(['done', 'missed'])
    })
    it('sem sessão: missed, now e upcoming pelo horário', () => {
      const evs = [ev('a', '08:00', '09:00', 't'), ev('b', '10:00', '11:00', 't'), ev('c', '12:00', '13:00', 't')]
      const r = todayTimeline(evs, [], new Date('2026-12-11T10:30:00'))
      expect(r.map((x) => x.state)).toEqual(['missed', 'now', 'upcoming'])
    })
  })
})
