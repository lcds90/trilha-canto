import type { Instrument, JournalEntry, SessionRecord } from '@/types'
import { norm } from '@/lib/libraryPure'

export interface JournalItem {
  entry: JournalEntry | null
  session: SessionRecord | null
}

export interface JournalFilter {
  instrument: Instrument | 'all'
  trailId: string | 'all'
  query: string
}

const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Filtra o diário: instrumento, trilha e busca sem acento por prefixo de palavra do texto. */
export function filterJournal<T extends JournalItem>(items: T[], f: JournalFilter): T[] {
  const terms = words(f.query)
  return items.filter(({ entry, session }) => {
    const instrument = entry?.instrument ?? session?.instrument ?? null
    const trailId = entry?.trailId ?? session?.trailId ?? null
    if (f.instrument !== 'all' && instrument !== f.instrument) return false
    if (f.trailId !== 'all' && trailId !== f.trailId) return false
    if (!terms.length) return true
    if (!entry) return false
    const ws = words(entry.text)
    return terms.every((t) => ws.some((w) => w.startsWith(t)))
  })
}
