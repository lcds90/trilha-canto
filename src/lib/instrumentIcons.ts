import type { Instrument } from '@/types'
import { LOGO_FIGURES } from '@/lib/logoArt'

/** Caminhos SVG (viewBox 24, traço) dos ícones de instrumento; vêm da fonte única `logoArt`. */
export const INSTRUMENT_ICONS: Record<Instrument, string> = {
  canto: LOGO_FIGURES.canto.stroke,
  violao: LOGO_FIGURES.violao.stroke,
  teoria: LOGO_FIGURES.teoria.stroke,
  piano: LOGO_FIGURES.piano.stroke,
}
