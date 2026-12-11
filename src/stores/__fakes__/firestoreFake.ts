/**
 * Firestore em memória para testes das stores.
 * Uso: `vi.mock('firebase/firestore', async () => (await import('./__fakes__/firestoreFake')).firestoreMock)`
 * e `vi.mock('@/lib/firebase', ...)`. Zere com `fakeDb.clear()` no beforeEach.
 */
type Data = Record<string, unknown>
interface Inc { __inc: number }
const isInc = (v: unknown): v is Inc => typeof v === 'object' && v !== null && '__inc' in v
const isPlain = (v: unknown): v is Data =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !isInc(v) && !(v instanceof Date)

const store = new Map<string, Data>()
export const fakeDb = {
  store,
  clear: () => store.clear(),
  get: (path: string) => store.get(path),
  /** Documentos de uma coleção (prefixo) como { id, data }. */
  list: (collPath: string) =>
    [...store.entries()]
      .filter(([k]) => k.startsWith(collPath + '/') && !k.slice(collPath.length + 1).includes('/'))
      .map(([k, v]) => ({ id: k.slice(collPath.length + 1), data: v })),
}

function resolve(existing: unknown, v: unknown, merge: boolean): unknown {
  if (isInc(v)) return (typeof existing === 'number' ? existing : 0) + v.__inc
  if (isPlain(v)) {
    const base = merge && isPlain(existing) ? existing : {}
    const out: Data = { ...base }
    for (const [k, x] of Object.entries(v)) out[k] = resolve(base[k], x, merge)
    return out
  }
  return v
}

function applySet(path: string, data: Data, merge: boolean): void {
  const cur = store.get(path)
  store.set(path, resolve(merge ? cur ?? {} : {}, data, merge) as Data)
}

function applyUpdate(path: string, data: Data): void {
  const cur = store.get(path)
  if (!cur) throw new Error(`No document to update: ${path}`)
  const next = structuredClone(cur)
  for (const [k, v] of Object.entries(data)) {
    const parts = k.split('.')
    let o = next as Data
    for (const p of parts.slice(0, -1)) o = (o[p] = isPlain(o[p]) ? o[p] : {}) as Data
    const last = parts[parts.length - 1]!
    o[last] = resolve(o[last], v, true)
  }
  store.set(path, next)
}

interface Ref { path: string; id: string }
const doc = (_db: unknown, ...segs: string[]): Ref => ({ path: segs.join('/'), id: segs[segs.length - 1]! })
const collection = (_db: unknown, ...segs: string[]) => ({ path: segs.join('/') })
const where = (field: string, op: string, value: unknown) => ({ t: 'where' as const, field, op, value })
const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc') => ({ t: 'orderBy' as const, field, dir })
const limit = (n: number) => ({ t: 'limit' as const, n })
const startAfter = (snap: { data: () => Data }) => ({ t: 'startAfter' as const, snap })
type Constraint = ReturnType<typeof where | typeof orderBy | typeof limit | typeof startAfter>
const query = (coll: { path: string }, ...cs: Constraint[]) => ({ coll, cs })

const snap = (path: string) => {
  const d = store.get(path)
  return {
    id: path.split('/').pop()!,
    ref: { path, id: path.split('/').pop()! },
    exists: () => d !== undefined,
    data: () => (d === undefined ? undefined : structuredClone(d)) as Data,
  }
}

async function getDoc(ref: Ref) { return snap(ref.path) }

async function getDocs(q: { coll: { path: string }; cs: Constraint[] }) {
  let rows = fakeDb.list(q.coll.path).map((r) => ({ id: r.id, data: r.data }))
  const cs = q.cs as Array<ReturnType<typeof where> | ReturnType<typeof orderBy> | ReturnType<typeof limit> | ReturnType<typeof startAfter>>
  for (const c of cs) {
    if (c.t !== 'where') continue
    rows = rows.filter((r) => {
      const v = r.data[c.field] as never
      const t = c.value as never
      switch (c.op) {
        case '==': return v === t
        case '>=': return v >= t
        case '<=': return v <= t
        case '>': return v > t
        case '<': return v < t
        default: throw new Error(`op ${c.op} não suportado no fake`)
      }
    })
  }
  const ob = cs.find((c) => c.t === 'orderBy') as ReturnType<typeof orderBy> | undefined
  if (ob) {
    const sgn = ob.dir === 'desc' ? -1 : 1
    rows.sort((a, b) => {
      const x = a.data[ob.field] as never, y = b.data[ob.field] as never
      return (x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1) * sgn
    })
  }
  const sa = cs.find((c) => c.t === 'startAfter') as ReturnType<typeof startAfter> | undefined
  if (sa) {
    const last = sa.snap as unknown as { id: string }
    const idx = rows.findIndex((r) => r.id === last.id)
    rows = rows.slice(idx + 1)
  }
  const lim = cs.find((c) => c.t === 'limit') as ReturnType<typeof limit> | undefined
  if (lim) rows = rows.slice(0, lim.n)
  const docs = rows.map((r) => snap(`${q.coll.path}/${r.id}`))
  return { docs, empty: docs.length === 0, size: docs.length, forEach: (f: (d: unknown) => void) => docs.forEach(f) }
}

async function setDoc(ref: Ref, data: Data, opts?: { merge?: boolean }) { applySet(ref.path, data, !!opts?.merge) }

let txQueue: Promise<unknown> = Promise.resolve()

/**
 * Transação com escritas em buffer aplicadas no commit. Transações são serializadas, o que
 * reproduz o resultado do retry por contenção do Firestore real (isolamento serializável).
 */
function runTransaction<T>(_db: unknown, fn: (tx: unknown) => Promise<T>): Promise<T> {
  const run = txQueue.then(() => runOne(fn))
  txQueue = run.catch(() => {})
  return run
}

async function runOne<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
  const writes: Array<() => void> = []
  const tx = {
    get: async (ref: Ref) => snap(ref.path),
    set: (ref: Ref, data: Data, opts?: { merge?: boolean }) => { writes.push(() => applySet(ref.path, data, !!opts?.merge)) },
    update: (ref: Ref, data: Data) => { writes.push(() => applyUpdate(ref.path, data)) },
    delete: (ref: Ref) => { writes.push(() => { store.delete(ref.path) }) },
  }
  const out = await fn(tx)
  for (const w of writes) w()
  return out
}

async function deleteDoc(ref: Ref) { store.delete(ref.path) }
const increment = (n: number): Inc => ({ __inc: n })
const serverTimestamp = () => Date.now()

export const firestoreMock = {
  doc, collection, query, where, orderBy, limit, startAfter,
  getDoc, getDocs, setDoc, deleteDoc, runTransaction, increment, serverTimestamp,
}
