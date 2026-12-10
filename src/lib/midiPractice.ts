import type { MidiStatus } from '@/composables/useMidiInput'

/** Aviso exibido quando o navegador não tem Web MIDI (Safari/iOS). */
export const FALLBACK_MSG = 'Seu navegador não suporta teclado MIDI; use o piano na tela ou o microfone.'

/** Entrada ativa do card: o teclado MIDI só quando há um conectado; senão, o piano na tela. */
export function inputMode(supported: boolean, status: MidiStatus): 'midi' | 'screen' {
  return supported && status === 'connected' ? 'midi' : 'screen'
}
