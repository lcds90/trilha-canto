import { describe, expect, it } from 'vitest'
import { filterCandidates, mergeLibrary, mergeOnSuggest, norm, type LibraryVideo } from './libraryPure'
import type { CandidateVideo } from './ytPure'

const DAY = 86400000
const v = (p: Partial<LibraryVideo> = {}): LibraryVideo => ({
  videoId: 'a', title: 'T', channel: 'C', duration: 100, stages: [], source: 'curated', status: 'approved',
  timesSuggested: 0, createdAt: 1, updatedAt: 1, searchText: 't c', ...p,
})
const c = (id: string): CandidateVideo => ({ videoId: id, title: id, channel: 'c', channelId: 'x', duration: 100, embeddable: true })

describe('norm', () => {
  it('remove acento, caixa e pontuação', () => {
    expect(norm('  Respiração DIAFRAGMÁTICA!! ')).toBe('respiracao diafragmatica')
    expect(norm('Vibração-labial')).toBe('vibracao labial')
  })
})

describe('mergeLibrary', () => {
  it('maior updatedAt vence, rejected permanece', () => {
    const cache = { a: v({ updatedAt: 1 }), b: v({ videoId: 'b', updatedAt: 5, title: 'novo' }) }
    const out = mergeLibrary(cache, [v({ updatedAt: 2, title: 'x' }), v({ videoId: 'b', updatedAt: 3, title: 'velho' }), v({ videoId: 'r', status: 'rejected' })])
    expect(out.a!.title).toBe('x')
    expect(out.b!.title).toBe('novo')
    expect(out.r!.status).toBe('rejected')
    expect(out).not.toBe(cache)
  })
})

describe('mergeOnSuggest', () => {
  const s = { videoId: 'a', title: 'Respiração', channel: 'Canal', duration: 90 }
  it('cria curated/approved', () => {
    expect(mergeOnSuggest(undefined, s, 'respiracao', 1000)).toMatchObject({
      source: 'curated', status: 'approved', stages: ['respiracao'], timesSuggested: 1,
      lastSuggestedAt: 1000, createdAt: 1000, updatedAt: 1000, searchText: 'respiracao canal',
    })
  })
  it('promove community/pending preservando etapas', () => {
    const r = mergeOnSuggest(v({ source: 'community', status: 'pending', stages: ['aquecimento'], timesSuggested: 2, createdAt: 7 }), s, 'respiracao', 2000)
    expect(r).toMatchObject({ source: 'curated', status: 'approved', stages: ['aquecimento', 'respiracao'], timesSuggested: 3, createdAt: 7 })
  })
  it('não reverte rejected', () => {
    expect(mergeOnSuggest(v({ status: 'rejected' }), s, 'x', 3).status).toBe('rejected')
  })
})

describe('filterCandidates', () => {
  const now = 100 * DAY
  it('exclui recentes (<30d), rotina e rejeitados', () => {
    const lib = { r10: v({ videoId: 'r10', timesSuggested: 1, lastSuggestedAt: now - 10 * DAY }), r31: v({ videoId: 'r31', timesSuggested: 1, lastSuggestedAt: now - 31 * DAY }), rej: v({ videoId: 'rej', status: 'rejected' }) }
    const out = filterCandidates([c('r10'), c('r31'), c('rej'), c('rot'), c('n')], lib, new Set(['rot']), now).map(x => x.videoId)
    expect(out).toEqual(['n', 'r31'])
  })
  it('prioriza nunca sugeridos e menos sugeridos', () => {
    const lib = { velho: v({ videoId: 'velho', timesSuggested: 3 }), meio: v({ videoId: 'meio', timesSuggested: 1 }) }
    expect(filterCandidates([c('velho'), c('meio'), c('novo')], lib, new Set(), now).map(x => x.videoId)).toEqual(['novo', 'meio', 'velho'])
  })
  it('lib vazia devolve na mesma ordem', () => {
    expect(filterCandidates([c('a'), c('b')], {}, new Set(), now).map(x => x.videoId)).toEqual(['a', 'b'])
  })
})
