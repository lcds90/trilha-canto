import { describe, expect, it } from 'vitest'
import { FALLBACK_MSG, inputMode, micAccepts } from './midiPractice'

describe('inputMode', () => {
  it('sem suporte usa a tela', () => expect(inputMode(false, 'unsupported')).toBe('screen'))
  it('permissão negada usa a tela', () => expect(inputMode(true, 'denied')).toBe('screen'))
  it('sem teclado ou ocioso usa a tela', () => {
    expect(inputMode(true, 'no-devices')).toBe('screen')
    expect(inputMode(true, 'idle')).toBe('screen')
  })
  it('conectado usa o MIDI', () => expect(inputMode(true, 'connected')).toBe('midi'))
  it('aviso de fallback', () =>
    expect(FALLBACK_MSG).toBe('Seu navegador não suporta teclado MIDI; use o piano na tela ou o microfone.'))
})

describe('micAccepts', () => {
  it('ignora enquanto o exemplo toca', () => expect(micAccepts(1000, 0, true)).toBe(false))
  it('ignora dentro da janela após uma nota do app', () => expect(micAccepts(1000, 1200, false)).toBe(false))
  it('aceita depois da janela', () => expect(micAccepts(1200, 1200, false)).toBe(true))
})
