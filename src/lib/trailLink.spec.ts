// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { appUrl, linkBlock, peekLinkedTrail, setLinkedTrail, takeLinkedTrail, trailLink } from './trailLink'

describe('trailLink', () => {
  it('usa a raiz do app', () => {
    expect(trailLink('https://app.test/', 'a b')).toBe('https://app.test/?trilha=a%20b')
  })

  it('linkBlock acrescenta o link e, na troca de trilha, só reescreve o trecho do app', () => {
    const first = linkBlock('Piano', 'p', 'Levar metrônomo')
    expect(first).toBe(`Levar metrônomo\n\n— Trilha Musical —\nAbrir Piano: ${trailLink(appUrl(), 'p')}\n— fim —`)
    const second = linkBlock('Violão', 'v', first)
    expect(second).toBe(`Levar metrônomo\n\n— Trilha Musical —\nAbrir Violão: ${trailLink(appUrl(), 'v')}\n— fim —`)
  })

  it('a trilha do link fica guardada até ser usada', () => {
    setLinkedTrail('t2')
    expect(peekLinkedTrail()).toBe('t2')
    expect(takeLinkedTrail()).toBe('t2')
    expect(takeLinkedTrail()).toBeNull()
    expect(peekLinkedTrail()).toBeNull()
  })
})
