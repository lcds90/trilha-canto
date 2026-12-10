import { describe, expect, it } from 'vitest'
import { motionLevel } from './loginMotion'

describe('motionLevel', () => {
  it('reduced-motion fica só com fades', () => {
    expect(motionLevel(true, false)).toBe('minimal')
  })
  it('aba oculta pausa tudo', () => {
    expect(motionLevel(false, true)).toBe('paused')
    expect(motionLevel(true, true)).toBe('paused')
  })
  it('sem restrições anima tudo', () => {
    expect(motionLevel(false, false)).toBe('full')
  })
})
