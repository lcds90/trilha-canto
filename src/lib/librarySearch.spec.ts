import { describe, expect, it } from 'vitest'
import { searchLibrary, routineCards, toHistory, withRoutine, withToday, type SearchOpts } from './librarySearch'
import type { RoadmapNode } from '@/types'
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

const today = [{ videoId: 'x', title: 'Novo de hoje', channel: 'C', duration: 30, reason: 'porque sim' }]
const node = (videoId: string, archived = false) =>
  [{ id: 'aquecimento', title: 'Aquecimento', exercises: [{ id: 'e', name: 'Meu card', completed: false, archived, media: [{ id: 'm', type: 'video', url: `https://youtu.be/${videoId}` }] }] }] as unknown as RoadmapNode[]

describe('toHistory', () => {
  it('tira os de hoje', () => {
    expect(toHistory([lib.a, lib.b, lib.c], new Set(['b'])).map(v => v.videoId)).toEqual(['a', 'c'])
  })
  it('ordena pela última sugestão, ou pela atualização', () => {
    const list = [mk('a', 't', 'c', [], { lastSuggestedAt: 10, updatedAt: 99 }), mk('b', 't', 'c', [], { updatedAt: 50 })]
    expect(toHistory(list, new Set()).map(v => v.videoId)).toEqual(['b', 'a'])
  })
})

describe('withToday', () => {
  it('inclui o que falta e permite salvar', () => {
    const pool = withToday({}, today, 'respiracao')
    expect(searchLibrary(pool, o({ favoritesOnly: true, favorites: new Set(['x']) })).map(v => v.videoId)).toEqual(['x'])
  })
  it('leva o já conhecido para a etapa de hoje', () => {
    expect(withToday({ x: mk('x', 't', 'c', ['outra']) }, today, 'respiracao').x!.stages).toEqual(['outra', 'respiracao'])
  })
  it('não ressuscita rejeitado', () => {
    expect(withToday({ x: mk('x', 't', 'c', [], { status: 'rejected' }) }, today, 'respiracao').x!.status).toBe('rejected')
  })
})

describe('withRoutine', () => {
  const saved = (pool: Record<string, LibraryVideo>, id: string, stage?: string) =>
    searchLibrary(pool, o({ favoritesOnly: true, favorites: new Set([id]), stage })).map(v => v.videoId)
  it('pendente da rotina aparece para não admin', () => {
    expect(saved(withRoutine(lib, node('pendente01')), 'pendente01')).toEqual(['pendente01'])
    expect(saved(withRoutine({ pendente01: mk('pendente01', 't', 'c', [], { status: 'pending' }) }, node('pendente01')), 'pendente01', 'aquecimento')).toEqual(['pendente01'])
  })
  it('ausente entra na etapa do card com o nome dele', () => {
    const v = withRoutine({}, node('ausente001')).ausente001!
    expect([v.title, v.stages]).toEqual(['Meu card', ['aquecimento']])
  })
  it('rejeitado não volta; card arquivado conta', () => {
    expect(withRoutine({ rejeitado1: mk('rejeitado1', 't', 'c', [], { status: 'rejected' }) }, node('rejeitado1')).rejeitado1!.status).toBe('rejected')
    expect(Object.keys(withRoutine({}, node('arquivado1', true)))).toEqual(['arquivado1'])
  })
  it('routineCards: etapa do card, e o ativo vence o arquivado', () => {
    expect(routineCards(node('arquivado1', true)).get('arquivado1')).toEqual({ nodeId: 'aquecimento', exerciseId: 'e', stage: 'Aquecimento', archived: true })
    expect(routineCards([...node('video00001', true), ...node('video00001')]).get('video00001')!.archived).toBe(false)
  })
})
