import { describe, expect, it, vi } from 'vitest'

const generateContent = vi.fn()
vi.mock('@/lib/ai', () => ({ ai: {}, GEMINI_MODEL: 'test-model' }))
vi.mock('firebase/ai', async (orig) => ({
  ...(await orig<typeof import('firebase/ai')>()),
  getGenerativeModel: vi.fn(() => ({ generateContent })),
}))

import { buildTrailPrompt, fillVideos, generateTrail, normalizeGeneratedTrail, MAX_CARDS, MAX_NEED_CHARS, MAX_STAGES } from '@/lib/trailAi'

const card = (i: number) => ({ name: `Card ${i}`, instruction: 'faça', kind: 'video', videoQuery: 'escala maior' })
const stage = (i: number, n: number) => ({ title: `Etapa ${i}`, minutes: 5, cards: Array.from({ length: n }, (_, j) => card(j)) })

describe('normalizeGeneratedTrail', () => {
  it('inválido ou vazio → null', () => {
    expect(normalizeGeneratedTrail('lixo')).toBeNull()
    expect(normalizeGeneratedTrail({})).toBeNull()
    expect(normalizeGeneratedTrail({ stages: [] })).toBeNull()
    expect(normalizeGeneratedTrail(null)).toBeNull()
    expect(normalizeGeneratedTrail({ name: 'x', stages: [{ title: 'a', cards: [] }] })).toBeNull()
  })

  it('corta 20×15 para 12×8 com ids únicos e sem cadência', () => {
    const r = normalizeGeneratedTrail({ name: 'T', stages: Array.from({ length: 20 }, (_, i) => stage(i, 15)) })!
    expect(r.nodes).toHaveLength(MAX_STAGES)
    expect(r.nodes.every(n => n.exercises.length === MAX_CARDS)).toBe(true)
    const ids = [...r.nodes.map(n => n.id), ...r.nodes.flatMap(n => n.exercises.map(e => e.id))]
    expect(new Set(ids).size).toBe(ids.length)
    expect(r.nodes[0]!.exercises[0]!.cadence).toBeUndefined()
    expect(r.nodes[0]!.exercises[0]!.instruction).toBe('faça')
    expect(r.nodes[0]!.time).toBe('+/- 5 min')
  })

  it('nome ausente vira padrão', () => {
    expect(normalizeGeneratedTrail({ stages: [stage(0, 1)] })!.name).toBe('Trilha com IA')
  })
})

describe('buildTrailPrompt', () => {
  it('usa só os primeiros 500 chars da necessidade', () => {
    const need = 'a'.repeat(MAX_NEED_CHARS) + 'Z'.repeat(300)
    const p = buildTrailPrompt({ focus: 'violao', need, level: 'iniciante', minutesPerDay: 20 })
    expect(p).toContain('a'.repeat(500))
    expect(p).not.toContain('Z')
    expect(p).toMatch(/JSON/)
  })
})

describe('fillVideos', () => {
  it('busca sem resultado → card sem mídia, sem lançar', async () => {
    const r = normalizeGeneratedTrail({ name: 'T', stages: [stage(0, 1)] })!
    const out = await fillVideos(r.nodes, async () => null)
    expect(out[0]!.exercises[0]!.media ?? []).toHaveLength(0)
  })
  it('busca que lança → card sem mídia', async () => {
    const r = normalizeGeneratedTrail({ name: 'T', stages: [stage(0, 1)] })!
    const out = await fillVideos(r.nodes, async () => { throw new Error('x') })
    expect(out[0]!.exercises[0]!.media ?? []).toHaveLength(0)
  })
  it('com resultado → mídia no card', async () => {
    const r = normalizeGeneratedTrail({ name: 'T', stages: [stage(0, 1)] })!
    const out = await fillVideos(r.nodes, async () => ({ id: 'm', type: 'video', url: 'https://youtu.be/abc' }))
    expect(out[0]!.exercises[0]!.media).toHaveLength(1)
  })
})

describe('generateTrail', () => {
  it('chama model.generateContent e devolve JSON cru', async () => {
    generateContent.mockResolvedValueOnce({ response: { text: () => '{"name":"X","stages":[]}' } })
    const r = await generateTrail({ focus: 'canto', need: 'agudos', level: 'avancado', minutesPerDay: 30 })
    expect(generateContent).toHaveBeenCalledTimes(1)
    expect(r).toEqual({ name: 'X', stages: [] })
  })
  it('texto inválido → null', async () => {
    generateContent.mockResolvedValueOnce({ response: { text: () => 'oops' } })
    expect(await generateTrail({ focus: 'canto', need: '', level: 'avancado', minutesPerDay: 30 })).toBeNull()
  })
})
