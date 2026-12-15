// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import type { AgendaEvent, SessionRecord } from '@/types'

const h0 = vi.hoisted(() => ({
  register: vi.fn(async (..._a: unknown[]) => ({})),
  edit: vi.fn(async (..._a: unknown[]) => ({})),
  remove: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('@/stores/sessions', () => ({
  useSessionsStore: () => ({
    registerTraining: h0.register, editTraining: h0.edit, deleteTraining: h0.remove,
    pendingCards: () => [{ nodeId: 'a', cardId: 'c1', name: 'Escala', stage: 'Aquecimento', times: 3 }],
  }),
}))
vi.mock('@/stores/trails', () => ({
  useTrailsStore: () => ({ trails: [{ id: 'p', name: 'Piano', nodes: [{ id: 'a', title: 'Aquecimento', exercises: [{ id: 'c1', name: 'Escala' }, { id: 'c2', name: 'Dedos' }] }] }] }),
}))

import TrainingForm from './TrainingForm.vue'

const at = (h: number, m: number) => new Date(2026, 11, 14, h, m)
const event: AgendaEvent = { id: 's1', calendarId: 'trail', title: 'Piano', start: at(17, 24), end: at(18, 49), color: '#000', trailId: 'p', extra: false, recurringEventId: null, editable: true }
const record = {
  id: 'r1', eventId: 's1', trailId: 'p', realStart: at(17, 28).getTime(), realEnd: at(18, 20).getTime(),
  cards: [{ nodeId: 'a', cardId: 'c2', name: 'Dedos', stage: 'Aquecimento', times: 2 }],
} as unknown as SessionRecord

let app: ReturnType<typeof createApp>
const closed = vi.fn()
function mount(props: Record<string, unknown> = {}) {
  app = createApp(TrainingForm, { event, onClose: closed, ...props })
  app.mount(document.createElement('div'))
}
const all = <T extends Element>(q: string) => [...document.querySelectorAll<T>(`[role=dialog] ${q}`)]
const times = () => all<HTMLInputElement>('input[type=time]')
const boxes = () => all<HTMLInputElement>('input[type=checkbox]')
const button = (label: string) => all<HTMLButtonElement>('button').find((b) => b.textContent!.trim() === label)!
const set = (i: HTMLInputElement, v: string) => { i.value = v; i.dispatchEvent(new Event('input')) }
const settle = async () => { for (let i = 0; i < 4; i++) { await nextTick(); await Promise.resolve() } }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(at(19, 0))
  for (const f of [h0.register, h0.edit, h0.remove, closed]) f.mockClear()
})
afterEach(() => { app.unmount(); vi.useRealTimers() })

describe('TrainingForm', () => {
  it('registrar: parte do horário e dos marcados de hoje', async () => {
    mount()
    expect(times().map((i) => i.value)).toEqual(['17:24', '18:49'])
    expect(boxes().map((b) => b.checked)).toEqual([true, false])
    boxes()[1]!.click()
    set(times()[0]!, '17:28')
    set(times()[1]!, '18:20')
    button('Registrar treino').click()
    await settle()
    expect(h0.register).toHaveBeenCalledWith({
      trailId: 'p', eventId: 's1', start: at(17, 28), end: at(18, 20), planned: { start: event.start, end: event.end },
      cards: [
        { nodeId: 'a', cardId: 'c1', name: 'Escala', stage: 'Aquecimento', times: 3 },
        { nodeId: 'a', cardId: 'c2', name: 'Dedos', stage: 'Aquecimento', times: 1 },
      ],
    })
    expect(closed).toHaveBeenCalled()
  })

  it('corrigir: parte do registro e mantém o "×2"', async () => {
    mount({ record })
    expect(times().map((i) => i.value)).toEqual(['17:28', '18:20'])
    expect(boxes().map((b) => b.checked)).toEqual([false, true])
    set(times()[1]!, '17:58')
    button('Salvar').click()
    await settle()
    expect(h0.edit).toHaveBeenCalledWith('r1', { start: at(17, 28), end: at(17, 58), cards: record.cards })
  })

  it('excluir pede confirmação', async () => {
    mount({ record })
    button('Excluir treino').click()
    await settle()
    expect(h0.remove).not.toHaveBeenCalled()
    button('Confirmar exclusão').click() // duplo toque: não exclui
    await settle()
    expect(h0.remove).not.toHaveBeenCalled()
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000)
    button('Confirmar exclusão').click()
    later.mockRestore()
    await settle()
    expect(h0.remove).toHaveBeenCalledWith('r1')
    expect(closed).toHaveBeenCalled()
  })

  it('erro ao salvar fica na tela', async () => {
    h0.register.mockRejectedValueOnce(new Error('Não dá para registrar um treino no futuro.'))
    mount()
    button('Registrar treino').click()
    await settle()
    expect(all('[role=alert]')[0]?.textContent).toContain('Não dá para registrar um treino no futuro.')
    expect(closed).not.toHaveBeenCalled()
  })
})
