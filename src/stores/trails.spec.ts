// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { CANTO_NODES } from '@/data/trailTemplates'

vi.mock('@/lib/firebase', () => ({ db: {}, auth: { currentUser: null } }))
vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, ...path: string[]) => path.join('/')),
  collection: vi.fn((_db: unknown, ...path: string[]) => path.join('/')),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  setDoc: vi.fn(async () => {}),
  deleteDoc: vi.fn(async () => {}),
}))

const legacy = () => [{
  id: 'aquecimento', title: 'Meu aquecimento', time: '', color: '#ffe500', completed: true,
  exercises: [{ id: 'a', name: 'A', kind: 'video', media: [], timestamps: [], completed: true }],
}]

async function setup() {
  const { useTrailsStore } = await import('./trails')
  return useTrailsStore()
}

describe('trails store', () => {
  afterEach(() => { vi.useRealTimers() })
  beforeEach(async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.clearAllMocks()
    const firebase = await import('@/lib/firebase')
    ;(firebase.auth as { currentUser: unknown }).currentUser = null
  })

  it('migrateLocal converte a rotina antiga em 3 trilhas com canto ativa', async () => {
    localStorage.setItem('trilha-canto-routine', JSON.stringify(legacy()))
    const store = await setup()
    store.migrateLocal()
    expect(store.trails.map(t => t.id).sort()).toEqual(['canto-essencial', 'teoria-musical', 'violao-essencial'])
    expect(store.activeTrail?.id).toBe('canto-essencial')
    expect(store.activeTrail?.nodes).toMatchObject(legacy())
    expect(JSON.parse(localStorage.getItem('trilha-musical-trails:v1')!)).toHaveLength(3)
  })

  it('syncFromCloud migra users/{uid}.routine de forma idempotente', async () => {
    vi.useFakeTimers()
    const firebase = await import('@/lib/firebase')
    const fs = await import('firebase/firestore')
    ;(firebase.auth as { currentUser: unknown }).currentUser = { uid: 'u' }
    vi.mocked(fs.getDoc).mockResolvedValue({ exists: () => true, data: () => ({ routine: legacy(), lastActiveDate: '2000-01-01' }) } as never)
    vi.mocked(fs.getDocs).mockResolvedValueOnce({ empty: true, docs: [] } as never)
    const store = await setup()
    await store.syncFromCloud()
    const trailWrites = () => vi.mocked(fs.setDoc).mock.calls.filter(c => String(c[0]).includes('/trails/'))
    expect(trailWrites().map(c => String(c[0]).split('/').pop()).sort())
      .toEqual(['canto-essencial', 'teoria-musical', 'violao-essencial'])
    expect(store.trails.find(t => t.id === 'canto-essencial')!.nodes[0]!.title).toBe('Meu aquecimento')
    // Dia anterior: o que sobe já vai sem concluídos
    const cantoWrite = trailWrites().find(c => String(c[0]).endsWith('canto-essencial'))![1] as { nodes: { completed: boolean; exercises: { completed: boolean }[] }[] }
    expect(cantoWrite.nodes.every(n => !n.completed && n.exercises.every(e => !e.completed))).toBe(true)
    await vi.runAllTimersAsync()

    const written = trailWrites().map(c => c[1])
    vi.mocked(fs.setDoc).mockClear()
    vi.mocked(fs.getDocs).mockResolvedValueOnce({ empty: false, docs: written.map(d => ({ data: () => d })) } as never)
    await store.syncFromCloud()
    await vi.runAllTimersAsync()
    expect(trailWrites()).toHaveLength(0)
  })

  it('applyLinkedTrail seleciona instrumento e trilha, reexibe a oculta; id desconhecido não muda nada', async () => {
    const store = await setup()
    store.hide('violao-essencial', true)
    expect(store.applyLinkedTrail('violao-essencial')).toBe(true)
    expect(store.activeTrail!.id).toBe('violao-essencial')
    expect(store.activeInstrument).toBe('violao')
    expect(store.activeTrail!.hidden).toBe(false)
    expect(store.applyLinkedTrail('nao-existe')).toBe(false)
    expect(store.activeTrail!.id).toBe('violao-essencial')
  })

  it('a trilha do link vence o instrumento que veio da nuvem, uma vez só', async () => {
    vi.useFakeTimers()
    const firebase = await import('@/lib/firebase')
    const fs = await import('firebase/firestore')
    const { setLinkedTrail, peekLinkedTrail } = await import('@/lib/trailLink')
    ;(firebase.auth as { currentUser: unknown }).currentUser = { uid: 'u' }
    vi.mocked(fs.getDoc).mockResolvedValue({ exists: () => true, data: () => ({ activeInstrument: 'canto', lastTrailByInstrument: { canto: 'canto-essencial' } }) } as never)
    vi.mocked(fs.getDocs).mockResolvedValue({ empty: true, docs: [] } as never)
    const store = await setup()
    setLinkedTrail('violao-essencial')
    await store.syncFromCloud()
    expect(store.activeTrail!.id).toBe('violao-essencial')
    expect(peekLinkedTrail()).toBeNull()
  })

  it('syncFromCloud preserva e sobe trilhas manuais locais ausentes da nuvem', async () => {
    const firebase = await import('@/lib/firebase')
    const fs = await import('firebase/firestore')
    const { createTrail, createDefaultTrail } = await import('@/lib/trails')
    const store = await setup()
    const mine = createTrail({ name: 'Offline', instrument: 'violao', origin: 'manual' })
    store.add(mine)
    ;(firebase.auth as { currentUser: unknown }).currentUser = { uid: 'u' }
    const remote = (['canto-essencial', 'violao-essencial', 'teoria-musical'] as const).map(k => createDefaultTrail(k))
    vi.mocked(fs.getDoc).mockResolvedValue({ exists: () => true, data: () => ({}) } as never)
    vi.mocked(fs.getDocs).mockResolvedValueOnce({ empty: false, docs: remote.map(d => ({ data: () => d })) } as never)
    await store.syncFromCloud()
    expect(store.trails.some(t => t.id === mine.id)).toBe(true)
    expect(vi.mocked(fs.setDoc).mock.calls.some(c => String(c[0]).endsWith(`/trails/${mine.id}`))).toBe(true)
  })

  it('setInstrument lembra a última trilha de cada instrumento', async () => {
    const store = await setup()
    store.migrateLocal()
    store.setInstrument('violao')
    expect(store.activeTrail?.id).toBe('violao-essencial')
    const { createTrail } = await import('@/lib/trails')
    const mine = createTrail({ name: 'Minha', instrument: 'violao', origin: 'manual' })
    store.add(mine)
    store.activate(mine.id)
    store.setInstrument('canto')
    expect(store.activeTrail?.id).toBe('canto-essencial')
    store.setInstrument('violao')
    expect(store.activeTrail?.id).toBe(mine.id)
  })

  it('sem trilha visível do instrumento, activeTrail é null e routine.nodes é []', async () => {
    const store = await setup()
    store.migrateLocal()
    for (const t of store.visibleByInstrument('violao')) store.hide(t.id, true)
    store.setInstrument('violao')
    expect(store.activeTrail).toBeNull()
    const { useRoutineStore } = await import('./routine')
    expect(useRoutineStore().nodes).toEqual([])
  })

  it('remove: padrão lança; manual some e é retornada', async () => {
    const store = await setup()
    store.migrateLocal()
    expect(() => store.remove('canto-essencial')).toThrow()
    const { createTrail } = await import('@/lib/trails')
    const mine = createTrail({ name: 'Minha', instrument: 'canto', origin: 'manual' })
    store.add(mine)
    expect(store.remove(mine.id).id).toBe(mine.id)
    expect(store.trails.some(t => t.id === mine.id)).toBe(false)
  })

  it('restore volta ao template e retorna os nós anteriores', async () => {
    localStorage.setItem('trilha-canto-routine', JSON.stringify(legacy()))
    const store = await setup()
    store.migrateLocal()
    const prev = store.restore('canto-essencial')
    expect(prev).toMatchObject(legacy())
    expect(store.activeTrail!.nodes.map(n => n.id)).toEqual(CANTO_NODES.map(n => n.id))
  })

  it('resetDaily zera concluídos de todas as trilhas', async () => {
    const store = await setup()
    store.migrateLocal()
    for (const t of store.trails) for (const n of t.nodes) { n.completed = true; for (const e of n.exercises) e.completed = true }
    store.resetAllCompletion()
    expect(store.trails.every(t => t.nodes.every(n => !n.completed && n.exercises.every(e => !e.completed)))).toBe(true)
  })

  it('sync: card arquivado vira item na nuvem antes de a trilha subir sem ele', async () => {
    const firebase = await import('@/lib/firebase')
    const fs = await import('firebase/firestore')
    ;(firebase.auth as { currentUser: unknown }).currentUser = { uid: 'u' }
    const node = { ...legacy()[0]!, exercises: [{ id: 'velho', name: 'Velho', completed: false, archived: true, media: [] }] }
    const trail = { id: 'canto-essencial', name: 'C', instrument: 'canto', origin: 'default', hidden: false, nodes: [node], createdAt: 1, updatedAt: 1 }
    vi.mocked(fs.getDoc).mockResolvedValue({ exists: () => true, data: () => ({}) } as never)
    vi.mocked(fs.getDocs).mockResolvedValueOnce({ empty: false, docs: [{ data: () => trail }] } as never)
    const store = await setup()
    await store.syncFromCloud()
    const paths = vi.mocked(fs.setDoc).mock.calls.map(c => String(c[0]))
    expect(paths.indexOf('users/u/items/it-velho')).toBeGreaterThanOrEqual(0)
    expect(paths.indexOf('users/u/items/it-velho')).toBeLessThan(paths.indexOf('users/u/trails/canto-essencial'))
    expect(store.library.map(i => i.name)).toContain('Velho')
  })
})
