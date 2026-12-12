import { describe, expect, it } from 'vitest'
import iconSvg from '../../public/icon.svg?raw'
import { INSTALL_ICON_OPTS, LOGO_FIGURES, renderFaviconDataUrl, renderLogoSvg, type LogoIconId } from './logoArt'
import { INSTRUMENT_ICONS } from './instrumentIcons'

const IDS: LogoIconId[] = ['base', 'canto', 'violao', 'teoria', 'piano', 'agenda']

describe('logoArt', () => {
  it('todo ícone tem figura cheia e traço', () => {
    for (const id of IDS) {
      expect(LOGO_FIGURES[id].fill.length).toBeGreaterThan(0)
      expect(LOGO_FIGURES[id].stroke).toMatch(/^M/)
    }
  })

  it('figura dentro da zona segura maskable', () => {
    for (const id of IDS) {
      const [x, y, w, h] = LOGO_FIGURES[id].bbox
      for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]] as const) {
        expect(Math.hypot(px - 256, py - 256), id).toBeLessThanOrEqual(204.8)
      }
    }
  })

  it('svg usa o token atual e nunca o amarelo antigo', () => {
    const svg = renderLogoSvg('base', INSTALL_ICON_OPTS)
    expect(svg).toContain('#FACC15')
    expect(svg.toLowerCase()).not.toContain('#ffe500')
  })

  it('ids de gradiente prefixados', () => {
    expect(renderLogoSvg('piano', { color: '#FACC15', idPrefix: 'x1' })).toContain('id="x1-bg"')
  })

  it('favicon é data url de svg', () => expect(renderFaviconDataUrl('violao')).toMatch(/^data:image\/svg\+xml,/))

  it('INSTRUMENT_ICONS deriva do traço', () => expect(INSTRUMENT_ICONS.teoria).toBe(LOGO_FIGURES.teoria.stroke))

  it('public/icon.svg é exatamente a arte do 🎶', () => {
    expect(iconSvg.trim()).toBe(renderLogoSvg('base', INSTALL_ICON_OPTS).trim())
  })
})
