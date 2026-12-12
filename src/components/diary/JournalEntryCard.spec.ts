// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import JournalEntryCard from './JournalEntryCard.vue'

function mount(save: (p: { text: string; mood: number | null }) => Promise<void>) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const app = createApp({ render: () => h(JournalEntryCard, { entry: null, session: null, trailName: 'Canto', save }) })
  app.mount(el)
  return { el, app }
}
const tick = async () => { for (let i = 0; i < 3; i++) { await nextTick(); await Promise.resolve() } }

async function typeAndSubmit(el: HTMLElement, text: string) {
  el.querySelector<HTMLButtonElement>('.jc-btn')!.click()
  await tick()
  const area = el.querySelector('textarea')!
  area.value = text
  area.dispatchEvent(new Event('input'))
  el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await tick()
}

describe('JournalEntryCard', () => {
  it('mantém o editor aberto com o texto até gravar; fecha no sucesso', async () => {
    let resolve!: () => void
    const { el, app } = mount(() => new Promise<void>((r) => { resolve = r }))
    await typeAndSubmit(el, 'boa aula')
    expect(el.querySelector('textarea')!.value).toBe('boa aula')
    expect(el.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true)
    resolve()
    await tick()
    expect(el.querySelector('textarea')).toBeNull()
    app.unmount()
  })

  it('em erro mostra a mensagem e mantém o texto digitado', async () => {
    const { el, app } = mount(async () => { throw new Error('Entre na sua conta para salvar o diário') })
    await typeAndSubmit(el, 'não perder')
    expect(el.querySelector('textarea')!.value).toBe('não perder')
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Entre na sua conta')
    app.unmount()
  })
})
