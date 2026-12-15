import { describe, expect, it } from 'vitest'
import type { Exercise, LibraryItem, RoadmapNode } from '@/types'
import { applyDrafts, toDrafts } from './stages'
import { repertoireStage } from './repertoire'

const card = (id: string): Exercise => ({ id, name: id, completed: false, itemId: `it-${id}` })
const node = (id: string, title: string, exercises: Exercise[] = []): RoadmapNode => ({ id, title, time: '', color: '#ffe500', exercises, completed: false })

describe('stages', () => {
  it('renomeia, reordena, cria e devolve os cards das etapas excluídas', () => {
    const nodes = [node('a', 'A', [card('1')]), node('b', 'B', [card('2')])]
    const [, b] = toDrafts(nodes)
    const out = applyDrafts(nodes, [{ ...b!, title: 'Novo nome' }, { id: 'c', title: ' ', time: '5 min', repertoire: false, items: [] }], {})
    expect(out.nodes.map(n => [n.id, n.title])).toEqual([['b', 'Novo nome'], ['c', 'Etapa 2']])
    expect(out.removed.map(r => [r.card.id, r.stage])).toEqual([['1', 'A']])
  })

  it('vincula item da biblioteca na etapa', () => {
    const item = { itemId: 'it-x', name: 'X', instrument: 'canto', stage: 'A', updatedAt: 1 } as LibraryItem
    const out = applyDrafts([], [{ id: 'a', title: 'A', time: '', repertoire: false, items: ['it-x', 'sumiu'] }], { 'it-x': item })
    expect(out.nodes[0]!.exercises.map(e => [e.name, e.itemId])).toEqual([['X', 'it-x']])
  })

  it('marcador de repertório: vale o marcado; desmarcado não volta pelo nome', () => {
    const nodes = [node('pratica', 'Repertório'), node('b', 'Músicas')]
    expect(toDrafts(nodes).map(d => d.repertoire)).toEqual([true, false])
    const drafts = toDrafts(nodes).map(d => ({ ...d, repertoire: d.id === 'b' }))
    expect(repertoireStage({ nodes: applyDrafts(nodes, drafts, {}).nodes })!.id).toBe('b')
    const none = applyDrafts(nodes, toDrafts(nodes).map(d => ({ ...d, repertoire: false })), {}).nodes
    expect(repertoireStage({ nodes: none })).toBeNull()
  })

  it('lista vazia mantém uma etapa', () => {
    expect(applyDrafts([], [], {}).nodes).toHaveLength(1)
  })
})
