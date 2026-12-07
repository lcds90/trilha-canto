import { describe, expect, it } from 'vitest'
import { buildTodayCards, cardKey, dayInstruments, groupCardsByTrail, parseCardKey } from './historyKeys'
import type { Trail } from '@/types'

const trail = (id: string, instrument: string, done: boolean): Trail => ({
  id, instrument, nodes: [{ id: 'n1', completed: false, exercises: [{ name: 'A', completed: done, archived: false }] }],
} as unknown as Trail)

describe('historyKeys', () => {
  it('cardKey e parseCardKey', () => {
    expect(cardKey('t', 'n')).toBe('t/n')
    expect(parseCardKey('respiracao')).toEqual({ trailId: 'canto-essencial', nodeId: 'respiracao' })
    expect(parseCardKey('violao-essencial/acordes')).toEqual({ trailId: 'violao-essencial', nodeId: 'acordes' })
  })
  it('groupCardsByTrail', () => {
    expect(groupCardsByTrail({ respiracao: ['A'], 'violao-essencial/acordes': ['B'] })).toEqual({
      'canto-essencial': { respiracao: ['A'] }, 'violao-essencial': { acordes: ['B'] },
    })
  })
  it('buildTodayCards só com violão concluído', () => {
    const r = buildTodayCards([trail('canto-essencial', 'canto', false), trail('v', 'violao', true)])
    expect(r.instruments).toEqual(['violao'])
    expect(r.cards).toEqual({ 'v/n1': ['A'] })
  })
})

describe('dayInstruments', () => {
  it('sem registro: nenhum ícone', () => expect(dayInstruments(undefined)).toEqual([]))
  it('legado sem instruments: canto', () => {
    expect(dayInstruments({})).toEqual(['canto'])
    expect(dayInstruments({ instruments: [] })).toEqual(['canto'])
  })
  it('limita a 3 e preserva a ordem', () => {
    expect(dayInstruments({ instruments: ['violao', 'teoria'] })).toEqual(['violao', 'teoria'])
    expect(dayInstruments({ instruments: ['canto', 'violao', 'teoria', 'canto'] })).toHaveLength(3)
  })
})
