// @vitest-environment happy-dom
import { useUndo } from '@/composables/useUndo'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AgendaEvent, SessionRecord, StatsDoc, Trail } from '@/types'
import { readOutbox } from '@/lib/outbox'
import { fakeDb } from './__fakes__/firestoreFake'

const fbAuth = vi.hoisted(() => ({ currentUser: { uid: 'u1' } as { uid: string } | null }))
vi.mock('@/lib/firebase', () => ({ auth: fbAuth, db: {} }))
vi.mock('firebase/firestore', async () => (await import('./__fakes__/firestoreFake')).firestoreMock)

const cal = vi.hoisted(() => ({
  tokenState: 'disconnected',
  events: [] as AgendaEvent[],
  trailCalendarId: 'trail' as string | null,
  listTrailEventsBetween: vi.fn(async (..._a: unknown[]): Promise<AgendaEvent[] | null> => []),
}))
vi.mock('./calendar', () => ({ useCalendarStore: () => cal }))

import { ACTIVE_KEY, LAST_OPEN_KEY, MARKS_KEY, nestStatsDelta, useSessionsStore } from './sessions'
import { useTrailsStore } from './trails'
import { useStreakStore } from './streak'

const NOW = new Date(2026, 11, 11, 12, 0)
const pastStart = new Date(2026, 11, 11, 10, 0)
const pastEnd = new Date(2026, 11, 11, 11, 0)
const card = { nodeId: 'n1', cardId: 'c1', name: 'Escala', stage: 'Aquecimento' }
const card2 = { nodeId: 'n1', cardId: 'c3', name: 'Dedos', stage: 'Aquecimento' }

function ev(id: string, s: Date, e: Date, extra = false): AgendaEvent {
  return { id, calendarId: 'trail', title: id, start: s, end: e, color: '#000', trailId: 't1', extra, recurringEventId: null, editable: true }
}
const stats = (k: string) => fakeDb.get(`users/u1/stats/${k}`) as unknown as StatsDoc | undefined
const later = (min: number) => vi.setSystemTime(new Date(Date.now() + min * 60000))

function trail(id = 't1', instrument = 'canto'): Trail {
  return { id, name: id, instrument, origin: 'custom', hidden: false, createdAt: 0, updatedAt: 0, nodes: [] } as unknown as Trail
}

/** Um treino completo de `minutes` minutos. */
async function train(s: ReturnType<typeof useSessionsStore>, minutes = 30) {
  s.start('t1')
  later(minutes)
  return (await s.finish())!
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  fakeDb.clear()
  fbAuth.currentUser = { uid: 'u1' }
  cal.events = []
  cal.trailCalendarId = 'trail'
  cal.listTrailEventsBetween.mockReset().mockResolvedValue([])
  setActivePinia(createPinia())
  useTrailsStore().trails = [trail(), trail('t2', 'piano')]
})

describe('nestStatsDelta', () => {
  it('aninha caminhos com ponto, incrementa números e mantém true', () => {
    const inc = (n: number) => ({ inc: n })
    expect(nestStatsDelta({ minutes: 30, done: 1, 'byTrail.t1': 30, 'days.2026-12-11': true }, inc)).toEqual({
      minutes: { inc: 30 }, done: { inc: 1 }, byTrail: { t1: { inc: 30 } }, days: { '2026-12-11': true },
    })
  })
})

