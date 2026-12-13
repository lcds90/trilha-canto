// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { AgendaEvent, Exercise, RoadmapNode, Trail } from '@/types'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'
import { normalizeNodes } from './nodeMigrations'
import { addSong, guessInstrument, isLinked, repertoireStage, songsFor, toggleSong } from './repertoire'

const card = (id: string, extra: Partial<Exercise> = {}): Exercise => ({ id, name: id, completed: false, ...extra })
const node = (id: string, title: string, exercises: Exercise[]): RoadmapNode => ({ id, title, time: '', color: '', exercises, completed: false })
const trail = (nodes: RoadmapNode[]) => ({ id: 't', name: 'T', instrument: 'canto', nodes }) as unknown as Trail
const ev = (id: string, series: string | null = null) => ({ id, recurringEventId: series, title: id }) as AgendaEvent

describe('etapa Repertório', () => {
  it('canto e violão têm a etapa nas trilhas padrão', () => {
    for (const key of ['canto-essencial', 'violao-essencial'] as const) {
      expect(repertoireStage(trail(TRAIL_TEMPLATES[key].nodes))?.title).toBe('Repertório')
    }
  })

  it('trilha já salva com "Aplicação na Música" passa a se chamar Repertório', () => {
    const [n] = normalizeNodes([node('pratica', 'Aplicação na Música', [])])
    expect(n!.title).toBe('Repertório')
  })

  it('não troca o nome que a pessoa deu à etapa', () => {
    const [n] = normalizeNodes([node('pratica', 'Minhas músicas', [])])
    expect(n!.title).toBe('Minhas músicas')
  })
})

describe('músicas do evento', () => {
  const nodes = () => [node('pratica', 'Repertório', [card('a'), card('b', { archived: true })])]

  it('vincular numa aula vale para a série toda', () => {
    const next = toggleSong(nodes(), 'pratica', 'a', ev('aula-1', 'serie'))
    expect(isLinked(next[0]!.exercises[0]!, ev('aula-2', 'serie'))).toBe(true)
    expect(isLinked(next[0]!.exercises[0]!, ev('outra'))).toBe(false)
  })

  it('tocar de novo desvincula', () => {
    const once = toggleSong(nodes(), 'pratica', 'a', ev('x'))
    const twice = toggleSong(once, 'pratica', 'a', ev('x'))
    expect(isLinked(twice[0]!.exercises[0]!, ev('x'))).toBe(false)
  })

  it('música nova entra como card da etapa, já vinculada e com o link', () => {
    const next = addSong(nodes(), 'pratica', { name: '  Wave ', link: 'https://youtu.be/dQw4w9WgXcQ' }, ev('x'))
    const added = next[0]!.exercises.at(-1)!
    expect(added.name).toBe('Wave')
    expect(added.media).toMatchObject([{ type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }])
    expect(isLinked(added, ev('x'))).toBe(true)
  })

  it('arquivada só aparece se já estiver vinculada ao evento', () => {
    expect(songsFor(nodes()[0]!, ev('x')).map((c) => c.id)).toEqual(['a'])
    const linked = toggleSong(nodes(), 'pratica', 'b', ev('x'))
    expect(songsFor(linked[0]!, ev('x')).map((c) => c.id)).toEqual(['a', 'b'])
  })
})

describe('instrumento sugerido pelo título', () => {
  it.each([['🎸 Curso de Violão', 'violao'], ['Aula de canto', 'canto'], ['Técnica vocal', 'canto'], ['Curso de Violão'.normalize('NFD'), 'violao'], ['Dentista', null]])('%s', (title, expected) => {
    expect(guessInstrument(title)).toBe(expected)
  })
})
