// Fonte única dos desenhos do logo: o AppLogo, o favicon dinâmico e o script que gera
// public/icon.svg e os PNGs leem daqui. Sem alias `@/` para o Node importar direto.

export type LogoIconId = 'base' | 'canto' | 'violao' | 'teoria' | 'piano' | 'agenda'

export interface LogoFigure {
  /** Markup SVG da figura no espaço 512; a cor entra pelo token {{color}}. */
  fill: string
  /** Atributo `d` do traço (viewBox 24). */
  stroke: string
  /** Retângulo que envolve a figura no espaço 512: [x, y, largura, altura]. */
  bbox: [x: number, y: number, w: number, h: number]
}

const DARK = '#080816'

// Clave de sol: o mesmo traço (viewBox 24) serve ao ícone pequeno e à figura grande
const CLEF = 'M13 3C15.500 5 15 8 12 10.500 8 13.500 8.500 18.500 13 18.500 16.500 18.500 17 13 13 12.500 10.500 12.500 10.500 15.500 12.500 15.500M13 2V20C13 21.500 11.500 22 10.500 21.500'

export const LOGO_FIGURES: Record<LogoIconId, LogoFigure> = {
  // 🎶 duas colcheias ligadas
  base: {
    fill:
      '<g class="g-notes">' +
      '<polygon points="230,130 368,96 368,134 230,168" fill="{{color}}"/>' +
      '<rect x="230" y="130" width="18" height="170" fill="{{color}}"/>' +
      '<rect x="350" y="96" width="18" height="174" fill="{{color}}"/>' +
      '<g class="g-note"><ellipse cx="206" cy="300" rx="42" ry="32" transform="rotate(-20 206 300)" fill="{{color}}"/></g>' +
      '<g class="g-note"><ellipse cx="326" cy="270" rx="42" ry="32" transform="rotate(-20 326 270)" fill="{{color}}"/></g>' +
      '</g>',
    stroke: 'M9 18V5l12-2v13M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    bbox: [156, 96, 221, 248],
  },
  // microfone atual
  canto: {
    fill:
      '<g transform="translate(256 200)">' +
      '<rect x="-56" y="-120" width="112" height="180" rx="56" fill="{{color}}"/>' +
      `<g stroke="${DARK}" stroke-width="8" stroke-linecap="round" opacity="0.35">` +
      '<line x1="-30" y1="-70" x2="30" y2="-70"/><line x1="-36" y1="-40" x2="36" y2="-40"/><line x1="-36" y1="-10" x2="36" y2="-10"/>' +
      '</g>' +
      '<path d="M-92 10 C-92 90, 92 90, 92 10" stroke="{{color}}" stroke-width="18" fill="none" stroke-linecap="round"/>' +
      '<line x1="0" y1="78" x2="0" y2="126" stroke="{{color}}" stroke-width="18" stroke-linecap="round"/>' +
      '</g>',
    stroke: 'M9 2v8a3 3 0 0 0 6 0V2M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6',
    bbox: [155, 80, 202, 255],
  },
  // violão inclinado
  violao: {
    fill:
      '<g transform="translate(256 236) rotate(38) scale(0.78) translate(-256 -205)">' +
      '<rect x="240" y="40" width="32" height="170" rx="8" fill="{{color}}"/>' +
      '<rect x="230" y="22" width="52" height="56" rx="12" fill="{{color}}"/>' +
      '<ellipse cx="256" cy="228" rx="64" ry="56" fill="{{color}}"/>' +
      '<ellipse cx="256" cy="306" rx="84" ry="72" fill="{{color}}"/>' +
      `<circle cx="256" cy="282" r="24" fill="${DARK}"/>` +
      `<line class="g-string" x1="256" y1="50" x2="256" y2="360" stroke="${DARK}" stroke-width="5" stroke-linecap="round" opacity="0.55"/>` +
      '</g>',
    stroke: 'M20 3l-5 5M14 7l3 3M10.5 10.5a3 3 0 0 1 3 3c0 2-1.5 3-1.5 4.5A4.5 4.5 0 1 1 7 13c1.5 0 2.5-1.5 3.5-2.5z',
    bbox: [140, 115, 222, 245],
  },
  // clave de sol
  teoria: {
    fill:
      '<g transform="translate(256 230) scale(14) translate(-12.500 -12)">' +
      `<path class="g-draw" d="${CLEF}" pathLength="1" fill="none" stroke="{{color}}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      '<circle cx="9.500" cy="21" r="0.9" fill="{{color}}"/>' +
      '</g>',
    stroke: CLEF,
    bbox: [170, 88, 160, 290],
  },
  // teclado
  piano: {
    fill:
      '<g>' +
      '<rect x="141" y="110" width="230" height="180" rx="24" fill="{{color}}"/>' +
      `<g stroke="${DARK}" stroke-width="5" stroke-linecap="round" opacity="0.5"><line x1="187" y1="110" x2="187" y2="290"/><line x1="233" y1="110" x2="233" y2="290"/><line x1="279" y1="110" x2="279" y2="290"/><line x1="325" y1="110" x2="325" y2="290"/></g>` +
      `<g fill="${DARK}"><rect class="g-key" x="173" y="110" width="28" height="108" rx="6"/><rect class="g-key" x="219" y="110" width="28" height="108" rx="6"/><rect class="g-key" x="311" y="110" width="28" height="108" rx="6"/></g>` +
      '</g>',
    stroke: 'M3 5h18v14H3zM8 5v9M12 5v9M16 5v9M8 14v5M12 14v5M16 14v5',
    bbox: [141, 110, 230, 180],
  },
  // calendário (Agenda)
  agenda: {
    fill:
      '<g>' +
      '<rect x="156" y="120" width="200" height="190" rx="26" fill="{{color}}"/>' +
      `<rect x="174" y="178" width="164" height="114" rx="12" fill="${DARK}"/>` +
      '<g class="g-page" fill="{{color}}"><rect x="190" y="194" width="32" height="30" rx="6"/><rect x="240" y="194" width="32" height="30" rx="6"/><rect x="290" y="194" width="32" height="30" rx="6"/><rect x="190" y="240" width="32" height="30" rx="6"/><rect x="240" y="240" width="32" height="30" rx="6"/></g>' +
      '<rect x="194" y="94" width="22" height="58" rx="11" fill="{{color}}"/>' +
      '<rect x="296" y="94" width="22" height="58" rx="11" fill="{{color}}"/>' +
      '</g>',
    stroke: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
    bbox: [156, 94, 200, 216],
  },
}

export const LOGO_FRAME = {
  defs(idPrefix: string, color = '#FACC15'): string {
    return (
      `<radialGradient id="${idPrefix}-bg" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="#1a1a3a"/><stop offset="100%" stop-color="#080816"/></radialGradient>` +
      `<linearGradient id="${idPrefix}-trail" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#22c55e"/><stop offset="100%" stop-color="${color}"/></linearGradient>`
    )
  },
  /** Fundo, estrelas, trilha e o ponto de partida. */
  back(idPrefix: string): string {
    return (
      `<rect width="512" height="512" fill="url(#${idPrefix}-bg)"/>` +
      '<g class="logo-stars" fill="#ffffff">' +
      '<circle cx="96" cy="110" r="4" opacity="0.55"/><circle cx="420" cy="96" r="3" opacity="0.55"/><circle cx="410" cy="300" r="4" opacity="0.55"/><circle cx="120" cy="330" r="3" opacity="0.55"/><circle cx="380" cy="420" r="3" opacity="0.55"/>' +
      '</g>' +
      `<path class="logo-trail" d="M176 440 C176 390, 336 390, 336 340" stroke="url(#${idPrefix}-trail)" stroke-width="14" fill="none" stroke-linecap="round" pathLength="1"/>` +
      '<circle cx="176" cy="440" r="20" fill="#22c55e"/>'
    )
  },
  /** Ponto da etapa, por cima da figura. */
  front(color: string): string {
    return `<circle class="logo-stage" cx="336" cy="340" r="22" fill="${DARK}" stroke="${color}" stroke-width="10"/>`
  },
}

export const withColor = (markup: string, color: string): string => markup.replaceAll('{{color}}', color)

/** SVG 512 completo: moldura + figura. */
export function renderLogoSvg(id: LogoIconId, opts: { color: string; idPrefix: string }): string {
  const { color, idPrefix } = opts
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n' +
    `  <defs>${LOGO_FRAME.defs(idPrefix, color)}</defs>\n` +
    `  ${LOGO_FRAME.back(idPrefix)}\n` +
    `  ${withColor(LOGO_FIGURES[id].fill, color)}\n` +
    `  ${LOGO_FRAME.front(color)}\n` +
    '</svg>\n'
  )
}

export function renderFaviconDataUrl(id: LogoIconId): string {
  return 'data:image/svg+xml,' + encodeURIComponent(renderLogoSvg(id, { color: '#FACC15', idPrefix: 'fav' }))
}

/** O ícone instalado (PWA, apple-touch, favicon.ico) é sempre o 🎶. */
export const INSTALL_ICON_OPTS = { color: '#FACC15', idPrefix: 'icon' } as const
