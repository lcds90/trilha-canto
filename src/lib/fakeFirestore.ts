/**
 * Firestore falso em memória (E2E): só o subconjunto que `stores/sessions.ts` usa.
 * Carregado por import dinâmico em dev ou com VITE_E2E=true quando há `window.__E2E_USER__`.
 */
type Data = Record<string, unknown>
interface Ref { path: string }
interface Inc { __inc: number }

const isInc = (v: unknown): v is Inc => typeof v === 'object' && v !== null && '__inc' in v
const isPlain = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v) && !isInc(v)

function merge(base: Data, patch: Data): Data {
  const out: Data = { ...base }
  for (const [k, v] of Object.entries(patch)) {
    if (isInc(v)) out[k] = ((out[k] as number) ?? 0) + v.__inc
    else if (isPlain(v)) out[k] = merge(isPlain(out[k]) ? (out[k] as Data) : {}, v)
    else out[k] = v
  }
  return out
}
function resolve(patch: Data): Data { return merge({}, patch) }

export function createFakeFs() {
  const store = new Map<string, Data>()
  const snap = (ref: Ref) => {
    const d = store.get(ref.path)
    return { id: ref.path.split('/').pop()!, exists: () => d !== undefined, data: () => (d ? structuredClone(d) : undefined) }
  }
  const tx = {
    get: async (ref: Ref) => snap(ref),
    set: (ref: Ref, data: Data, opts?: { merge?: boolean }) => {
      store.set(ref.path, opts?.merge ? merge(store.get(ref.path) ?? {}, data) : resolve(data))
    },
    delete: (ref: Ref) => { store.delete(ref.path) },
  }
  type Constraint = { kind: 'where'; f: string; op: string; v: unknown } | { kind: 'order'; f: string; dir: string } | { kind: 'limit'; n: number } | { kind: 'after'; s: { data: () => Data | undefined } }
  return {
    db: {} as never,
    uid: 'e2e',
    fs: {
      doc: (_db: unknown, ...seg: string[]) => ({ path: seg.join('/') }),
      collection: (_db: unknown, ...seg: string[]) => ({ path: seg.join('/') }),
      getDoc: async (ref: Ref) => snap(ref),
      runTransaction: async (_db: unknown, fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
      increment: (n: number): Inc => ({ __inc: n }),
      where: (f: string, op: string, v: unknown): Constraint => ({ kind: 'where', f, op, v }),
      orderBy: (f: string, dir = 'asc'): Constraint => ({ kind: 'order', f, dir }),
      limit: (n: number): Constraint => ({ kind: 'limit', n }),
      startAfter: (s: { data: () => Data | undefined }): Constraint => ({ kind: 'after', s }),
      query: (c: Ref, ...cs: Constraint[]) => ({ ...c, cs }),
      getDocs: async (q: Ref & { cs?: Constraint[] }) => {
        const prefix = q.path + '/'
        let rows = [...store.entries()].filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map(([, d]) => d)
        let order: { f: string; dir: string } | null = null
        for (const c of q.cs ?? []) {
          if (c.kind === 'where') {
            rows = rows.filter((d) => {
              const x = d[c.f] as string
              return c.op === '>=' ? x >= (c.v as string) : c.op === '<=' ? x <= (c.v as string) : c.op === '==' ? x === c.v : true
            })
          } else if (c.kind === 'order') order = c
        }
        if (order) {
          const o = order
          rows.sort((a, b) => ((a[o.f] as string) < (b[o.f] as string) ? -1 : (a[o.f] as string) > (b[o.f] as string) ? 1 : 0) * (o.dir === 'desc' ? -1 : 1))
        }
        for (const c of q.cs ?? []) {
          if (c.kind === 'after') {
            const id = (c.s.data() as Data).id
            rows = rows.slice(rows.findIndex((d) => d.id === id) + 1)
          }
        }
        for (const c of q.cs ?? []) if (c.kind === 'limit') rows = rows.slice(0, c.n)
        return { docs: rows.map((d) => ({ id: d.id as string, data: () => structuredClone(d) })) }
      },
    },
  }
}
