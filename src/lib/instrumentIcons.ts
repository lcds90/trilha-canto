import type { Instrument } from '@/types'

/** Caminhos SVG (viewBox 24, traço) dos ícones de instrumento. */
export const INSTRUMENT_ICONS: Record<Instrument, string> = {
  canto: 'M9 2v8a3 3 0 0 0 6 0V2M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6',
  violao: 'M20 3l-5 5M14 7l3 3M10.5 10.5a3 3 0 0 1 3 3c0 2-1.5 3-1.5 4.5A4.5 4.5 0 1 1 7 13c1.5 0 2.5-1.5 3.5-2.5z',
  teoria: 'M9 18V5l12-2v13M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  piano: 'M3 5h18v14H3zM8 5v9M12 5v9M16 5v9M8 14v5M12 14v5M16 14v5',
}
