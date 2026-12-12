import { buildSearchText, norm, type LibraryVideo } from '@/lib/libraryPure'
import { existingVideoIds } from '@/lib/playlistImport'
import type { SuggestedVideo } from '@/lib/ytPure'
import type { RoadmapNode } from '@/types'

/**
 * Busca da biblioteca, insensível a acento e caixa: todos os termos precisam casar
 * (em qualquer ordem) como prefixo de alguma palavra do título, do canal ou da etapa.
 */

export interface SearchOpts {
  query: string
  stage?: string | null
  favoritesOnly?: boolean
  favorites: Set<string>
  includePending?: boolean
  /** id da etapa → título exibido */
  stageTitles: Record<string, string>
}

const words = (s: string) => norm(s).split(' ').filter(Boolean)
const hit = (ws: string[], t: string) => ws.some(w => w.startsWith(t))

export function searchLibrary(lib: Record<string, LibraryVideo>, o: SearchOpts): LibraryVideo[] {
  const terms = words(o.query)
  const scored: { v: LibraryVideo; score: number }[] = []
  for (const v of Object.values(lib)) {
    if (v.status === 'rejected' || (v.status === 'pending' && !o.includePending)) continue
    if (o.stage && !v.stages.includes(o.stage)) continue
    if (o.favoritesOnly && !o.favorites.has(v.videoId)) continue
    const title = words(v.title)
    const channel = words(v.channel)
    const stage = v.stages.flatMap(s => words(o.stageTitles[s] ?? s))
    let score = 0
    let ok = true
    for (const t of terms) {
      const s = hit(title, t) ? 3 : hit(channel, t) ? 2 : hit(stage, t) ? 1 : 0
      if (!s) { ok = false; break }
      score += s
    }
    if (ok) scored.push({ v, score })
  }
  const fav = (v: LibraryVideo) => (o.favorites.has(v.videoId) ? 1 : 0)
  return scored
    .sort((a, b) => terms.length
      ? b.score - a.score || fav(b.v) - fav(a.v) || b.v.timesSuggested - a.v.timesSuggested
      : b.v.updatedAt - a.v.updatedAt)
    .map(x => x.v)
}

/** Entrada só em memória para um vídeo que ainda não está no cache da biblioteca. */
function local(videoId: string, title: string, channel: string, duration: number, stage: string): LibraryVideo {
  return {
    videoId, title, channel, duration, stages: [stage], source: 'curated', status: 'approved',
    timesSuggested: 0, createdAt: 0, updatedAt: 0, searchText: buildSearchText({ title, channel }),
  }
}

/** Acrescenta os de hoje que o cache ainda não tem, para busca e Salvos os acharem. */
export function withToday(lib: Record<string, LibraryVideo>, today: SuggestedVideo[], stage: string): Record<string, LibraryVideo> {
  const out = { ...lib }
  for (const t of today) {
    const v = out[t.videoId]
    if (!v) out[t.videoId] = local(t.videoId, t.title, t.channel, t.duration, stage)
    else if (!v.stages.includes(stage)) out[t.videoId] = { ...v, stages: [...v.stages, stage] }
  }
  return out
}

export interface RoutineCard { nodeId: string; exerciseId: string; stage: string; archived: boolean }

/** Contexto de cada vídeo que está num card (arquivado também conta; um card ativo vence). */
export function routineCards(nodes: RoadmapNode[]): Map<string, RoutineCard> {
  const out = new Map<string, RoutineCard>()
  for (const n of nodes)
    for (const e of n.exercises)
      for (const id of existingVideoIds([{ ...n, exercises: [e] }])) {
        const cur = out.get(id)
        if (!cur || (cur.archived && !e.archived)) out.set(id, { nodeId: n.id, exerciseId: e.id, stage: n.title, archived: !!e.archived })
      }
  return out
}

/** Vídeos dos cards: visíveis na etapa do card mesmo pendentes ou fora do cache (cópia, nada é gravado). */
export function withRoutine(lib: Record<string, LibraryVideo>, nodes: RoadmapNode[]): Record<string, LibraryVideo> {
  const out = { ...lib }
  for (const n of nodes)
    for (const e of n.exercises) {
      for (const id of existingVideoIds([{ ...n, exercises: [e] }])) {
        const v = out[id]
        if (!v) out[id] = local(id, e.name, '', 0, n.id)
        else if (v.status !== 'rejected')
          out[id] = { ...v, status: 'approved', stages: v.stages.includes(n.id) ? v.stages : [...v.stages, n.id] }
      }
    }
  return out
}

/** Histórico: sem os de hoje, do sugerido mais recentemente para o mais antigo. */
export function toHistory(videos: LibraryVideo[], todayIds: Set<string>): LibraryVideo[] {
  const at = (v: LibraryVideo) => v.lastSuggestedAt ?? v.updatedAt
  return videos.filter(v => !todayIds.has(v.videoId)).sort((a, b) => at(b) - at(a))
}
