import { describe, expect, it } from 'vitest'
import { clampPerStage, fallbackDaily, isFresh, parseChapters, pickCandidates, quotaDay, sanitizeDaily, type CandidateVideo } from '@/lib/ytPure'

const cand = (videoId: string, o: Partial<CandidateVideo> = {}): CandidateVideo => ({
  videoId, title: videoId, channel: 'c', channelId: 'UC1', duration: 300, embeddable: true, ...o,
})

describe('parseChapters', () => {
  it('lê capítulos válidos', () => {
    const ch = parseChapters('Bem-vindo!\n0:00 Intro\n1:05 Sirene\n12:30 - Final')
    expect(ch.map(c => c.t)).toEqual([0, 65, 750])
    expect(ch[1]!.label).toBe('Sirene')
    expect(ch[2]!.label).toBe('Final')
  })
  it('aceita h:mm:ss', () => {
    expect(parseChapters('00:00 a\n1:02:03 b').map(c => c.t)).toEqual([0, 3723])
  })
  it('exige começar em 0:00', () => {
    expect(parseChapters('0:10 a\n1:00 b')).toEqual([])
  })
  it('exige ao menos dois tempos', () => {
    expect(parseChapters('0:00 só um')).toEqual([])
  })
  it('exige ordem crescente', () => {
    expect(parseChapters('0:00 a\n2:00 b\n1:00 c')).toEqual([])
  })
})

describe('quotaDay', () => {
  it('usa o fuso do Pacífico', () => {
    expect(quotaDay(new Date('2026-12-05T05:00:00Z'))).toBe('2026-12-04')
    expect(quotaDay(new Date('2026-12-05T12:00:00Z'))).toBe('2026-12-05')
  })
})

describe('isFresh', () => {
  it('compara com o TTL em dias', () => {
    const now = 10 * 86400000
    expect(isFresh(now - 6 * 86400000, 7, now)).toBe(true)
    expect(isFresh(now - 8 * 86400000, 7, now)).toBe(false)
  })
})

describe('pickCandidates', () => {
  it('filtra curtos, longos, não incorporáveis e recentes', () => {
    const out = pickCandidates(
      [cand('ok'), cand('short', { duration: 30 }), cand('long', { duration: 3600 }), cand('noembed', { embeddable: false }), cand('recent')],
      new Set(['recent']),
    )
    expect(out.map(v => v.videoId)).toEqual(['ok'])
  })
})

describe('sanitizeDaily', () => {
  it('descarta ids inventados, etapas inválidas, duplicados e corta em 3', () => {
    const cands = ['a', 'b', 'c', 'd', 'e'].map(id => cand(id))
    const raw = {
      sections: [
        { stageId: 'vocalizes', videos: [{ videoId: 'a', reason: 'r' }, { videoId: 'inventado' }, { videoId: 'b' }, { videoId: 'c' }, { videoId: 'd' }] },
        { stageId: 'nao-existe', videos: [{ videoId: 'e' }] },
        { stageId: 'respiracao', videos: [{ videoId: 'a' }, { videoId: 'e', reason: 'x' }] },
      ],
    }
    const out = sanitizeDaily(raw, cands)
    expect(out.vocalizes!.map(v => v.videoId)).toEqual(['a', 'b', 'c'])
    expect(out.respiracao!.map(v => v.videoId)).toEqual(['e'])
    expect(out['nao-existe']).toBeUndefined()
    expect(out.vocalizes![0]!.reason).toBe('r')
  })
  it('lixo vira objeto vazio', () => {
    expect(sanitizeDaily(null, [])).toEqual({})
  })
})

describe('fallbackDaily', () => {
  it('alterna canais, máx. 3 por etapa, sem repetir entre etapas', () => {
    const cands = [cand('a1', { channelId: 'A' }), cand('a2', { channelId: 'A' }), cand('a3', { channelId: 'A' }), cand('b1', { channelId: 'B' })]
    const out = fallbackDaily(cands, [{ id: 'vocalizes', channelIds: ['A', 'B'] }, { id: 'respiracao', channelIds: ['A'] }])
    expect(out.vocalizes!.map(v => v.videoId)).toEqual(['a1', 'b1', 'a2'])
    expect(out.respiracao!.map(v => v.videoId)).toEqual(['a3'])
  })
})

describe('sugestões por etapa configuráveis', () => {
  it('clampPerStage limita a 1..10 e usa 3 como padrão', () => {
    expect(clampPerStage(0)).toBe(1)
    expect(clampPerStage(25)).toBe(10)
    expect(clampPerStage('5')).toBe(5)
    expect(clampPerStage(undefined)).toBe(3)
  })
  it('sanitizeDaily e fallbackDaily respeitam perStage', () => {
    const cands = ['a', 'b', 'c', 'd', 'e'].map(id => cand(id))
    const raw = { sections: [{ stageId: 'vocalizes', videos: cands.map(c => ({ videoId: c.videoId })) }] }
    expect(sanitizeDaily(raw, cands, 5).vocalizes).toHaveLength(5)
    expect(sanitizeDaily(raw, cands, 1).vocalizes).toHaveLength(1)
    expect(fallbackDaily(cands, [{ id: 'vocalizes', channelIds: ['UC1'] }], 4).vocalizes).toHaveLength(4)
  })
})
