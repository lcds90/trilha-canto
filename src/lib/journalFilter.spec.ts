import { describe, expect, it } from 'vitest'
import type { JournalEntry, SessionRecord } from '@/types'
import { filterJournal } from './journalFilter'

const entry = (o: Partial<JournalEntry>): JournalEntry => ({
  id: 'e', sessionId: null, trailId: 't1', instrument: 'canto', date: '2026-12-10', text: '', mood: 3, createdAt: 1, updatedAt: 1, ...o,
})
const session = (o: Partial<SessionRecord>): SessionRecord => ({
  id: 's', date: '2026-12-10', trailId: 't1', instrument: 'canto', plannedStart: 0, plannedEnd: 0, realStart: 0, realEnd: 0,
  status: 'done', minutes: 30, cardCount: 0, cardIds: [], mood: null, journalId: null, ...o,
})
const all = { instrument: 'all', trailId: 'all', query: '' } as const

const items = [
  { entry: entry({ id: 'a', text: 'Vóz cansada hoje' }), session: null },
  { entry: entry({ id: 'b', text: 'Acordes novos', instrument: 'violao', trailId: 't2' }), session: null },
  { entry: null, session: session({ id: 'c' }) },
]

describe('filterJournal', () => {
  it('sem filtros devolve tudo', () => expect(filterJournal(items, all)).toHaveLength(3))
  it('busca sem acento por prefixo de palavra', () => {
    const r = filterJournal(items, { ...all, query: 'voz' })
    expect(r.map((i) => i.entry?.id)).toEqual(['a'])
    expect(filterJournal(items, { ...all, query: 'cans' })).toHaveLength(1)
    expect(filterJournal(items, { ...all, query: 'ansada' })).toHaveLength(0)
  })
  it('filtra por instrumento e trilha', () => {
    expect(filterJournal(items, { ...all, instrument: 'violao' }).map((i) => i.entry?.id)).toEqual(['b'])
    expect(filterJournal(items, { ...all, trailId: 't2' })).toHaveLength(1)
  })
  it('sessão sem anotação fica sem texto e sai com busca', () => {
    expect(filterJournal(items, { ...all, instrument: 'canto' }).map((i) => i.session?.id ?? i.entry?.id)).toEqual(['a', 'c'])
    expect(filterJournal(items, { ...all, query: 'voz' }).some((i) => i.session)).toBe(false)
  })
})
