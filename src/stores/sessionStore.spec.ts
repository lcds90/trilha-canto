// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AgendaEvent, StatsDoc, Trail } from '@/types'
import { fakeDb } from './__fakes__/firestoreFake'

const fbAuth = vi.hoisted(() => ({ currentUser: { uid: 'u1' } as { uid: string } | null }))
vi.mock('@/lib/firebase', () => ({ auth: fbAuth, db: {} }))
vi.mock('firebase/firestore', async () => (await import('./__fakes__/firestoreFake')).firestoreMock)

const cal = vi.hoisted(() => ({
  events: [] as AgendaEvent[],
  trailCalendarId: 'trail' as string | null,
  createSlot: vi.fn(),
  moveSlot: vi.fn(async (..._a: unknown[]) => {}),
  listTrailEventsBetween: vi.fn(async (..._a: unknown[]): Promise<AgendaEvent[] | null> => []),
}))
vi.mock('./calendar', () => ({ useCalendarStore: () => cal }))

import { ACTIVE_KEY, EXTRA_MAX_MS, LAST_OPEN_KEY, nestStatsDelta, useSessionsStore } from './sessions'
import { useTrailsStore } from './trails'

const NOW = new Date(2026, 11, 11, 12, 0)
// Horário em andamento em NOW (11:30–13:00)
const start = new Date(2026, 11, 11, 11, 30)
const end = new Date(2026, 11, 11, 13, 0)
const pastStart = new Date(2026, 11, 11, 10, 0)
const pastEnd = new Date(2026, 11, 11, 11, 0)

function ev(id: string, s = start, e = end, extra = false): AgendaEvent {
  return { id, calendarId: 'trail', title: id, start: s, end: e, color: '#000', trailId: 't1', extra, recurringEventId: null, editable: true }
}
const stats = (k: string) => fakeDb.get(`users/u1/stats/${k}`) as unknown as StatsDoc | undefined

function trail(): Trail {
  return {
    id: 't1', name: 'Canto', instrument: 'canto', origin: 'custom', hidden: false, createdAt: 0, updatedAt: 0,
    nodes: [{ id: 'n1', exercises: [
      { id: 'c1', completed: true }, { id: 'c2', completed: true, archived: true }, { id: 'c3', completed: false },
    ] }],
  } as unknown as Trail
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  fakeDb.clear()
  fbAuth.currentUser = { uid: 'u1' }
  cal.events = []
  cal.trailCalendarId = 'trail'
  cal.createSlot.mockReset()
  cal.moveSlot.mockClear()
  cal.listTrailEventsBetween.mockReset().mockResolvedValue([])
  setActivePinia(createPinia())
  useTrailsStore().trails = [trail()]
})

describe('nestStatsDelta', () => {
  it('aninha caminhos com ponto, incrementa números e mantém true', () => {
    const inc = (n: number) => ({ inc: n })
    expect(nestStatsDelta({ minutes: 30, done: 1, 'byTrail.t1': 30, 'days.2026-12-11': true }, inc)).toEqual({
      minutes: { inc: 30 }, done: { inc: 1 }, byTrail: { t1: { inc: 30 } }, days: { '2026-12-11': true },
    })
  })
})