describe('marcados e treino aberto', () => {
  it('marcar sem treino guarda o pendente e pergunta; iniciar leva os pendentes', () => {
    const s = useSessionsStore()
    s.logCard('t1', card)
    expect(s.prompt).toEqual({ kind: 'start', trailId: 't1' })
    s.start('t1')
    expect(s.active!.cards).toEqual([{ ...card, times: 1 }])
    expect(s.pendingCards('t1')).toEqual([])
    expect(s.prompt).toBeNull()
  })

  it('"Agora não" cala a pergunta daquela trilha até o dia virar', () => {
    const s = useSessionsStore()
    s.logCard('t1', card)
    s.declinePrompt()
    s.logCard('t1', card2)
    expect(s.prompt).toBeNull()
    expect(s.pendingCards('t1')).toHaveLength(2)
    vi.setSystemTime(new Date(NOW.getTime() + 86_400_000))
    expect(s.pendingCards('t1')).toEqual([])
    s.logCard('t1', card)
    expect(s.prompt).toEqual({ kind: 'start', trailId: 't1' })
    expect(s.pendingCards('t1')).toHaveLength(1)
  })

  it('card de outra trilha com treino aberto pede a troca e fica fora do treino', () => {
    const s = useSessionsStore()
    s.start('t1')
    s.logCard('t2', card)
    expect(s.active!.cards).toEqual([])
    expect(s.prompt).toEqual({ kind: 'switch', trailId: 't2' })
  })

  it('undoLog desfaz uma vez; unlog tira de tudo', () => {
    const s = useSessionsStore()
    s.start('t1')
    s.logCard('t1', card)
    s.logCard('t1', card)
    s.undoLog('t1', 'c1')
    expect(s.active!.cards).toEqual([{ ...card, times: 1 }])
    s.unlog('t1', 'c1')
    expect(s.active!.cards).toEqual([])
    s.logCard('t2', card2)
    s.unlog('t2', 'c3')
    expect(s.pendingCards('t2')).toEqual([])
  })

  it('o treino aberto sobrevive a recarga', () => {
    useSessionsStore().start('t1')
    const id = useSessionsStore().active!.id
    expect(id).toMatch(/^[0-9a-f]{32}$/)
    setActivePinia(createPinia())
    expect(useSessionsStore().active?.id).toBe(id)
  })

  it('migra a sessão v1 em andamento mantendo o início', () => {
    localStorage.setItem('trilha-musical-active-session:v1', JSON.stringify({ eventId: 'e1', trailId: 't1', plannedStart: 1, plannedEnd: 2, realStart: 12345, extra: false }))
    setActivePinia(createPinia())
    expect(useSessionsStore().active).toMatchObject({ trailId: 't1', realStart: 12345, cards: [] })
    expect(localStorage.getItem('trilha-musical-active-session:v1')).toBeNull()
  })

  it('switchTo encerra o treino aberto e inicia o da outra trilha', async () => {
    const s = useSessionsStore()
    s.start('t1')
    later(10)
    s.logCard('t2', card)
    await s.switchTo('t2')
    expect(s.active).toMatchObject({ trailId: 't2', cards: [{ ...card, times: 1 }] })
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
  })

  it('resetForLogout limpa treino, marcados, pergunta, anotação pendente e última abertura', () => {
    const s = useSessionsStore()
    s.logCard('t1', card)
    s.start('t1')
    s.pendingJournal = { id: 'z' } as never
    localStorage.setItem(LAST_OPEN_KEY, '123')
    s.resetForLogout()
    expect(s.active).toBeNull()
    expect(s.prompt).toBeNull()
    expect(s.pendingJournal).toBeNull()
    for (const k of [ACTIVE_KEY, MARKS_KEY, LAST_OPEN_KEY]) expect(localStorage.getItem(k)).toBeNull()
  })
})

