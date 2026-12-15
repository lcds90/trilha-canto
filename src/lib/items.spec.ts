import { describe, expect, it } from 'vitest'
import type { Exercise, Trail } from '@/types'
import { dehydrate, hydrate, libraryItems, link, type Items } from './items'

const video = (id: string, url: string, extra: Partial<Exercise> = {}): Exercise => ({
  id, name: id, completed: false, media: [{ id: `${id}-v`, type: 'video', url }], ...extra,
})
const trail = (id: string, exercises: Exercise[]): Trail => ({
  id, name: id, instrument: 'canto', origin: 'manual', hidden: false, createdAt: 1, updatedAt: 1,
  nodes: [{ id: 'n', title: 'Aquecimento', time: '', color: '#ffe500', completed: false, exercises }],
})
const cards = (t: Trail) => t.nodes[0]!.exercises

describe('items', () => {
  it('o mesmo vídeo em duas trilhas vira um item, sem perder anotações', () => {
    const a = trail('a', [video('1', 'https://youtu.be/abcdefghijk', { notes: 'um' })])
    const b = trail('b', [video('2', 'https://www.youtube.com/watch?v=abcdefghijk&t=30', { notes: 'dois' })])
    const items: Items = {}
    link([a, b], items)
    expect(Object.keys(items)).toEqual(['yt-abcdefghijk'])
    expect(cards(a)[0]!.notes).toBe('um\ndois')
    expect(cards(b)[0]!.notes).toBe('um\ndois')
    expect(cards(b)[0]!.name).toBe('1')
  })

  it('arquivado sai da etapa e vai para a biblioteca', () => {
    const a = trail('a', [{ id: 'x', name: 'x', completed: false, archived: true } as Exercise])
    const items: Items = {}
    link([a], items)
    expect(cards(a)).toEqual([])
    expect(libraryItems([a], items).map(i => i.name)).toEqual(['x'])
  })

  it('a edição de uma trilha vale para as outras', () => {
    const a = trail('a', [video('1', 'https://youtu.be/abcdefghijk')])
    const b = trail('b', [video('2', 'https://youtu.be/abcdefghijk')])
    const items: Items = {}
    link([a, b], items)
    cards(b)[0]!.name = 'novo'
    link([a, b], items, b)
    expect(cards(a)[0]!.name).toBe('novo')
  })

  it('item repetido na mesma trilha: a posição editada vence, e o campo removido some', () => {
    const a = trail('a', [video('1', 'https://youtu.be/abcdefghijk'), video('2', 'https://youtu.be/abcdefghijk', { tip: 'dica' })])
    const items: Items = {}
    link([a], items)
    delete cards(a)[1]!.tip
    link([a], items, a)
    expect(cards(a)[0]!.tip).toBeUndefined()
    expect(items['yt-abcdefghijk']!.tip).toBeUndefined()
  })

  it('persiste só a referência e reidrata igual', () => {
    const a = trail('a', [video('1', 'https://youtu.be/abcdefghijk', { completed: true, events: ['ev'] })])
    const items: Items = {}
    link([a], items)
    const stored = dehydrate(a)
    expect(cards(stored)[0]).toEqual({ id: '1', itemId: 'yt-abcdefghijk', completed: true, events: ['ev'] })
    expect(cards(hydrate(stored, items))[0]).toEqual(cards(a)[0])
  })

  it('referência sem item não derruba a trilha', () => {
    const a = trail('a', [{ id: '1', itemId: 'sumiu', completed: false } as Exercise])
    expect(cards(hydrate(a, {}))).toEqual([])
  })
})
