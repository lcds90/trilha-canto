// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createApp } from 'vue'
import NextSlotCountdown from './NextSlotCountdown.vue'

function text(connected: boolean) {
  const el = document.createElement('div')
  const app = createApp(NextSlotCountdown, { next: null, now: new Date(), lastTrailName: 'Canto', connected })
  app.mount(el)
  const out = el.textContent!
  app.unmount()
  return out
}

describe('NextSlotCountdown sem próximo horário', () => {
  it('com a agenda conectada diz que não há horário', () => {
    expect(text(true)).toContain('Nenhum horário de treino por vir.')
  })
  it('sem a agenda conectada não afirma nada e mantém os atalhos', () => {
    expect(text(false)).not.toContain('Nenhum horário')
    expect(text(false)).toContain('Continuar Canto')
    expect(text(false)).toContain('Outra trilha')
  })
})
