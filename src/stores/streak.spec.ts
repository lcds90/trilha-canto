// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const fb = vi.hoisted(() => ({
  auth: { currentUser: null as null | { uid: string } },
  getDoc: vi.fn(),
  setDoc: vi.fn(),
}))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: fb.auth }))
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: fb.getDoc, setDoc: fb.setDoc }))

describe('streak — ofensiva com etapas concluídas', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    fb.auth.currentUser = null
    fb.getDoc.mockReset()
    fb.setDoc.mockReset()
  })

  it('1 etapa concluída já conta a ofensiva do dia', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.syncToday(['respiracao'], 600)
    expect(s.currentStreak).toBe(1)
    expect(s.todayRecord?.completedNodes).toEqual(['respiracao'])
  })

  it('nenhuma etapa concluída não registra o dia', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.syncToday([], 600)
    expect(s.currentStreak).toBe(0)
    expect(s.todayRecord).toBeUndefined()
  })

  it('novas etapas atualizam o registro do dia sem duplicar', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.syncToday(['respiracao'], 600)
    s.syncToday(['respiracao', 'aquecimento'], 600)
    expect(s.history).toHaveLength(1)
    expect(s.todayRecord?.completedNodes).toEqual(['respiracao', 'aquecimento'])
  })
})

describe('streak — sync com a nuvem ao logar', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    fb.auth.currentUser = null
    fb.getDoc.mockReset()
    fb.setDoc.mockReset()
  })

  it('preserva o dia registrado localmente antes do login e sobe para a nuvem', async () => {
    const { getLocalDayISO } = await import('@/lib/date')
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.syncToday(['respiracao'], 600) // antes do login: só local
    await new Promise(r => setTimeout(r, 0)) // deixa o saveToCloud (sem usuário) terminar
    const today = getLocalDayISO()

    fb.auth.currentUser = { uid: 'u1' }
    fb.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ streak: [{ date: '2026-01-01', completedNodes: ['x'], totalDuration: 1 }] }),
    })
    await s.syncFromCloud()

    expect(s.history.map(d => d.date)).toEqual(['2026-01-01', today])
    expect(fb.setDoc).toHaveBeenCalledTimes(1)
    expect(fb.setDoc.mock.calls[0]![1].streak.map((d: { date: string }) => d.date)).toEqual(['2026-01-01', today])
  })

  it('nuvem com tudo que há localmente: só adota, sem regravar', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    fb.auth.currentUser = { uid: 'u1' }
    fb.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ streak: [{ date: '2026-01-01', completedNodes: ['x'], totalDuration: 1 }] }),
    })
    await s.syncFromCloud()
    expect(s.history.map(d => d.date)).toEqual(['2026-01-01'])
    expect(fb.setDoc).not.toHaveBeenCalled()
  })
})

describe('streak — detalhe dos cards', () => {
  it('mantém os cards só nos últimos 90 dias', async () => {
    const { pruneCards } = await import('./streak')
    const h = [
      { date: '2026-09-05', completedNodes: ['a'], totalDuration: 60, cards: { a: ['velho'] } },
      { date: '2026-09-07', completedNodes: ['a'], totalDuration: 60, cards: { a: ['recente'] } },
    ]
    pruneCards(h, '2026-12-05')
    expect(h[0]).not.toHaveProperty('cards')
    expect(h[0]!.completedNodes).toEqual(['a'])
    expect(h[1]!.cards).toEqual({ a: ['recente'] })
  })
})

describe('streak — estatística do afinador', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    fb.auth.currentUser = { uid: 'u1' }
    fb.setDoc.mockReset()
    vi.useFakeTimers()
  })

  it('acumula notas e rodadas do dia sem contar a ofensiva', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.addTunerStats({ notes: 3 })
    s.addTunerStats({ notes: 2, rounds: 1 })
    expect(s.tunerToday).toEqual({ notes: 5, rounds: 1 })
    expect(s.currentStreak).toBe(0)
    expect(s.history).toEqual([])
  })

  it('grava na nuvem em lote: uma escrita só com o dia, após a pausa', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    for (let i = 0; i < 10; i++) s.addTunerStats({ notes: 1 })
    expect(fb.setDoc).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fb.setDoc).toHaveBeenCalledTimes(1)
    const payload = fb.setDoc.mock.calls[0]![1] as { tunerStats: Record<string, unknown>; streak?: unknown }
    expect(Object.values(payload.tunerStats)).toEqual([{ notes: 10, rounds: 0 }])
    expect(payload.streak).toBeUndefined()
    vi.useRealTimers()
  })
})

describe('streak — notas acertadas e com dificuldade', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    fb.auth.currentUser = null
  })

  it('conta acertos e erros por nota e ordena os destaques', async () => {
    const { useStreakStore, noteHighlights } = await import('./streak')
    const s = useStreakStore()
    s.addTunerStats({ hit: 'C3' })
    s.addTunerStats({ hit: 'C3' })
    s.addTunerStats({ hit: 'E3' })
    s.addTunerStats({ miss: 'G3' })
    s.addTunerStats({ miss: 'G3' })
    s.addTunerStats({ miss: 'E3' })
    expect(s.tunerToday?.byNote).toEqual({ C3: { h: 2, m: 0 }, E3: { h: 1, m: 1 }, G3: { h: 0, m: 2 } })
    const hl = noteHighlights(s.tunerToday!.byNote!)
    expect(hl.best[0]).toBe('C3')
    expect(hl.hard[0]).toBe('G3')
  })

  it('histórico legado mantém ofensiva atual e recorde', async () => {
    const d = (n: number) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toLocaleDateString('sv') }
    localStorage.setItem('trilha-canto-streak', JSON.stringify([10, 9, 8, 5, 2, 1, 0].map(n => ({ date: d(n), completedNodes: ['a'], totalDuration: 1 }))))
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    expect(s.currentStreak).toBe(3)
    expect(s.longestStreak).toBe(3)
  })

  it('syncToday repetido une os instrumentos do dia', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.syncToday(['t/a'], 1, undefined, ['canto'])
    s.syncToday(['t/a'], 1, undefined, ['violao'])
    expect(s.todayRecord?.instruments).toEqual(['canto', 'violao'])
  })
})

describe('streak — tempo real treinado', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    fb.auth.currentUser = null
  })

  it('sem o total ainda, mantém o tempo gravado (0 num dia novo) e marca como real', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.syncToday(['respiracao'], null)
    expect(s.todayRecord).toMatchObject({ totalDuration: 0, real: true })
    s.syncToday(['respiracao'], 2100)
    s.syncToday(['respiracao', 'aquecimento'], null)
    expect(s.todayRecord).toMatchObject({ totalDuration: 2100, completedNodes: ['respiracao', 'aquecimento'] })
  })

  it('setDayDuration corrige um dia já registrado e não cria dia', async () => {
    const { useStreakStore } = await import('./streak')
    const s = useStreakStore()
    s.setDayDuration('2026-01-01', 600)
    expect(s.history).toHaveLength(0)
    s.syncToday(['respiracao'], 999)
    s.setDayDuration(s.todayRecord!.date, 900)
    expect(s.todayRecord).toMatchObject({ totalDuration: 900, real: true })
  })
})
