import { describe, expect, it } from 'vitest'
import { currentSlot, estimateMinutes, nextSlot, weekWindow } from './schedule'
import { getLocalDayISO } from './date'
import type { AgendaEvent, Trail } from '@/types'

function ev(id: string, s: string, e: string, trailId: string | null): AgendaEvent {
  return { id, calendarId: 'c', title: id, start: new Date(`2026-12-11T${s}:00`), end: new Date(`2026-12-11T${e}:00`), color: '#fff', trailId, extra: false, recurringEventId: null, editable: true }
}
function trailWithSeconds(secs: number[]): Trail {
  return { id: 't', name: 't', instrument: 'canto', origin: 'default', hidden: false, createdAt: 0, updatedAt: 0,
    nodes: [{ id: 'n', title: 'n', time: '', color: '#ffe500', completed: false,
      exercises: secs.map((d, i) => ({ id: `e${i}`, videoDuration: d })) }] } as unknown as Trail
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
  it('estimateMinutes arredonda a 5 e usa 30 sem vídeos', () => {
    expect(estimateMinutes(trailWithSeconds([0]))).toBe(30)
    expect(estimateMinutes(trailWithSeconds([600, 125]))).toBe(15)
  })
  it('weekWindow cobre a semana ±7 dias', () => {
    const w = weekWindow(new Date('2026-12-11T12:00:00'))
    expect(getLocalDayISO(w.timeMin)).toBe('2026-11-30')
    expect(getLocalDayISO(w.timeMax)).toBe('2026-12-21')
  })
})
