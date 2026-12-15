import type { AgendaEvent, Exercise, Instrument, RoadmapNode, Trail } from '@/types'

/**
 * Repertório: as músicas são os cards da etapa "Repertório" das trilhas, e o vínculo com a
 * agenda fica no próprio card (`events`), sem coleção à parte. Música guardada na biblioteca leva os eventos no item.
 */
type Ev = Pick<AgendaEvent, 'id' | 'recurringEventId'>

export function repertoireStage(trail: Pick<Trail, 'nodes'>): RoadmapNode | null {
  return trail.nodes.find((n) => n.repertoire)
    // Trilhas sem o marcador: pelo id das padrão ou pelo nome
    ?? trail.nodes.find((n) => n.repertoire === undefined && (n.id === 'pratica' || n.id === 'vio-repertorio' || /repert[óo]rio/i.test(n.title)))
    ?? null
}

/** Série recorrente compartilha as músicas; evento avulso usa o próprio id. */
const eventKey = (ev: Ev) => ev.recurringEventId ?? ev.id

export const isLinked = (card: Exercise, ev: Ev): boolean => !!card.events?.includes(eventKey(ev))

export const songsFor = (stage: RoadmapNode): Exercise[] =>
  stage.exercises

function mapStage(nodes: RoadmapNode[], stageId: string, fn: (cards: Exercise[]) => Exercise[]): RoadmapNode[] {
  return nodes.map((n) => (n.id === stageId ? { ...n, exercises: fn(n.exercises) } : n))
}

export function toggleSong(nodes: RoadmapNode[], stageId: string, cardId: string, ev: Ev): RoadmapNode[] {
  const key = eventKey(ev)
  return mapStage(nodes, stageId, (cards) => cards.map((c) => {
    if (c.id !== cardId) return c
    return { ...c, events: isLinked(c, ev) ? c.events!.filter((k) => k !== key) : [...(c.events ?? []), key] }
  }))
}

export function addSong(nodes: RoadmapNode[], stageId: string, song: { name: string; link?: string }, ev: Ev): RoadmapNode[] {
  const id = `${stageId}-${crypto.randomUUID()}`
  const url = song.link?.trim()
  const card: Exercise = {
    id, name: song.name.trim(), kind: 'video', timestamps: [], completed: false, events: [eventKey(ev)],
    media: url ? [{ id: `${id}-v`, type: /youtu\.?be/i.test(url) ? 'video' : 'reference', url }] : [],
  }
  return mapStage(nodes, stageId, (cards) => [...cards, card])
}

export function guessInstrument(raw: string): Instrument | null {
  const title = raw.normalize('NFC') // o Google pode mandar o "ã" decomposto
  if (/viol[ãa]o/i.test(title)) return 'violao'
  if (/canto|vocal|\bvoz\b/i.test(title)) return 'canto'
  return null
}
