// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { isFocusArea, shortcutBlocked } from './shortcuts'

const off = { captured: false, editing: false }
function ev(target: HTMLElement, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent('keydown', { key: '2', bubbles: true, ...init })
  document.body.appendChild(target === document.body ? document.createTextNode('') : target)
  target.dispatchEvent(e)
  return e
}

describe('shortcuts', () => {
  it('reconhece as três telas do Foco', () => {
    expect(['foco', 'afinador', 'metronomo'].every(isFocusArea)).toBe(true)
    expect(isFocusArea('agenda')).toBe(false)
  })
  it('libera a tecla solta no corpo', () => expect(shortcutBlocked(ev(document.body), off)).toBe(false))
  it.each(['input', 'textarea', 'select'])('bloqueia em %s', (tag) => {
    expect(shortcutBlocked(ev(document.createElement(tag)), off)).toBe(true)
  })
  it.each(['ctrlKey', 'metaKey', 'altKey', 'repeat'])('bloqueia com %s', (k) => {
    expect(shortcutBlocked(ev(document.body, { [k]: true }), off)).toBe(true)
  })
  it('bloqueia no modo Teclado e durante edição', () => {
    expect(shortcutBlocked(ev(document.body), { captured: true, editing: false })).toBe(true)
    expect(shortcutBlocked(ev(document.body), { captured: false, editing: true })).toBe(true)
  })
})