describe('encerrar', () => {
  it('grava o tempo real como "done", com o que foi feito', async () => {
    const s = useSessionsStore()
    s.logCard('t1', card)
    const r = await train(s, 52)
    expect(r).toMatchObject({ status: 'done', minutes: 52, cards: [{ ...card, times: 1 }], cardIds: ['c1'], cardCount: 1, date: '2026-12-11', instrument: 'canto', eventId: null })
    expect(s.active).toBeNull()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
    for (const k of ['2026-12', '2026']) {
      expect(stats(k)).toMatchObject({ minutes: 52, done: 1, byTrail: { t1: 52 }, byInstrument: { canto: 52 }, days: { '2026-12-11': true } })
    }
  })

  it('menos de 1 minuto é descartado', async () => {
    const s = useSessionsStore()
    s.start('t1')
    vi.setSystemTime(new Date(NOW.getTime() + 59_000))
    expect(await s.finish()).toBeNull()
    expect(s.active).toBeNull()
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(0)
  })

  it('menos de 1 min: o marcado volta aos pendentes e dá para continuar', async () => {
    const s = useSessionsStore()
    s.start('t1')
    const a = s.active!
    a.cards.push({ nodeId: 'n', cardId: 'c1', name: 'Escala', stage: 'E', times: 1 })
    vi.setSystemTime(new Date(NOW.getTime() + 30_000))
    await s.finish()
    expect(s.pendingCards('t1').map((c) => c.cardId)).toEqual(['c1'])
    const notice = useUndo()
    expect(notice.current.value?.label).toBe('Continuar treinando')
    notice.runUndo()
    expect(s.active?.id).toBe(a.id)
    expect(s.pendingCards('t1')).toHaveLength(0)
  })

  it('excluir e desfazer devolve o treino e os totais', async () => {
    const s = useSessionsStore()
    s.start('t1')
    later(5)
    const rec = (await s.finish())!
    const restore = await s.deleteTraining(rec.id)
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(0)
    await restore!()
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
    expect(stats('2026-12')).toMatchObject({ done: 1, minutes: 5 })
  })

  it('sem treino aberto é no-op; dois toques gravam um só', async () => {
    const s = useSessionsStore()
    expect(await s.finish()).toBeNull()
    s.start('t1')
    later(5)
    await Promise.all([s.finish(), s.finish()])
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
    expect(stats('2026-12')).toMatchObject({ done: 1, minutes: 5 })
  })

  it('aceita uma hora de término anterior a agora', async () => {
    const s = useSessionsStore()
    s.start('t1')
    later(300)
    expect(await s.finish(NOW.getTime() + 40 * 60000)).toMatchObject({ minutes: 40 })
  })

  it('sem rede, o treino fica na fila, já aparece no app e é gravado uma vez depois', async () => {
    const s = useSessionsStore()
    const fs = await import('firebase/firestore')
    const spy = vi.spyOn(fs, 'runTransaction').mockRejectedValueOnce(new Error('rede'))
    const r = await train(s)
    expect(r.minutes).toBe(30)
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(0)
    expect(await s.sessionsForRange('2026-12-11', '2026-12-11')).toHaveLength(1)
    expect(useUndo().current.value).toMatchObject({ message: 'Sem conexão: o treino ficou guardado no aparelho', label: 'Tentar agora' })
    spy.mockRestore()
    await s.flush()
    await s.flush()
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(1)
    expect(stats('2026-12')).toMatchObject({ done: 1, minutes: 30 })
  })

  it('pendingJournal abre depois de gravar e fecha ao salvar a anotação', async () => {
    const s = useSessionsStore()
    const r = await train(s)
    expect(s.pendingJournal?.id).toBe(r.id)
    await s.saveJournal({ sessionId: r.id, text: 'ok', mood: 3 })
    expect(s.pendingJournal).toBeNull()
  })

  it('sem usuário avisa e não deixa o treino preso', async () => {
    const s = useSessionsStore()
    fbAuth.currentUser = null
    s.start('t1')
    later(5)
    await expect(s.finish()).rejects.toThrow('Entre na sua conta para salvar o treino')
    expect(s.active).toBeNull()
    expect(s.pendingJournal).toBeNull()
  })
})

describe('tempo treinado do dia', () => {
  it('soma os treinos de hoje e acompanha a exclusão, também no registro da ofensiva', async () => {
    const s = useSessionsStore()
    const streak = useStreakStore()
    streak.syncToday(['n1'], null)
    expect(s.todaySeconds).toBeNull()
    await s.refreshDay('2026-12-11')
    expect(s.todaySeconds).toBe(0)
    await train(s, 20)
    later(5)
    const b = await train(s, 15)
    expect(s.todaySeconds).toBe(2100)
    expect(streak.todayRecord!.totalDuration).toBe(2100)
    await s.deleteTraining(b.id)
    expect(s.todaySeconds).toBe(1200)
    expect(streak.todayRecord!.totalDuration).toBe(1200)
  })

  it('sem conta não sabe o total', async () => {
    fbAuth.currentUser = null
    const s = useSessionsStore()
    await s.refreshDay('2026-12-11')
    expect(s.todaySeconds).toBeNull()
  })
})

