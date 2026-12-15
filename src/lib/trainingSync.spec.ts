// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AgendaEvent, StatsDoc, Trail } from '@/types'
import { fakeDb } from '@/stores/__fakes__/firestoreFake'

const fbAuth = vi.hoisted(() => ({ currentUser: { uid: 'u1' } as { uid: string } | null }))
vi.mock('@/lib/firebase', () => ({ auth: fbAuth, db: {} }))
vi.mock('firebase/firestore', async () => (await import('@/stores/__fakes__/firestoreFake')).firestoreMock)

import { setCalendarDeps, useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { createFakeCalendarDeps } from '@/lib/fakeCalendar'
import { readOutbox } from '@/lib/outbox'
import type { TokenState } from '@/lib/googleAuth'

const NOW = new Date(2026, 11, 14, 17, 28)
const card = { nodeId: 'n1', cardId: 'c1', name: 'Escala', stage: 'Aquecimento' }
const later = (min: number) => vi.setSystemTime(new Date(Date.now() + min * 60000))
const stats = () => fakeDb.get('users/u1/stats/2026-12') as unknown as StatsDoc | undefined

function slot(id: string, h: number, m: number, description?: string): AgendaEvent {
  const start = new Date(2026, 11, 14, h, m)
  return { id, calendarId: 'trail', title: 'Piano Essencial', start, end: new Date(+start + 85 * 60000), color: '#000', trailId: 'p', extra: false, recurringEventId: null, editable: true, description }
}

let deps: ReturnType<typeof createFakeCalendarDeps>
function setup(events: AgendaEvent[], tokenState: TokenState = 'connected') {
  deps = createFakeCalendarDeps({
    calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#000', primary: false, isTrail: true }],
    trailCalendarId: 'trail', events, tokenState,
  })
  setCalendarDeps(deps)
  setActivePinia(createPinia())
  useTrailsStore().trails = [{ id: 'p', name: 'Piano Essencial', instrument: 'piano', origin: 'custom', hidden: false, createdAt: 0, updatedAt: 0, nodes: [] } as unknown as Trail]
  const cal = useCalendarStore()
  cal.trailCalendarId = 'trail'
  return { cal, sessions: useSessionsStore() }
}
const googleEvents = () => deps.api.listEvents('trail', new Date(2026, 11, 14), new Date(2026, 11, 15), 'trail')

async function train(sessions: ReturnType<typeof useSessionsStore>, minutes = 52) {
  sessions.logCard('p', card)
  sessions.start('p')
  later(minutes)
  return (await sessions.finish())!
}
const stored = (id: string) => fakeDb.get(`users/u1/sessions/${id}`)!

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  fakeDb.clear()
  fbAuth.currentUser = { uid: 'u1' }
})

