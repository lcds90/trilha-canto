import { describe, expect, it } from 'vitest'
import { cardDuration } from './media'
import type { Exercise } from '@/types'

const base: Exercise = { id: 'x', name: 'x', completed: false }
const cadence = { bpm: 60, beatsPerMeasure: 4, seconds: 30, repetitions: 4 }

describe('cardDuration', () => {
  it('usa a duração do vídeo em cards de vídeo', () => {
    expect(cardDuration({ ...base, kind: 'video', media: [{ id: 'v', type: 'video', url: 'u', duration: 95 }], cadence })).toBe(95)
  })

  it('cai na Cadência quando o vídeo não tem duração', () => {
    expect(cardDuration({ ...base, media: [{ id: 'v', type: 'video', url: 'u', duration: 0 }], cadence })).toBe(120)
  })

  it('soma a Cadência em cards de mídia', () => {
    expect(cardDuration({ ...base, kind: 'media', cadence })).toBe(120)
  })

  it('retorna null sem vídeo nem Cadência', () => {
    expect(cardDuration({ ...base, kind: 'media' })).toBeNull()
  })
})
