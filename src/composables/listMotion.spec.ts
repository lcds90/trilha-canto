// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { collapseEnter, collapseLeave, fadeEnter, fadeLeave, leaveCard, popCard, pulse } from './listMotion'

afterEach(() => vi.unstubAllGlobals())

describe('listMotion', () => {
  it('marca o card que está saindo, para a cascata ignorar', () => {
    const el = document.createElement('li')
    leaveCard(el, () => {})
    expect(el.dataset.leaving).toBe('true')
  })
  it('pulse ignora elemento ausente', () => {
    expect(() => pulse(null)).not.toThrow()
  })
  it('com movimento reduzido termina na hora', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    for (const hook of [popCard, leaveCard, collapseEnter, collapseLeave, fadeEnter, fadeLeave]) {
      const done = vi.fn()
      hook(document.createElement('div'), done)
      expect(done).toHaveBeenCalled()
    }
  })
})