describe('perdidas', () => {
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
    const r = await train(s)
    const e1 = ev('e1', new Date(2026, 11, 11, 11, 0), new Date(2026, 11, 11, 11, 45))
    fakeDb.get(`users/u1/sessions/${r.id}`)!.eventId = 'e1'
    cal.listTrailEventsBetween.mockResolvedValue([e1, ev('x1', e1.start, e1.end, true)])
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
    const r = await train(s)
    const j = await s.saveJournal({ sessionId: r.id, text: 'a', mood: 4 })
    expect(stats('2026-12')).toMatchObject({ moodSum: 4, moodCount: 1 })
    await s.saveJournal({ sessionId: r.id, text: 'b', mood: 2, id: j.id })
    for (const k of ['2026-12', '2026']) expect(stats(k)).toMatchObject({ moodSum: 2, moodCount: 1 })
    expect(fakeDb.get(`users/u1/sessions/${r.id}`)).toMatchObject({ mood: 2, journalId: j.id })
    expect(fakeDb.list('users/u1/journal')).toHaveLength(1)
  })

  it('deleteJournal reverte o humor, limpa a sessão e devolve a entrada', async () => {
    const s = useSessionsStore()
    const r = await train(s)
    const j = await s.saveJournal({ sessionId: r.id, text: 'a', mood: 5 })
    const back = await s.deleteJournal(j.id)
    expect(back.id).toBe(j.id)
    expect(stats('2026-12')).toMatchObject({ moodSum: 0, moodCount: 0 })
    expect(fakeDb.get(`users/u1/sessions/${r.id}`)).toMatchObject({ mood: null, journalId: null })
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

  it('uma anotação por sessão: salvar com outro id atualiza a existente', async () => {
    const s = useSessionsStore()
    const r = await train(s)
    const a = await s.saveJournal({ sessionId: r.id, text: 'a', mood: 4 })
    const b = await s.saveJournal({ sessionId: r.id, text: 'b', mood: 2, id: 'outro' })
    expect(b.id).toBe(a.id)
    expect(fakeDb.list('users/u1/journal')).toHaveLength(1)
    expect(stats('2026-12')).toMatchObject({ moodSum: 2, moodCount: 1 })
  })

  it('mover/apagar entrada que não é a dona da sessão não mexe no humor da sessão', async () => {
    const s = useSessionsStore()
    const r = await train(s)
    const owner = await s.saveJournal({ sessionId: r.id, text: 'a', mood: 4 })
    // entrada órfã apontando para e1 sem ser a dona
    fakeDb.store.set('users/u1/journal/orf', { id: 'orf', sessionId: r.id, trailId: null, instrument: null, date: '2026-12-11', text: 'x', mood: 1, createdAt: 1, updatedAt: 1 })
    await s.deleteJournal('orf')
    expect(fakeDb.get(`users/u1/sessions/${r.id}`)).toMatchObject({ journalId: owner.id, mood: 4 })
    expect(stats('2026-12')).toMatchObject({ moodSum: 4, moodCount: 1 })
    // mover a entrada órfã para outra sessão não reverte a de e1
    fakeDb.store.set('users/u1/journal/orf2', { id: 'orf2', sessionId: r.id, trailId: null, instrument: null, date: '2026-12-11', text: 'x', mood: 1, createdAt: 1, updatedAt: 1 })
    await s.saveJournal({ sessionId: null, text: 'x', mood: null, id: 'orf2' })
    expect(fakeDb.get(`users/u1/sessions/${r.id}`)).toMatchObject({ journalId: owner.id, mood: 4 })
    expect(stats('2026-12')).toMatchObject({ moodSum: 4, moodCount: 1 })
  })

  it('sessionsForRange filtra por data', async () => {
    const s = useSessionsStore()
    await train(s)
    expect(await s.sessionsForRange('2026-12-01', '2026-12-31')).toHaveLength(1)
    expect(await s.sessionsForRange('2026-11-01', '2026-11-30')).toHaveLength(0)
  })
})

