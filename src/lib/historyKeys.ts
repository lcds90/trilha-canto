import type { DayCards, Instrument, Trail } from '@/types'

const LEGACY_TRAIL_ID = 'canto-essencial'

/** Chave de card/etapa no histórico: `trilha/etapa`. */
export function cardKey(trailId: string, nodeId: string): string {
  return `${trailId}/${nodeId}`
}

/** Chave sem `/` é de histórico legado (anterior à v3): pertence à trilha de canto. */
export function parseCardKey(key: string): { trailId: string; nodeId: string } {
  const i = key.indexOf('/')
  if (i < 0) return { trailId: LEGACY_TRAIL_ID, nodeId: key }
  return { trailId: key.slice(0, i), nodeId: key.slice(i + 1) }
}

export function groupCardsByTrail(cards: DayCards): Record<string, Record<string, string[]>> {
  const out: Record<string, Record<string, string[]>> = {}
  for (const [key, names] of Object.entries(cards)) {
    const { trailId, nodeId } = parseCardKey(key)
    ;(out[trailId] ??= {})[nodeId] = names
  }
  return out
}

/** Cards e etapas concluídos hoje em todas as trilhas, com os instrumentos praticados. */
export function buildTodayCards(trails: Trail[]): { cards: DayCards; instruments: Instrument[]; completedNodes: string[] } {
  const cards: DayCards = {}
  const completedNodes: string[] = []
  const instruments: Instrument[] = []
  for (const t of trails) {
    let any = false
    for (const n of t.nodes) {
      const names = n.exercises.filter(e => e.completed && !e.archived).map(e => e.name)
      if (names.length) { cards[cardKey(t.id, n.id)] = names; any = true }
      if (n.completed) { completedNodes.push(cardKey(t.id, n.id)); any = true }
    }
    if (any && !instruments.includes(t.instrument)) instruments.push(t.instrument)
  }
  return { cards, instruments, completedNodes }
}

/** Até 3 instrumentos do dia para o calendário; registro legado sem `instruments` conta como canto. */
export function dayInstruments(rec: { instruments?: Instrument[] } | undefined): Instrument[] {
  if (!rec) return []
  return rec.instruments?.length ? rec.instruments.slice(0, 3) : ['canto']
}