describe('sessions store', () => {
  it('finish duas vezes (dois aparelhos) gera um documento e incrementa uma vez', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    vi.setSystemTime(new Date(NOW.getTime() + 30 * 60000))
    const first = await s.finish('completed')
    expect(first).toMatchObject({ status: 'done', minutes: 30, cardIds: ['c1'], cardCount: 1, date: '2026-12-11', instrument: 'canto' })
    s.active = { eventId: 'e1', trailId: 't1', plannedStart: start.getTime(), plannedEnd: end.getTime(), realStart: NOW.getTime() - 60000, extra: false }
    vi.setSystemTime(new Date(NOW.getTime() + 90 * 60000))
    const second = await s.finish('manual')
    expect(second).toEqual(first)
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
    for (const k of ['2026-12', '2026']) {
      expect(stats(k)).toMatchObject({ minutes: 30, done: 1, byTrail: { t1: 30 }, byInstrument: { canto: 30 }, days: { '2026-12-11': true } })
    }
    expect(s.active).toBeNull()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
  })

  it('finish sem sessão ativa é no-op', async () => {
    expect(await useSessionsStore().finish('manual')).toBeNull()
    expect(fakeDb.store.size).toBe(0)
  })

  it('reason diferente de completed vira parcial', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    expect((await s.finish('timeEnded'))?.status).toBe('partial')
  })

  it('persiste a sessão ativa no localStorage e restaura', () => {
    useSessionsStore().start(ev('e1'))
    expect(JSON.parse(localStorage.getItem(ACTIVE_KEY)!).eventId).toBe('e1')
    setActivePinia(createPinia())
    expect(useSessionsStore().active?.eventId).toBe('e1')
  })

  it('finish de sessão extra ajusta o fim real no Google', async () => {
    const e = ev('x1', start, end, true)
    cal.events = [e]
    const s = useSessionsStore()
    s.start(e)
    const realStart = s.active!.realStart
    vi.setSystemTime(new Date(NOW.getTime() + 20 * 60000))
    const rec = await s.finish('completed')
    expect(rec?.status).toBe('extra')
    expect(cal.moveSlot).toHaveBeenCalledWith(e, new Date(realStart), new Date(NOW.getTime() + 20 * 60000), 'one')
  })

  it('extra sem o evento em calendar.events não falha', async () => {
    const s = useSessionsStore()
    s.start(ev('x2', start, end, true))
    await expect(s.finish('manual')).resolves.toBeTruthy()
    expect(cal.moveSlot).not.toHaveBeenCalled()
  })

  it('startExtra usa o id real do evento criado e a estimativa', async () => {
    cal.createSlot.mockResolvedValue(ev('real-id'))
    const s = useSessionsStore()
    await s.startExtra(trail())
    expect(cal.createSlot).toHaveBeenCalledWith(expect.objectContaining({ trailId: 't1', extra: true, end: new Date(NOW.getTime() + 30 * 60000) }))
    expect(s.active).toMatchObject({ eventId: 'real-id', extra: true, trailId: 't1' })
  })

  it('pendingJournal abre sem anotação e não abre se a sessão já tem journalId', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    expect(s.pendingJournal?.id).toBe('e1')
    await s.saveJournal({ sessionId: 'e1', text: 'ok', mood: 3 })
    expect(s.pendingJournal).toBeNull()
    s.active = { eventId: 'e1', trailId: 't1', plannedStart: start.getTime(), plannedEnd: end.getTime(), realStart: NOW.getTime(), extra: false }
    await s.finish('manual')
    expect(s.pendingJournal).toBeNull()
  })

  it('backfillMissed rodado duas vezes grava as perdidas uma vez só', async () => {
    const past = ev('m1', new Date(2026, 11, 8, 9, 0), new Date(2026, 11, 8, 10, 0))
    cal.listTrailEventsBetween.mockResolvedValue([past])
    localStorage.setItem(LAST_OPEN_KEY, String(new Date(2026, 11, 1).getTime()))
    const s = useSessionsStore()
    expect(await s.backfillMissed()).toBe(1)
    localStorage.setItem(LAST_OPEN_KEY, String(new Date(2026, 11, 1).getTime()))
    expect(await s.backfillMissed()).toBe(0)
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
    expect(stats('2026-12')).toMatchObject({ missed: 1, minutes: 0 })
    expect(localStorage.getItem(LAST_OPEN_KEY)).toBe(String(NOW.getTime()))
  })

  it('backfill concorrente por dois aparelhos conta uma vez', async () => {
    cal.listTrailEventsBetween.mockResolvedValue([ev('m1', new Date(2026, 11, 8, 9), new Date(2026, 11, 8, 10))])
    localStorage.setItem(LAST_OPEN_KEY, String(new Date(2026, 11, 1).getTime()))
    const s = useSessionsStore()
    await Promise.all([s.backfillMissed(), s.backfillMissed()])
    expect(stats('2026-12')?.missed).toBe(1)
  })

  it('backfill não registra perdida para sessão já gravada e limita a 90 dias', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    cal.listTrailEventsBetween.mockResolvedValue([ev('e1')])
    localStorage.setItem(LAST_OPEN_KEY, '1')
    await s.backfillMissed()
    expect(stats('2026-12')?.missed ?? 0).toBe(0)
    const [from] = cal.listTrailEventsBetween.mock.calls[0] as unknown as [Date]
    expect(NOW.getTime() - from.getTime()).toBeLessThanOrEqual(90 * 86400000)
  })

  it('primeira abertura só marca a chave', async () => {
    expect(await useSessionsStore().backfillMissed()).toBe(0)
    expect(cal.listTrailEventsBetween).not.toHaveBeenCalled()
    expect(localStorage.getItem(LAST_OPEN_KEY)).toBe(String(NOW.getTime()))
  })

  it('saveJournal editando o humor 4 -> 2 deixa moodSum=2 e moodCount=1', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    const j = await s.saveJournal({ sessionId: 'e1', text: 'a', mood: 4 })
    expect(stats('2026-12')).toMatchObject({ moodSum: 4, moodCount: 1 })
    await s.saveJournal({ sessionId: 'e1', text: 'b', mood: 2, id: j.id })
    for (const k of ['2026-12', '2026']) expect(stats(k)).toMatchObject({ moodSum: 2, moodCount: 1 })
    expect(fakeDb.get('users/u1/sessions/e1')).toMatchObject({ mood: 2, journalId: j.id })
    expect(fakeDb.list('users/u1/journal')).toHaveLength(1)
  })

  it('deleteJournal reverte o humor, limpa a sessão e devolve a entrada', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    const j = await s.saveJournal({ sessionId: 'e1', text: 'a', mood: 5 })
    const back = await s.deleteJournal(j.id)
    expect(back.id).toBe(j.id)
    expect(stats('2026-12')).toMatchObject({ moodSum: 0, moodCount: 0 })
    expect(fakeDb.get('users/u1/sessions/e1')).toMatchObject({ mood: null, journalId: null })
    expect(fakeDb.list('users/u1/journal')).toHaveLength(0)
  })

  it('loadJournal devolve uma página de 50 por data desc com cursor', async () => {
    const s = useSessionsStore()
    for (let i = 0; i < 120; i++) {
      const id = `j${String(i).padStart(3, '0')}`
      await s.saveJournal({ sessionId: null, text: `n${i}`, mood: null, id })
      fakeDb.get(`users/u1/journal/${id}`)!.date = `2026-${String(1 + (i % 12)).padStart(2, '0')}-10`
    }
    const p1 = await s.loadJournal()
    expect(p1.items).toHaveLength(50)
    expect(p1.next).not.toBeNull()
    const p2 = await s.loadJournal(p1.next)
    const p3 = await s.loadJournal(p2.next)
    expect(p3.items).toHaveLength(20)
    expect(p3.next).toBeNull()
    const dates = [...p1.items, ...p2.items, ...p3.items].map((e) => e.date)
    expect(new Set([...p1.items, ...p2.items, ...p3.items].map((e) => e.id)).size).toBe(120)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('backfill sem leitura do Google (null) devolve null e não move a chave de última abertura', async () => {
    cal.listTrailEventsBetween.mockResolvedValue(null)
    localStorage.setItem(LAST_OPEN_KEY, '12345')
    expect(await useSessionsStore().backfillMissed()).toBeNull()
    expect(localStorage.getItem(LAST_OPEN_KEY)).toBe('12345')
  })

  it('backfill sem agenda da trilha ou sem usuário devolve null', async () => {
    localStorage.setItem(LAST_OPEN_KEY, '12345')
    cal.trailCalendarId = null
    expect(await useSessionsStore().backfillMissed()).toBeNull()
    cal.trailCalendarId = 'trail'
    fbAuth.currentUser = null
    expect(await useSessionsStore().backfillMissed()).toBeNull()
    expect(cal.listTrailEventsBetween).not.toHaveBeenCalled()
    expect(localStorage.getItem(LAST_OPEN_KEY)).toBe('12345')
  })

  it('backfill ignora eventos sem trilha', async () => {
    cal.listTrailEventsBetween.mockResolvedValue([{ ...ev('m1', pastStart, pastEnd), trailId: null }, ev('m2', pastStart, pastEnd)])
    localStorage.setItem(LAST_OPEN_KEY, String(new Date(2026, 11, 1).getTime()))
    expect(await useSessionsStore().backfillMissed()).toBe(1)
    expect(fakeDb.get('users/u1/sessions/m1')).toBeUndefined()
    expect(fakeDb.get('users/u1/sessions/m2')).toBeTruthy()
  })

  it('encerrar muito depois do fim planejado grava só até o fim planejado', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    vi.setSystemTime(new Date(2026, 11, 13, 9, 0)) // dois dias depois
    const rec = await s.finish('manual')
    expect(rec).toMatchObject({ realEnd: end.getTime(), minutes: 60, status: 'partial' })
    expect(stats('2026-12')).toMatchObject({ minutes: 60 })
  })

  it('extra encerrado dias depois fica limitado a 3 h e ajusta o evento até o teto', async () => {
    const e = ev('x1', start, end, true)
    cal.events = [e]
    const s = useSessionsStore()
    s.start(e)
    const realStart = s.active!.realStart
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0))
    const rec = await s.finish('manual')
    expect(rec).toMatchObject({ realEnd: realStart + EXTRA_MAX_MS, minutes: 180, status: 'extra' })
    expect(cal.moveSlot).toHaveBeenCalledWith(e, new Date(realStart), new Date(realStart + EXTRA_MAX_MS), 'one')
  })

  it('finishIfExpired encerra por tempo só horário vencido', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    expect(await s.finishIfExpired()).toBeNull()
    expect(s.active).not.toBeNull()
    vi.setSystemTime(new Date(2026, 11, 12, 8, 0))
    expect(await s.finishIfExpired()).toMatchObject({ status: 'partial', realEnd: end.getTime(), minutes: 60 })
    expect(s.active).toBeNull()
    s.start(ev('x1', start, end, true))
    expect(await s.finishIfExpired()).toBeNull()
    expect(s.active?.eventId).toBe('x1')
  })

  it('finishCompleted só encerra a sessão da trilha celebrada', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    expect(await s.finishCompleted('outra')).toBeNull()
    expect(await s.finishCompleted(null)).toBeNull()
    expect(s.active?.eventId).toBe('e1')
    expect(await s.finishCompleted('t1')).toMatchObject({ status: 'done' })
    expect(s.active).toBeNull()
  })

  it('resetForLogout limpa sessão ativa, anotação pendente e última abertura', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    s.pendingJournal = { id: 'z' } as never
    localStorage.setItem(LAST_OPEN_KEY, '123')
    s.resetForLogout()
    expect(s.active).toBeNull()
    expect(s.pendingJournal).toBeNull()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
    expect(localStorage.getItem(LAST_OPEN_KEY)).toBeNull()
  })

  it('sessão real promove a perdida: missed -1, done +1, minutos uma vez; novo finish não muda nada', async () => {
    cal.listTrailEventsBetween.mockResolvedValue([ev('e1', pastStart, pastEnd)])
    localStorage.setItem(LAST_OPEN_KEY, String(new Date(2026, 11, 1).getTime()))
    const s = useSessionsStore()
    await s.backfillMissed()
    expect(stats('2026-12')).toMatchObject({ missed: 1 })
    await s.saveJournal({ sessionId: 'e1', text: 'a', mood: 4 })
    // outro aparelho treinou 10:30–11:00 e só grava agora: o fim fica no fim planejado
    s.active = { eventId: 'e1', trailId: 't1', plannedStart: pastStart.getTime(), plannedEnd: pastEnd.getTime(), realStart: pastStart.getTime() + 30 * 60000, extra: false }
    const rec = await s.finish('completed')
    expect(rec).toMatchObject({ status: 'done', minutes: 30, mood: 4 })
    expect(rec?.journalId).toBeTruthy()
    for (const k of ['2026-12', '2026']) {
      expect(stats(k)).toMatchObject({ missed: 0, done: 1, minutes: 30, byTrail: { t1: 30 }, byInstrument: { canto: 30 }, days: { '2026-12-11': true } })
    }
    s.active = { eventId: 'e1', trailId: 't1', plannedStart: pastStart.getTime(), plannedEnd: pastEnd.getTime(), realStart: pastStart.getTime(), extra: false }
    await s.finish('manual')
    expect(stats('2026-12')).toMatchObject({ missed: 0, done: 1, minutes: 30 })
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
  })

  it('finish que falha guarda o fim real e o motivo; o retry reusa', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    vi.setSystemTime(new Date(NOW.getTime() + 30 * 60000))
    const fs = await import('firebase/firestore')
    const spy = vi.spyOn(fs, 'runTransaction').mockRejectedValueOnce(new Error('rede'))
    await expect(s.finish('completed')).rejects.toThrow('rede')
    expect(JSON.parse(localStorage.getItem(ACTIVE_KEY)!).finishing).toMatchObject({ reason: 'completed' })
    spy.mockRestore()
    vi.setSystemTime(new Date(NOW.getTime() + 300 * 60000))
    const rec = await s.finish('manual')
    expect(rec).toMatchObject({ minutes: 30, status: 'done' })
  })

  it('uma anotação por sessão: salvar com outro id atualiza a existente', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    const a = await s.saveJournal({ sessionId: 'e1', text: 'a', mood: 4 })
    const b = await s.saveJournal({ sessionId: 'e1', text: 'b', mood: 2, id: 'outro' })
    expect(b.id).toBe(a.id)
    expect(fakeDb.list('users/u1/journal')).toHaveLength(1)
    expect(stats('2026-12')).toMatchObject({ moodSum: 2, moodCount: 1 })
  })

  it('mover/apagar entrada que não é a dona da sessão não mexe no humor da sessão', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    const owner = await s.saveJournal({ sessionId: 'e1', text: 'a', mood: 4 })
    // entrada órfã apontando para e1 sem ser a dona
    fakeDb.store.set('users/u1/journal/orf', { id: 'orf', sessionId: 'e1', trailId: null, instrument: null, date: '2026-12-11', text: 'x', mood: 1, createdAt: 1, updatedAt: 1 })
    await s.deleteJournal('orf')
    expect(fakeDb.get('users/u1/sessions/e1')).toMatchObject({ journalId: owner.id, mood: 4 })
    expect(stats('2026-12')).toMatchObject({ moodSum: 4, moodCount: 1 })
    // mover a entrada órfã para outra sessão não reverte a de e1
    fakeDb.store.set('users/u1/journal/orf2', { id: 'orf2', sessionId: 'e1', trailId: null, instrument: null, date: '2026-12-11', text: 'x', mood: 1, createdAt: 1, updatedAt: 1 })
    await s.saveJournal({ sessionId: null, text: 'x', mood: null, id: 'orf2' })
    expect(fakeDb.get('users/u1/sessions/e1')).toMatchObject({ journalId: owner.id, mood: 4 })
    expect(stats('2026-12')).toMatchObject({ moodSum: 4, moodCount: 1 })
  })

  it('sessão já existente não ajusta o fim do evento extra; sem usuário não abre pendingJournal', async () => {
    const e = ev('x1', start, end, true)
    cal.events = [e]
    const s = useSessionsStore()
    s.start(e)
    await s.finish('manual')
    cal.moveSlot.mockClear()
    s.start(e)
    await s.finish('manual')
    expect(cal.moveSlot).not.toHaveBeenCalled()
    fbAuth.currentUser = null
    s.pendingJournal = null
    s.start(ev('e9'))
    await expect(s.finish('manual')).rejects.toThrow('Entre na sua conta para salvar o treino')
    expect(s.pendingJournal).toBeNull()
    expect(s.active).toBeNull()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
  })

  it('sessionsForRange filtra por data', async () => {
    const s = useSessionsStore()
    s.start(ev('e1'))
    await s.finish('manual')
    expect(await s.sessionsForRange('2026-12-01', '2026-12-31')).toHaveLength(1)
    expect(await s.sessionsForRange('2026-11-01', '2026-11-30')).toHaveLength(0)
  })
})
