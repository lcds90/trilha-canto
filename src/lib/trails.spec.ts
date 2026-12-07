import { describe, it, expect } from 'vitest'
import { createDefaultTrail, cloneTrail, restoreDefault, migrateLegacy, pickActiveTrail, createTrail } from './trails'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'

const ids = (t: { nodes: { id: string; exercises: { id: string }[] }[] }) =>
  t.nodes.flatMap(n => [n.id, ...n.exercises.map(e => e.id)])

describe('trails', () => {
  it('createDefaultTrail clona o template', () => {
    const t = createDefaultTrail('violao-essencial')
    expect(t.id).toBe('violao-essencial')
    expect(t.instrument).toBe('violao')
    expect(t.origin).toBe('default')
    t.nodes[0]!.title = 'X'
    expect(TRAIL_TEMPLATES['violao-essencial'].nodes[0]!.title).toBe('Aquecimento de dedos')
  })
  it('cloneTrail regenera ids', () => {
    const o = createDefaultTrail('canto-essencial')
    o.nodes[0]!.exercises[0]!.completed = true
    const c = cloneTrail(o)
    const old = new Set(ids(o))
    expect(ids(c).some(i => old.has(i))).toBe(false)
    expect(c.defaultKey).toBeUndefined()
    expect(c.origin).toBe('manual')
    expect(c.name).toBe('Canto Essencial (cópia)')
    expect(c.nodes.every(n => !n.completed && n.exercises.every(e => !e.completed))).toBe(true)
  })
  it('migrateLegacy', () => {
    const routine = [{ id: 'a', title: 'A', time: '', color: '#ffe500', exercises: [], completed: false }]
    const r = migrateLegacy(routine, [])
    expect(r).toHaveLength(3)
    expect(r.find(t => t.id === 'canto-essencial')!.nodes).toEqual(routine)
    expect(migrateLegacy(null, [createDefaultTrail('canto-essencial')]).map(t => t.id))
      .toEqual(['violao-essencial', 'teoria-musical'])
    expect(migrateLegacy(routine, r)).toEqual([])
  })
  it('pickActiveTrail', () => {
    const a = createTrail({ name: 'a', instrument: 'canto', origin: 'manual' }, 1)
    const b = createTrail({ name: 'b', instrument: 'canto', origin: 'manual' }, 2)
    a.hidden = true
    expect(pickActiveTrail([a, b], 'canto', { canto: a.id })).toBe(b)
    expect(pickActiveTrail([a, b], 'canto', { canto: b.id })).toBe(b)
    b.hidden = true
    expect(pickActiveTrail([a, b], 'canto', {})).toBeNull()
  })
  it('restoreDefault exige defaultKey', () => {
    const t = createTrail({ name: 'a', instrument: 'canto', origin: 'manual' })
    expect(() => restoreDefault(t)).toThrow()
    const d = createDefaultTrail('teoria-musical')
    d.nodes = []
    expect(restoreDefault(d).nodes).toHaveLength(4)
  })
})
