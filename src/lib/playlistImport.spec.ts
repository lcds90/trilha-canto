import { describe, expect, it } from 'vitest'
import {
  buildExercises,
  existingVideoIds,
  fallbackGroups,
  normalizeGroups,
  parseIsoDuration,
  parsePlaylistId,
  rememberPlaylist,
  type PlaylistVideo,
} from './playlistImport'
import type { RoadmapNode } from '@/types'

const v = (videoId: string, title = `T ${videoId}`): PlaylistVideo => ({ videoId, title, channel: 'C', duration: 60 })

describe('parsePlaylistId', () => {
  it('lê o list= de links de playlist e de vídeo', () => {
    expect(parsePlaylistId('https://www.youtube.com/playlist?list=PLabc_-1')).toBe('PLabc_-1')
    expect(parsePlaylistId('https://youtube.com/watch?v=xyz&list=PLq9&index=3')).toBe('PLq9')
    expect(parsePlaylistId('  https://music.youtube.com/playlist?list=OLAK5 ')).toBe('OLAK5')
  })
  it('recusa links sem playlist', () => {
    expect(parsePlaylistId('https://youtu.be/xyz')).toBeNull()
    expect(parsePlaylistId('lixo')).toBeNull()
  })
})

describe('parseIsoDuration', () => {
  it('converte durações ISO 8601 em segundos', () => {
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723)
    expect(parseIsoDuration('PT45S')).toBe(45)
    expect(parseIsoDuration('P1DT2H')).toBe(93600)
    expect(parseIsoDuration('P0D')).toBe(0)
    expect(parseIsoDuration('')).toBe(0)
  })
})

describe('existingVideoIds', () => {
  it('coleta IDs de media e de videos legados', () => {
    const nodes = [
      { id: 'a', exercises: [
        { id: 'e1', name: 'x', completed: false, media: [{ id: 'm', type: 'video', url: 'https://www.youtube.com/watch?v=AAA111&list=PL' }] },
        { id: 'e2', name: 'y', completed: false, videos: [{ url: 'https://youtu.be/BBB222' }] },
      ] },
    ] as unknown as RoadmapNode[]
    expect([...existingVideoIds(nodes)].sort()).toEqual(['AAA111', 'BBB222'])
  })
})

describe('normalizeGroups', () => {
  const videos = [v('a1'), v('b2'), v('c3'), v('d4')]
  it('valida etapas, descarta desconhecidos e repetidos e completa os ausentes', () => {
    const groups = normalizeGroups(
      [
        { stageId: 'vocalizes', name: 'Nome IA', items: [{ videoId: 'a1', role: 'video' }, { videoId: 'zz', role: 'video' }] },
        { stageId: 'inexistente', name: 'Outro', items: [{ videoId: 'b2', role: 'reference' }, { videoId: 'a1', role: 'video' }] },
        { stageId: 'respiracao', items: [] },
      ],
      videos,
      new Set(['b2']),
      { rename: true },
    )
    expect(groups.map(g => g.stageId)).toEqual(['vocalizes', 'pratica', 'pratica', 'pratica'])
    expect(groups[0]!.name).toBe('Nome IA')
    expect(groups[0]!.items.map(i => i.videoId)).toEqual(['a1'])
    expect(groups[1]!.items).toEqual([{ videoId: 'b2', role: 'reference', selected: false, existing: true }])
    expect(groups.slice(2).map(g => g.items[0]!.videoId)).toEqual(['c3', 'd4'])
    expect(groups[2]!.name).toBe('T c3')
  })
  it('sem renomear usa o título do primeiro vídeo', () => {
    const [g] = normalizeGroups([{ stageId: 'vocalizes', name: 'IA', items: [{ videoId: 'a1', role: 'video' }] }], [v('a1')], new Set(), { rename: false })
    expect(g!.name).toBe('T a1')
  })
})

describe('fallbackGroups', () => {
  it('coloca cada vídeo em pratica', () => {
    const gs = fallbackGroups([v('a1'), v('b2')], new Set(['a1']))
    expect(gs.map(g => [g.stageId, g.name, g.items[0]!.selected])).toEqual([['pratica', 'T a1', false], ['pratica', 'T b2', true]])
  })
})

describe('buildExercises', () => {
  it('pula grupos vazios e promove a primeira referência', () => {
    const out = buildExercises(
      [
        { stageId: 'pratica', name: 'Música', items: [
          { videoId: 'a1', role: 'video', selected: false, existing: true },
          { videoId: 'b2', role: 'reference', selected: true, existing: false },
          { videoId: 'c3', role: 'reference', selected: true, existing: false },
        ] },
        { stageId: 'vocalizes', name: 'Nada', items: [{ videoId: 'd4', role: 'video', selected: false, existing: false }] },
      ],
      [v('a1'), v('b2'), v('c3'), v('d4')],
    )
    expect(out).toHaveLength(1)
    expect(out[0]!.stageId).toBe('pratica')
    expect(out[0]!.media.map(m => [m.type, m.url, m.title, m.duration])).toEqual([
      ['video', 'https://www.youtube.com/watch?v=b2', 'T b2', 60],
      ['reference', 'https://www.youtube.com/watch?v=c3', 'T c3', 60],
    ])
    expect(new Set(out[0]!.media.map(m => m.id)).size).toBe(2)
  })
})

describe('rememberPlaylist', () => {
  it('põe a mais recente primeiro, sem duplicar, máx. 10', () => {
    const base = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, title: '', importedAt: i }))
    const out = rememberPlaylist(base, { id: 'p5', title: 'nova', importedAt: 99 })
    expect(out[0]).toEqual({ id: 'p5', title: 'nova', importedAt: 99 })
    expect(out.filter(p => p.id === 'p5')).toHaveLength(1)
    expect(rememberPlaylist(base, { id: 'x', title: '', importedAt: 1 })).toHaveLength(10)
  })
})
