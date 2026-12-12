// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useDynamicFavicon } from './useDynamicFavicon'
import type { LogoIconId } from '@/lib/logoArt'

let link: HTMLLinkElement
let sets: string[]
beforeEach(() => {
  document.head.innerHTML = '<link rel="icon" href="/icon.svg" type="image/svg+xml">'
  link = document.querySelector('link')!
  sets = []
  let href = link.href
  Object.defineProperty(link, 'href', { get: () => href, set: (v: string) => { href = v; sets.push(v) }, configurable: true })
})

describe('useDynamicFavicon', () => {
  it('troca o href quando o ícone da frente muda e não regrava num tick sem mudança (RF5)', async () => {
    const icon = ref<LogoIconId>('base')
    effectScope().run(() => useDynamicFavicon(icon))
    expect(sets).toHaveLength(1)
    expect(sets[0]).toMatch(/^data:image\/svg\+xml/)
    icon.value = 'piano'; await nextTick()
    expect(sets).toHaveLength(2)
    expect(sets[1]).not.toBe(sets[0])
    icon.value = 'piano'; await nextTick() // tick de 30 s sem mudança
    expect(sets).toHaveLength(2)
    vi.restoreAllMocks()
  })
})
