import { describe, expect, it } from 'vitest'
import { createFakeCalendarDeps } from './fakeCalendar'

const seed = {
  calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
  trailCalendarId: 'trail',
  events: [],
}

describe('fakeCalendar', () => {
  it('cria e lista na janela, com ids fake-<n>', async () => {
    const { api, auth } = createFakeCalendarDeps(seed)
    expect(auth.state.value).toBe('connected')
    const start = new Date(2026, 11, 8, 9, 0)
    const created = await api.createSlot('trail', { trailId: 't1', title: 'Canto', start, end: new Date(2026, 11, 8, 9, 30) })
    expect(created.id).toBe('fake-1')
    const list = await api.listEvents('trail', new Date(2026, 11, 1), new Date(2026, 11, 20), 'trail')
    expect(list.map((e) => e.id)).toEqual(['fake-1'])
    expect(await api.listEvents('trail', new Date(2027, 0, 1), new Date(2027, 0, 8), 'trail')).toEqual([])
  })
})