describe('envio do treino', () => {
  it('move o horário livre da trilha para o tempo real e escreve o resumo sem apagar o texto', async () => {
    const { sessions } = setup([slot('s1', 17, 24, 'Levar metrônomo')])
    const r = await train(sessions)
    const [ev, ...rest] = await googleEvents()
    expect(rest).toHaveLength(0)
    expect(ev).toMatchObject({ id: 's1', start: NOW, end: new Date(2026, 11, 14, 18, 20) })
    expect(ev!.description).toContain('Levar metrônomo\n\n— Trilha Musical —\nAbrir Piano Essencial: ')
    expect(ev!.description).toContain('17:28 – 18:20 · 52 min treinados\nAquecimento\n✓ Escala\n— fim —')
    expect(stored(r.id)).toMatchObject({ eventId: 's1', plannedStart: new Date(2026, 11, 14, 17, 24).getTime() })
    expect(readOutbox('u1')).toEqual([])
  })

  it('apaga o "Perdido" daquele horário e desconta dos totais', async () => {
    const { sessions } = setup([slot('s1', 9, 0)])
    fakeDb.store.set('users/u1/sessions/s1', { id: 's1', date: '2026-12-14', trailId: 'p', status: 'missed', minutes: 0 })
    fakeDb.store.set('users/u1/stats/2026-12', { missed: 1 })
    const r = await train(sessions)
    expect(fakeDb.get('users/u1/sessions/s1')).toBeUndefined()
    expect(stored(r.id)).toMatchObject({ eventId: 's1' })
    expect(stats()).toMatchObject({ missed: 0, done: 1 })
  })

  it('sem horário marcado, cria um evento com o id do registro', async () => {
    const { sessions } = setup([])
    const r = await train(sessions)
    const events = await googleEvents()
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ id: r.id, title: 'Piano Essencial', extra: true, trailId: 'p', start: NOW })
    expect(events[0]!.description).toContain('52 min treinados')
    expect(stored(r.id)).toMatchObject({ eventId: r.id })
  })

  it('sem token grava o treino e manda para a agenda só ao conectar, uma vez', async () => {
    const { cal, sessions } = setup([slot('s1', 17, 24)], 'needsReconnect')
    const r = await train(sessions)
    expect(stored(r.id)).toMatchObject({ minutes: 52, eventId: null })
    expect((await googleEvents())[0]!.description).toBeUndefined()
    await deps.auth.reconnect()
    cal.tokenState = 'connected'
    await sessions.flush()
    await sessions.flush()
    expect(await googleEvents()).toHaveLength(1)
    expect(stored(r.id)).toMatchObject({ eventId: 's1' })
    expect(readOutbox('u1')).toEqual([])
  })

  it('falha depois de criar o evento e novo envio não duplica', async () => {
    const { sessions } = setup([])
    const create = deps.api.createSlot
    const spy = vi.spyOn(deps.api, 'createSlot').mockImplementationOnce(async (...a: Parameters<typeof create>) => {
      await create(...a)
      throw new Error('a resposta se perdeu')
    })
    await train(sessions)
    expect(readOutbox('u1')).toHaveLength(1)
    spy.mockRestore()
    await sessions.flush()
    expect(await googleEvents()).toHaveLength(1)
    expect(readOutbox('u1')).toEqual([])
  })

  it('evento do horário apagado no Google vira um evento próprio', async () => {
    const { sessions } = setup([slot('s1', 17, 24)])
    vi.spyOn(deps.api, 'getEvent').mockResolvedValueOnce(null)
    const r = await train(sessions)
    expect((await googleEvents()).map((e) => e.id).sort()).toEqual([r.id, 's1'].sort())
    expect(stored(r.id)).toMatchObject({ eventId: r.id })
  })

  it('nada da conta anterior é enviado para a nova', async () => {
    const { sessions, cal } = setup([], 'needsReconnect')
    const r = await train(sessions)
    fbAuth.currentUser = { uid: 'u2' }
    await deps.auth.reconnect()
    cal.tokenState = 'connected'
    await sessions.flush()
    expect(await googleEvents()).toHaveLength(0)
    expect(fakeDb.get(`users/u2/sessions/${r.id}`)).toBeUndefined()
    expect(readOutbox('u1')).toHaveLength(1)
  })

  it('o segundo treino do mesmo horário ganha evento próprio', async () => {
    const { sessions } = setup([slot('s1', 17, 24)])
    const a = await train(sessions, 20)
    later(10)
    const b = await train(sessions, 15)
    expect(stored(a.id)).toMatchObject({ eventId: 's1' })
    expect(stored(b.id)).toMatchObject({ eventId: b.id })
    expect(await googleEvents()).toHaveLength(2)
  })

  it('corrigir atualiza os horários e o resumo do mesmo evento', async () => {
    const { sessions } = setup([slot('s1', 17, 24, 'Levar metrônomo')])
    const r = await train(sessions)
    await sessions.editTraining(r.id, { start: NOW, end: new Date(2026, 11, 14, 17, 58), cards: [] })
    const events = await googleEvents()
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ id: 's1', end: new Date(2026, 11, 14, 17, 58) })
    expect(events[0]!.description).toContain('17:28 – 17:58 · 30 min treinados\n— fim —')
    expect(events[0]!.description).not.toContain('Escala')
  })

  it('excluir devolve o horário original, só com o link', async () => {
    const { sessions } = setup([slot('s1', 17, 24, 'Levar metrônomo')])
    const r = await train(sessions)
    await sessions.deleteTraining(r.id)
    const [ev] = await googleEvents()
    expect(ev).toMatchObject({ id: 's1', start: new Date(2026, 11, 14, 17, 24), end: new Date(2026, 11, 14, 18, 49) })
    expect(ev!.description).toContain('Levar metrônomo')
    expect(ev!.description).toContain('Abrir Piano Essencial: ')
    expect(ev!.description).not.toContain('treinados')
    expect(readOutbox('u1')).toEqual([])
  })

  it('excluir apaga o evento criado pelo treino', async () => {
    const { sessions } = setup([])
    const r = await train(sessions)
    await sessions.deleteTraining(r.id)
    expect(await googleEvents()).toHaveLength(0)
    expect(stored(r.id)).toBeUndefined()
  })

  it('coloca o link uma vez nos horários futuros: série no mestre, evento com bloco intacto', async () => {
    const day = (d: number, h: number) => new Date(2026, 11, d, h, 0)
    const serie = (d: number): AgendaEvent => ({ ...slot(`m_${d}`, 19, 0), start: day(d, 19), end: day(d, 20), recurringEventId: 'm' })
    const master: AgendaEvent = { ...slot('m', 19, 0), start: day(7, 19), end: day(7, 20), description: 'Série' }
    const linked = { ...slot('s2', 20, 0, '— Trilha Musical —\nAbrir Piano Essencial: https://antigo/\n— fim —'), start: day(15, 20), end: day(15, 21) }
    const { sessions } = setup([master, serie(15), serie(17), linked])
    const patch = vi.spyOn(deps.api, 'updateSlot')
    expect(await sessions.queueMissingLinks()).toBe(1)
    await sessions.flush()
    expect(patch).toHaveBeenCalledTimes(1)
    expect(patch.mock.calls[0]![1].id).toBe('m')
    expect(patch.mock.calls[0]![2].description).toContain('Série\n\n— Trilha Musical —\nAbrir Piano Essencial: ')
    expect(await sessions.queueMissingLinks()).toBe(0)
  })

  it('sem acesso ao Google não marca os links como colocados', async () => {
    const { sessions } = setup([], 'needsReconnect')
    expect(await sessions.queueMissingLinks()).toBeNull()
    expect(localStorage.getItem('trilha-musical-links:v1:u1')).toBeNull()
  })

  it('falha do Google não segura a gravação dos treinos seguintes, e a agenda é atualizada depois', async () => {
    const { sessions } = setup([])
    const spy = vi.spyOn(deps.api, 'listEvents').mockRejectedValue(new Error('cota do Google'))
    const a = await train(sessions, 20)
    later(10)
    const b = await train(sessions, 15)
    expect(stored(a.id)).toMatchObject({ minutes: 20 })
    expect(stored(b.id)).toMatchObject({ minutes: 15 })
    expect(stats()).toMatchObject({ done: 2, minutes: 35 })
    spy.mockRestore()
    await sessions.flush()
    expect(await googleEvents()).toHaveLength(2)
    expect(readOutbox('u1')).toEqual([])
  })

  it('troca de conta no meio do envio não escreve na agenda da conta nova', async () => {
    const { sessions } = setup([])
    vi.spyOn(deps.api, 'getEvent').mockImplementationOnce(async () => {
      fbAuth.currentUser = { uid: 'u2' }
      return null
    })
    const create = vi.spyOn(deps.api, 'createSlot')
    await train(sessions)
    expect(create).not.toHaveBeenCalled()
    expect(readOutbox('u1').map((i) => i.op)).toEqual(['event'])
  })
})
