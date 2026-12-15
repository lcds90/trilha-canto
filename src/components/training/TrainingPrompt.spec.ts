// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'

const h0 = await vi.hoisted(async () => {
  const { reactive, ref } = await import('vue')
  const card = (cardId: string, name: string) => ({ nodeId: 'n', cardId, name, stage: 'Aquecimento', times: 1 })
  return {
    ses: reactive({
      prompt: null as null | { kind: 'start' | 'switch'; trailId: string },
      active: null as null | { trailId: string; realStart: number; lastActivity: number },
      pendingCards: () => [card('c1', 'Escala de Dó'), card('c2', 'Aquecimento dos dedos')],
      declinePrompt: vi.fn(), start: vi.fn(), switchTo: vi.fn(async () => {}), finish: vi.fn(async (_end?: number) => null),
    }),
    forgotten: ref(false),
    snooze: vi.fn(),
    activate: vi.fn(),
    now: ref(new Date(2026, 11, 14, 21, 0)),
  }
})
const { ses, forgotten } = h0
vi.mock('@/stores/sessions', () => ({ useSessionsStore: () => h0.ses }))
vi.mock('@/stores/trails', () => ({ useTrailsStore: () => ({ trails: [{ id: 'piano', name: 'Piano' }, { id: 'canto', name: 'Canto' }], activate: h0.activate }) }))
vi.mock('@/composables/useSessionTracker', () => ({ useSessionTracker: () => ({ forgotten: h0.forgotten, snooze: h0.snooze, now: h0.now }) }))

import TrainingPrompt from './TrainingPrompt.vue'

function mount() {
  const el = document.createElement('div')
  createApp(TrainingPrompt).mount(el)
  return el
}
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ')
const button = (el: Element, label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!
const settle = async () => { for (let i = 0; i < 3; i++) { await nextTick(); await Promise.resolve() } }
const at = (h: number, m: number) => new Date(2026, 11, 14, h, m).getTime()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 14, 21, 0))
  ses.prompt = null
  ses.active = null
  forgotten.value = false
  for (const f of [ses.declinePrompt, ses.start, ses.switchTo, ses.finish, h0.snooze, h0.activate]) (f as ReturnType<typeof vi.fn>).mockClear()
})

describe('TrainingPrompt', () => {
  it('nada a perguntar, nada na tela', () => {
    expect(mount().querySelector('[role=region]')).toBeNull()
  })

  it('iniciar: pergunta, mostra o que foi marcado e inicia', async () => {
    ses.prompt = { kind: 'start', trailId: 'piano' }
    const el = mount()
    expect(text(el)).toContain('Iniciar o treino de Piano?')
    expect(text(el)).not.toContain('Escala de Dó')
    button(el, 'Ver o que marquei (2)').click()
    await settle()
    expect(text(el)).toContain('Escala de Dó')
    expect(text(el)).toContain('Aquecimento dos dedos')
    button(el, 'Iniciar treino').click()
    await settle()
    expect(h0.activate).toHaveBeenCalledWith('piano')
    expect(ses.start).toHaveBeenCalledWith('piano')
  })

  it('trocar de trilha: "Agora não" só recusa', async () => {
    ses.active = { trailId: 'piano', realStart: at(20, 0), lastActivity: at(20, 0) }
    ses.prompt = { kind: 'switch', trailId: 'canto' }
    const el = mount()
    expect(text(el)).toContain('Encerrar Piano e iniciar Canto?')
    button(el, 'Agora não').click()
    await settle()
    expect(ses.declinePrompt).toHaveBeenCalled()
    expect(ses.switchTo).not.toHaveBeenCalled()
    button(el, 'Encerrar e iniciar').click()
    await settle()
    expect(ses.switchTo).toHaveBeenCalledWith('canto')
  })

  it('esquecido: sugere a hora do último card e encerra nela', async () => {
    ses.active = { trailId: 'piano', realStart: at(17, 28), lastActivity: at(18, 20) }
    forgotten.value = true
    const el = mount()
    const input = el.querySelector<HTMLInputElement>('input[type=time]')!
    expect(input.value).toBe('18:20')
    button(el, 'Encerrar treino').click()
    await settle()
    expect(ses.finish).toHaveBeenCalledWith(at(18, 20))
  })

  it('esquecido sem card marcado: campo vazio e hora obrigatória; dá para continuar treinando', async () => {
    ses.active = { trailId: 'piano', realStart: at(17, 28), lastActivity: at(17, 28) }
    forgotten.value = true
    const el = mount()
    const input = el.querySelector<HTMLInputElement>('input[type=time]')!
    expect(input.value).toBe('')
    button(el, 'Encerrar treino').click()
    await settle()
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Informe a hora em que terminou.')
    input.value = '17:00'
    input.dispatchEvent(new Event('input'))
    button(el, 'Encerrar treino').click()
    await settle()
    // 17:00 é antes do início: cai no dia seguinte, ainda no futuro
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Não dá para registrar um treino no futuro.')
    expect(ses.finish).not.toHaveBeenCalled()
    button(el, 'Ainda estou treinando').click()
    expect(h0.snooze).toHaveBeenCalled()
  })
})
