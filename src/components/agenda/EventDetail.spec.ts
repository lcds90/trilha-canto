// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import type { AgendaEvent, SessionRecord } from '@/types'

vi.mock('@/stores/trails', () => ({ useTrailsStore: () => ({ trails: [{ id: 'p', name: 'Piano Essencial' }] }) }))
vi.mock('@/stores/calendar', () => ({ useCalendarStore: () => ({ calendars: [] }) }))
vi.mock('./EventSongs.vue', async () => ({ default: (await import('vue')).defineComponent({ render: () => null }) }))

import EventDetail from './EventDetail.vue'

const NOW = new Date(2026, 11, 14, 19, 0)
const at = (h: number, m: number) => new Date(2026, 11, 14, h, m)
const event: AgendaEvent = {
  id: 's1', calendarId: 'trail', title: 'Piano Essencial', start: at(17, 24), end: at(18, 49), color: '#000', trailId: 'p', extra: false, recurringEventId: null, editable: true,
  description: 'Levar metrônomo\n\n— Trilha Musical —\nAbrir Piano Essencial: https://exemplo.dev/?trilha=p\n— fim —',
}
const record = {
  id: 'r1', eventId: 's1', date: '2026-12-14', trailId: 'p', status: 'done', minutes: 52,
  plannedStart: at(17, 24).getTime(), plannedEnd: at(18, 49).getTime(), realStart: at(17, 28).getTime(), realEnd: at(18, 20).getTime(),
  cards: [
    { nodeId: 'a', cardId: 'c1', name: 'Escala de Dó', stage: 'Aquecimento', times: 2 },
    { nodeId: 'b', cardId: 'c2', name: 'Minueto', stage: 'Repertório', times: 1 },
  ],
} as unknown as SessionRecord

let app: ReturnType<typeof createApp>
function mount(props: Record<string, unknown>) {
  app = createApp(EventDetail, { event, editable: true, ...props })
  app.mount(document.createElement('div'))
  return document.querySelector('[role=dialog]')!
}
const text = () => document.querySelector('[role=dialog]')!.textContent!.replace(/\s+/g, ' ')
const labels = () => [...document.querySelectorAll('[role=dialog] button')].map((b) => b.textContent!.trim())

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW) })
afterEach(() => { app.unmount(); vi.useRealTimers() })

describe('EventDetail', () => {
  it('com registro mostra só o feito, por etapa, e a descrição sem o trecho do app', () => {
    mount({ record, status: 'done' })
    expect(text()).toContain('17:28 – 18:20 · 52 min treinados')
    expect(text()).not.toContain('17:24')
    expect(text()).not.toContain('18:49')
    for (const t of ['Aquecimento', 'Escala de Dó ×2', 'Repertório', 'Minueto', 'Levar metrônomo']) expect(text()).toContain(t)
    expect(text()).not.toContain('Trilha Musical —')
    expect(labels()).toContain('Corrigir treino')
    expect(labels()).not.toContain('Registrar treino')
  })

  it('horário já passado, com trilha e sem registro: "Registrar treino"', () => {
    const registered = vi.fn()
    mount({ status: 'missed', onRegister: registered })
    expect(labels()).toContain('Registrar treino')
    expect(labels()).not.toContain('Iniciar treino')
    ;[...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Registrar treino')!.click()
    expect(registered).toHaveBeenCalled()
  })

  it('horário em andamento: também "Iniciar treino"', () => {
    vi.setSystemTime(at(18, 0))
    mount({})
    expect(labels()).toEqual(expect.arrayContaining(['Registrar treino', 'Iniciar treino']))
  })

  it('horário que ainda não começou ou sem trilha não se registra', () => {
    vi.setSystemTime(at(9, 0))
    mount({})
    expect(labels()).not.toContain('Registrar treino')
    app.unmount()
    vi.setSystemTime(NOW)
    mount({ event: { ...event, trailId: null } })
    expect(labels()).not.toContain('Registrar treino')
  })
})
