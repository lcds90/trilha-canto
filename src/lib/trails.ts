import type { DefaultTrailKey, Instrument, LibraryItem, RoadmapNode, Trail } from '@/types'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'

/** Trilhas padrão criadas automaticamente na migração; as demais ficam como oferta opcional. */
export const SEEDED_KEYS: DefaultTrailKey[] = ['canto-essencial', 'violao-essencial', 'teoria-musical']

function rand(): string {
  return Math.random().toString(36).slice(2, 8)
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

export function createDefaultTrail(key: DefaultTrailKey, now = Date.now()): Trail {
  const tpl = TRAIL_TEMPLATES[key]
  return {
    id: key, name: tpl.name, instrument: tpl.instrument, origin: 'default', defaultKey: key,
    hidden: false, nodes: clone(tpl.nodes), createdAt: now, updatedAt: now,
  }
}

export function createTrail(
  input: { name: string; instrument: Instrument; origin: 'manual' | 'ai'; nodes?: RoadmapNode[]; aiPrompt?: string },
  now = Date.now(),
): Trail {
  const t: Trail = {
    id: `trail-${now}-${rand()}`, name: input.name, instrument: input.instrument, origin: input.origin,
    hidden: false, nodes: clone(input.nodes ?? []), createdAt: now, updatedAt: now,
  }
  if (input.aiPrompt !== undefined) t.aiPrompt = input.aiPrompt
  return t
}

export function cloneTrail(t: Trail, now = Date.now()): Trail {
  const nodes = clone(t.nodes).map((n, ni) => {
    const nid = `${n.id}-${now.toString(36)}${rand()}${ni}`
    return {
      ...n, id: nid, completed: false,
      exercises: n.exercises.map((e, ei) => ({
        ...e, id: `${nid}-ex${ei}-${rand()}`, completed: false,
        media: e.media?.map((m, mi) => ({ ...m, id: `${nid}-m${ei}-${mi}-${rand()}` })),
        timestamps: e.timestamps?.map((s, si) => ({ ...s, id: `${nid}-t${ei}-${si}-${rand()}` })),
      })),
    }
  })
  return {
    id: `trail-${now}-${rand()}`, name: `${t.name} (cópia)`, instrument: t.instrument, origin: 'manual',
    hidden: false, nodes, createdAt: now, updatedAt: now,
    ...(t.aiPrompt !== undefined ? { aiPrompt: t.aiPrompt } : {}),
  }
}

export function restoreDefault(t: Trail): Trail {
  if (!t.defaultKey) throw new Error('Trilha sem defaultKey não pode ser restaurada')
  return { ...t, nodes: clone(TRAIL_TEMPLATES[t.defaultKey].nodes), updatedAt: Date.now() }
}

export function migrateLegacy(legacyRoutine: RoadmapNode[] | null, existing: Trail[], now = Date.now()): Trail[] {
  const have = new Set(existing.map(t => t.id))
  const out: Trail[] = []
  for (const key of SEEDED_KEYS) {
    if (have.has(key)) continue
    const t = createDefaultTrail(key, now)
    if (key === 'canto-essencial' && legacyRoutine) t.nodes = clone(legacyRoutine)
    out.push(t)
  }
  return out
}

/** Trilhas padrão que o usuário ainda não tem. */
export function availableDefaultTrails(existing: Trail[]): DefaultTrailKey[] {
  const have = new Set(existing.map(t => t.id))
  return (Object.keys(TRAIL_TEMPLATES) as DefaultTrailKey[]).filter(k => !have.has(k))
}

export function pickActiveTrail(
  trails: Trail[], instrument: Instrument, lastByInstrument: Partial<Record<Instrument, string>>,
): Trail | null {
  const visible = trails.filter(t => t.instrument === instrument && !t.hidden)
  const last = visible.find(t => t.id === lastByInstrument[instrument])
  return last ?? visible[0] ?? null
}

type CloudStep = { notes: string[] }

/** O Firestore recusa lista dentro de lista: cada passo (acorde) do teclado vai como objeto. */
function packMidi(e: { midi?: { steps?: unknown } }): void {
  const steps = e.midi?.steps as string[][] | undefined
  if (e.midi && steps) e.midi.steps = steps.map((notes) => ({ notes }))
}

function unpackMidi(e: { midi?: { steps?: unknown } }): void {
  const steps = e.midi?.steps as (CloudStep | string[])[] | undefined
  if (e.midi && steps) e.midi.steps = steps.map((s) => (Array.isArray(s) ? s : s.notes))
}

export function toCloudTrail(t: Trail): Record<string, unknown> {
  const out = clone(t)
  for (const n of out.nodes) for (const e of n.exercises) packMidi(e)
  return out as unknown as Record<string, unknown>
}

export function fromCloudTrail(data: unknown): Trail {
  const t = clone(data) as Trail
  for (const n of t.nodes ?? []) for (const e of n.exercises ?? []) unpackMidi(e)
  return t
}

export function toCloudItem(it: LibraryItem): Record<string, unknown> {
  const out = clone(it)
  packMidi(out)
  return out as unknown as Record<string, unknown>
}

export function fromCloudItem(data: unknown): LibraryItem {
  const it = clone(data) as LibraryItem
  unpackMidi(it)
  return it
}
