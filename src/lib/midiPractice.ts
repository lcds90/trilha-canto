import type { MidiStatus } from '@/composables/useMidiInput'

/** Aviso exibido quando o navegador não tem Web MIDI (Safari/iOS). */
export const FALLBACK_MSG = 'Seu navegador não suporta teclado MIDI; use o piano na tela ou o microfone.'

/** Entrada ativa do card: o teclado MIDI só quando há um conectado; senão, o piano na tela. */
export function inputMode(supported: boolean, status: MidiStatus): 'midi' | 'screen' {
  return supported && status === 'connected' ? 'midi' : 'screen'
}

/** Silêncio do microfone após o app tocar uma nota, para ele não ouvir o próprio piano. */
export const MIC_MUTE_MS = 300

/** O microfone só aceita notas fora do exemplo e depois da janela de silêncio. */
export function micAccepts(now: number, mutedUntil: number, playing: boolean): boolean {
  return !playing && now >= mutedUntil
}
