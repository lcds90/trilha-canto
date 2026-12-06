import { describe, expect, it } from 'vitest'
import { searchLibrary, type SearchOpts } from './librarySearch'
import { buildSearchText, type LibraryVideo } from './libraryPure'

const mk = (videoId: string, title: string, channel: string, stages: string[], p: Partial<LibraryVideo> = {}): LibraryVideo => ({
  videoId, title, channel, duration: 60, stages, source: 'curated', status: 'approved', timesSuggested: 0,
  createdAt: 1, updatedAt: 1, searchText: buildSearchText({ title, channel }), ...p,
})
const lib = {
  a: mk('a', 'Respiração diafragmática', 'Canal Voz', ['respiracao']),
  b: mk('b', 'Vibração labial — aquecimento', 'Coach', ['aquecimento']),
  c: mk('c', 'Situação de palco', 'Outro', ['repertorio']),
  d: mk('d', 'Escalas', 'Respiração Studio', ['respiracao']),
  p: mk('p', 'Respiração pendente', 'X', ['respiracao'], { status: 'pending' }),
  r: mk('r', 'Respiração rejeitada', 'X', ['respiracao'], { status: 'rejected' }),
}
const o = (p: Partial<SearchOpts>): SearchOpts => ({ query: '', favorites: new Set(), stageTitles: { respiracao: 'Respiração', aquecimento: 'Aquecimento', repertorio: 'Repertório' }, ...p })
const ids = (p: Partial<SearchOpts>) => searchLibrary(lib, o(p)).map(v => v.videoId)

describe('searchLibrary', () => {
  it('ignora acento e caixa, aceita prefixo', () => {
    for (const q of ['respiracao', 'RESPIRAÇÃO', 'resp']) expect(ids({ query: q })).toEqual(['a', 'd'])
  })
  it('termos em qualquer ordem', () => {
    expect(ids({ query: 'labial vibração' })).toEqual(['b'])
  })
  it('prefixo de palavra, não substring', () => {
    expect(ids({ query: 'ação' })).toEqual([])
  })
  it('casa pelo nome da etapa', () => {
    expect(ids({ query: 'repertorio' })).toEqual(['c'])
  })
  it('filtra etapa e favoritos', () => {
    expect(ids({ stage: 'aquecimento' })).toEqual(['b'])
    expect(ids({ favoritesOnly: true, favorites: new Set(['c']) })).toEqual(['c'])
  })
  it('pending só com includePending; rejected nunca', () => {
    expect(ids({ query: 'pendente' })).toEqual([])
    expect(ids({ query: 'pendente', includePending: true })).toEqual(['p'])
    expect(ids({ query: 'rejeitada', includePending: true })).toEqual([])
  })
  it('título ranqueia acima do canal', () => {
    expect(ids({ query: 'respiracao' })[0]).toBe('a')
  })
})
