import { describe, expect, it } from 'vitest'
import type { AgendaEvent } from '@/types'
import { fromVueCalChange, toVueCalEvent } from './agendaAdapter'

const base: AgendaEvent = {
  id: 'e1', calendarId: 'c1', title: 'Canto', color: '#8b5cf6', trailId: 't1', extra: false,
  recurringEventId: null, editable: true,
  start: new Date(2026, 11, 8, 9, 0), end: new Date(2026, 11, 8, 9, 30),
}

describe('agendaAdapter', () => {
  it('evento da trilha é arrastável e redimensionável', () => {
    const r = toVueCalEvent(base)
    expect(r.draggable).toBe(true)
    expect(r.resizable).toBe(true)
    expect(r.class).toContain('ag-ev--mine')
  })
  it('evento pessoal não arrasta nem redimensiona', () => {
    const r = toVueCalEvent({ ...base, editable: false })
    expect(r.draggable).toBe(false)
    expect(r.resizable).toBe(false)
    expect(r.class).toContain('ag-ev--personal')
  })
  it('ids são únicos por agenda', () => {
    expect(toVueCalEvent(base).id).not.toBe(toVueCalEvent({ ...base, calendarId: 'c2' }).id)
  })
  it('fromVueCalChange lê Date e string e mantém a duração sem fim', () => {
    const a = fromVueCalChange({ start: new Date(2026, 11, 9, 10, 0), end: new Date(2026, 11, 9, 10, 45) }, base)
    expect(a.end.getTime() - a.start.getTime()).toBe(45 * 60000)
    const b = fromVueCalChange({ start: '2026-12-09 10:15' }, base)
    expect(b.start).toEqual(new Date(2026, 11, 9, 10, 15))
    expect(b.end).toEqual(new Date(2026, 11, 9, 10, 45))
  })
})
