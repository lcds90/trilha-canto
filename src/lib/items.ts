import type { Exercise, Instrument, LibraryItem, Trail } from '@/types'
import { extractYouTubeId } from '@/lib/media'

/**
 * Itens: o conteúdo de um card vive numa coleção própria e a etapa guarda só a referência.
 * Em memória o card continua completo. Um item sem referência em nenhuma trilha é a biblioteca.
 */
export type Items = Record<string, LibraryItem>

/** O que é da posição na etapa, não do item. */
const PLACEMENT = ['id', 'itemId', 'completed', 'archived'] as const

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Vídeo que identifica o item: só quando o card tem uma única mídia e ela é do YouTube. */
function singleVideo(c: Partial<Exercise>): string | null {
  const urls = c.media?.length ? c.media.map(m => m.url) : [...(c.videos ?? []).map(v => v.url), ...(c.videoUrl ? [c.videoUrl] : [])]
  return urls.length === 1 ? extractYouTubeId(urls[0]) ?? null : null
}

function contentOf(c: Exercise): Omit<LibraryItem, 'itemId' | 'instrument' | 'stage' | 'updatedAt'> {
  const out = clone(c) as unknown as Record<string, unknown>
  for (const k of PLACEMENT) delete out[k]
  return out as unknown as LibraryItem
}

/** Junta dois cards do mesmo vídeo sem perder nada; o primeiro dá o nome. */
function merge(item: LibraryItem, c: Exercise): LibraryItem {
  const extra = contentOf(c)
  const notes = [...new Set([item.notes, extra.notes].map(n => n?.trim()).filter(Boolean))].join('\n')
  const marks = [...(item.timestamps ?? [])]
  for (const m of extra.timestamps ?? []) if (!marks.some(x => x.t === m.t && x.label === m.label)) marks.push(m)
  const events = [...new Set([...(item.events ?? []), ...(extra.events ?? [])])]
  return {
    ...extra, ...item,
    ...(notes ? { notes } : {}),
    ...(marks.length ? { timestamps: marks.sort((a, b) => a.t - b.t) } : {}),
    ...(events.length ? { events } : {}),
  }
}

/** Card pronto para a etapa a partir de um item. Os eventos da posição vencem os lembrados no item. */
export function toCard(item: LibraryItem, ref: { id: string; completed?: boolean; events?: string[] }): Exercise {
  const { instrument: _i, stage: _s, updatedAt: _u, events, ...content } = clone(item)
  const ev = ref.events ?? events
  return { ...content, id: ref.id, completed: !!ref.completed, ...(ev?.length ? { events: ev } : {}) }
}

/**
 * Liga os cards das trilhas aos itens. `source` é a trilha recém-editada: o conteúdo dela
 * vale para o item e é repassado às demais. Sem `source`, é a carga/migração.
 * Cards arquivados (formato antigo) saem da etapa e ficam só como item.
 * Devolve os ids dos itens criados ou alterados.
 */
export function link(trails: Trail[], items: Items, source?: Trail, now = Date.now()): Set<string> {
  const dirty = new Set<string>()
  const byVideo = new Map<string, string>()
  for (const it of Object.values(items)) {
    const v = singleVideo(it)
    if (v) byVideo.set(v, it.itemId)
  }
  const put = (id: string, next: LibraryItem) => {
    const prev = items[id]
    if (prev && JSON.stringify({ ...prev, updatedAt: 0 }) === JSON.stringify({ ...next, updatedAt: 0 })) return
    items[id] = { ...next, itemId: id, updatedAt: now }
    dirty.add(id)
  }
  const meta = (t: Trail, stage: string): { instrument: Instrument; stage: string } => ({ instrument: t.instrument, stage })

  for (const t of source ? [source] : trails) {
    for (const node of t.nodes) {
      for (const c of node.exercises) {
        const video = singleVideo(c)
        const fresh = !c.itemId
        c.itemId ||= (video && byVideo.get(video)) || (video ? `yt-${video}` : `it-${c.id}`)
        const id = c.itemId
        const found = items[id]
        const own = { ...contentOf(c), ...meta(t, node.title), itemId: id, updatedAt: now }
        if (!found) put(id, own)
        // Card novo ou restaurado sem vídeo vale por inteiro; de vídeo já conhecido, soma ao item
        else if (fresh) put(id, source && !video ? own : merge(found, c))
        // O mesmo item pode estar duas vezes: a primeira posição alterada vence
        else if (source && !dirty.has(id)) {
          const { instrument, stage } = found
          put(id, { ...own, instrument, stage, ...(own.events ? {} : found.events ? { events: found.events } : {}) })
        }
        if (video) byVideo.set(video, c.itemId)
      }
    }
  }

  // Repassa o conteúdo atualizado a todas as posições e tira os arquivados
  for (const t of trails) {
    for (const node of t.nodes) {
      node.exercises = node.exercises.flatMap(c => {
        if (c.archived) return []
        const item = c.itemId ? items[c.itemId] : undefined
        if (!item || (t !== source && source && !dirty.has(item.itemId))) return [c]
        const next = toCard(item, c)
        if (!c.events) delete next.events
        if (JSON.stringify(next) === JSON.stringify(c)) return [c]
        // No mesmo objeto (a interface guarda a referência), sem sobras do conteúdo antigo
        for (const k of Object.keys(c)) if (!(k in next) && k !== 'itemId') delete (c as unknown as Record<string, unknown>)[k]
        return [Object.assign(c, next)]
      })
    }
  }
  return dirty
}

/** Forma persistida: a etapa guarda só a referência. */
export function dehydrate(t: Trail): Trail {
  return {
    ...clone(t),
    nodes: clone(t.nodes).map(n => ({
      ...n,
      exercises: n.exercises.map(c => (c.itemId
        ? { id: c.id, itemId: c.itemId, completed: c.completed, ...(c.events ? { events: c.events } : {}) } as Exercise
        : c)),
    })),
  }
}

/** Reconstrói os cards. Aceita também o formato antigo (card completo na etapa). */
export function hydrate(t: Trail, items: Items): Trail {
  for (const n of t.nodes ?? []) {
    n.exercises = (n.exercises ?? []).flatMap(c => {
      // Card completo (antigo ou gravado como reserva) já tem nome
      if (!c.itemId || c.name !== undefined) return [c]
      const item = items[c.itemId]
      if (!item) return []
      const card = toCard(item, c)
      if (!c.events) delete card.events
      return [{ ...card, itemId: c.itemId }]
    })
  }
  return t
}

export function referenced(trails: Trail[]): Set<string> {
  return new Set(trails.flatMap(t => t.nodes.flatMap(n => n.exercises.flatMap(c => (c.itemId ? [c.itemId] : [])))))
}

export function libraryItems(trails: Trail[], items: Items): LibraryItem[] {
  const used = referenced(trails)
  return Object.values(items).filter(i => !used.has(i.itemId)).sort((a, b) => b.updatedAt - a.updatedAt)
}