describe('registrar, corrigir e excluir', () => {
  const at = (h: number, m: number, d = 11) => new Date(2026, 11, d, h, m)
  const cards = [{ ...card, times: 2 }]
  const planned = { start: pastStart, end: pastEnd }
  const stored = (id: string) => fakeDb.get(`users/u1/sessions/${id}`) as unknown as SessionRecord | undefined
  const register = (s: ReturnType<typeof useSessionsStore>) =>
    s.registerTraining({ trailId: 't1', eventId: 'e1', start: at(10, 5), end: at(10, 57), cards, planned })

  async function missed(s: ReturnType<typeof useSessionsStore>) {
    localStorage.setItem(LAST_OPEN_KEY, String(at(8, 0).getTime()))
    cal.listTrailEventsBetween.mockResolvedValue([ev('e1', pastStart, pastEnd)])
    await s.backfillMissed()
  }

  it('registrar sobre um horário "Perdido" vira feito com missed -1', async () => {
    const s = useSessionsStore()
    await missed(s)
    expect(stats('2026')).toMatchObject({ missed: 1 })
    const r = await register(s)
    expect(r).toMatchObject({ eventId: 'e1', status: 'done', minutes: 52, cardCount: 1, cardIds: ['c1'] })
    expect(stored('e1')).toBeUndefined()
    expect(stored(r.id)).toMatchObject({ plannedStart: pastStart.getTime(), plannedEnd: pastEnd.getTime() })
    expect(stats('2026')).toMatchObject({ missed: 0, done: 1, minutes: 52 })
  })

  it('registrar hoje consome os marcados da trilha', async () => {
    const s = useSessionsStore()
    s.logCard('t1', card)
    await register(s)
    expect(s.pendingCards('t1')).toEqual([])
    expect(s.prompt).toBeNull()
  })

  it('corrigir de 52 para 30 min ajusta os totais', async () => {
    const s = useSessionsStore()
    const r = await register(s)
    const before = s.revision
    await s.editTraining(r.id, { start: at(10, 5), end: at(10, 35), cards: [] })
    expect(stored(r.id)).toMatchObject({ minutes: 30, cardCount: 0, cardIds: [], realEnd: at(10, 35).getTime() })
    for (const k of ['2026-12', '2026']) expect(stats(k)).toMatchObject({ minutes: 30, done: 1, byTrail: { t1: 30 }, byInstrument: { canto: 30 } })
    expect(s.revision).toBeGreaterThan(before)
  })

  it('excluir zera os minutos, recria o "Perdido" e solta a anotação', async () => {
    const s = useSessionsStore()
    const r = await register(s)
    const note = await s.saveJournal({ sessionId: r.id, text: 'bom', mood: 4 })
    await s.deleteTraining(r.id)
    expect(stored(r.id)).toBeUndefined()
    expect(stored('e1')).toMatchObject({ status: 'missed', minutes: 0, trailId: 't1' })
    expect(stats('2026')).toMatchObject({ minutes: 0, done: 0, missed: 1, moodSum: 0, moodCount: 0 })
    expect(fakeDb.get(`users/u1/journal/${note.id}`)).toMatchObject({ sessionId: null, text: 'bom' })
    expect(s.pendingJournal).toBeNull()
  })

  it('excluir com envio pendente só sai da fila', async () => {
    const s = useSessionsStore()
    const fs = await import('firebase/firestore')
    const spy = vi.spyOn(fs, 'runTransaction').mockRejectedValue(new Error('rede'))
    const r = await train(s)
    await s.deleteTraining(r.id)
    spy.mockRestore()
    expect(readOutbox('u1')).toEqual([])
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(0)
    expect(stats('2026')).toBeUndefined()
  })

  it('23:40–00:20 fica no dia do início com 40 min', async () => {
    vi.setSystemTime(at(1, 0, 14))
    const r = await useSessionsStore().registerTraining({ trailId: 't1', eventId: null, start: at(23, 40, 13), end: at(0, 20, 14), cards: [] })
    expect(r).toMatchObject({ date: '2026-12-13', minutes: 40 })
  })

  it('recusa registrar um treino no futuro', async () => {
    await expect(useSessionsStore().registerTraining({ trailId: 't1', eventId: null, start: at(11, 0), end: at(13, 0), cards: [] }))
      .rejects.toThrow('Não dá para registrar um treino no futuro.')
    expect(fakeDb.list('users/u1/sessions')).toHaveLength(0)
  })
})
