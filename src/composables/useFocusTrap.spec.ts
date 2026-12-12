// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { trapTab } from './useFocusTrap'

function setup() {
  document.body.innerHTML = '<div id="r"><button id="a">A</button><input id="b" /><button id="c" disabled>C</button><button id="d">D</button></div><button id="out">fora</button>'
  const rects = () => [{}] as unknown as DOMRectList
  document.querySelectorAll('#r *').forEach((el) => { (el as HTMLElement).getClientRects = rects })
  return document.getElementById('r')!
}
const tab = (shiftKey = false) => new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true })

describe('trapTab', () => {
  it('do último foca o primeiro', () => {
    const root = setup()
    document.getElementById('d')!.focus()
    const e = tab()
    trapTab(e, root)
    expect(e.defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('a')
  })
  it('Shift+Tab no primeiro foca o último habilitado', () => {
    const root = setup()
    document.getElementById('a')!.focus()
    const e = tab(true)
    trapTab(e, root)
    expect(document.activeElement?.id).toBe('d')
  })
  it('no meio deixa o navegador agir', () => {
    const root = setup()
    document.getElementById('b')!.focus()
    const e = tab()
    trapTab(e, root)
    expect(e.defaultPrevented).toBe(false)
  })
  it('foco fora do diálogo é trazido para dentro', () => {
    const root = setup()
    document.getElementById('out')!.focus()
    const e = tab()
    trapTab(e, root)
    expect(document.activeElement?.id).toBe('a')
  })
  it('ignora outras teclas', () => {
    const root = setup()
    document.getElementById('d')!.focus()
    const e = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
    trapTab(e, root)
    expect(e.defaultPrevented).toBe(false)
  })
})
