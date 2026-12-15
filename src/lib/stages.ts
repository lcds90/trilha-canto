import type { Exercise, RoadmapNode } from '@/types'
import { toCard, type Items } from '@/lib/items'
import { isNodeDone } from '@/lib/nodeMigrations'
import { repertoireStage } from '@/lib/repertoire'

/** Etapa em edição: o que o editor de etapas mostra e devolve. */
export interface StageDraft {
  id: string
  title: string
  time: string
  repertoire: boolean
  /** Itens da biblioteca a vincular ao salvar */
  items: string[]
}

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

export function newDraft(title = ''): StageDraft {
  return { id: uid('etapa'), title, time: '', repertoire: false, items: [] }
}

export function toDrafts(nodes: RoadmapNode[]): StageDraft[] {
  const rep = repertoireStage({ nodes })?.id
  return nodes.map(n => ({ id: n.id, title: n.title, time: n.time, repertoire: n.id === rep, items: [] }))
}

export interface RemovedCard { card: Exercise; stage: string }

/**
 * Aplica a lista editada sobre as etapas: a ordem é a da lista, ids conhecidos mantêm os cards.
 * Devolve também os cards das etapas excluídas, que vão para a biblioteca. Sempre sobra uma etapa.
 */
export function applyDrafts(nodes: RoadmapNode[], drafts: StageDraft[], items: Items): { nodes: RoadmapNode[]; removed: RemovedCard[] } {
  const list = drafts.length ? drafts : [newDraft()]
  const next = list.map((d, i): RoadmapNode => {
    const old = nodes.find(n => n.id === d.id)
    const linked = d.items.flatMap((itemId, k) => {
      const item = items[itemId]
      return item ? [{ ...toCard(item, { id: uid(`${d.id}-${k}`) }), itemId }] : []
    })
    const node: RoadmapNode = {
      id: d.id,
      title: d.title.trim() || `Etapa ${i + 1}`,
      time: d.time.trim(),
      color: old?.color ?? '#ffe500',
      exercises: [...(old?.exercises ?? []), ...linked],
      completed: false,
      repertoire: d.repertoire,
    }
    node.completed = isNodeDone(node)
    return node
  })
  const kept = new Set(list.map(d => d.id))
  const removed = nodes.filter(n => !kept.has(n.id)).flatMap(n => n.exercises.map(card => ({ card, stage: n.title })))
  return { nodes: next, removed }
}
