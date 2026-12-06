import { norm, type LibraryVideo } from '@/lib/libraryPure'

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
