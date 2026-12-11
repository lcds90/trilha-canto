import { describe, expect, it } from 'vitest'
import { resolveInitialRoute } from './initialRoute'
import type { AgendaEvent } from '@/types'

const now = new Date('2026-12-11T10:30:00')
const ev = (): AgendaEvent => ({
  id: 'e1', calendarId: 'c', title: 'Treino', start: new Date('2026-12-11T10:00:00'), end: new Date('2026-12-11T11:00:00'),
  color: '#fff', trailId: 't1', extra: false, recurringEventId: null, editable: true,
})

describe('resolveInitialRoute', () => {
  it('vai ao Foco com horário agora e focusOnOpen', () => {
    expect(resolveInitialRoute({ now, trailEvents: [ev()], focusOnOpen: true })).toBe('/foco')
  })
  it('vai à Agenda sem horário agora', () => {
    expect(resolveInitialRoute({ now, trailEvents: [], focusOnOpen: true })).toBe('/agenda')
  })
  it('vai à Agenda com horário e focusOnOpen desligado', () => {
    expect(resolveInitialRoute({ now, trailEvents: [ev()], focusOnOpen: false })).toBe('/agenda')
  })
})
