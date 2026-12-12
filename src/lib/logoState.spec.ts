import { describe, expect, it } from 'vitest'
import type { AgendaEvent, Trail } from '@/types'
import type { ActiveSession } from '@/stores/sessions'
import { APPROACH_MS, BASE_LOGO_STATE, frontIcon, resolveLogoState } from './logoState'

const D = (h: number, m = 0, day = 11) => new Date(2026, 11, day, h, m)
const trails = [{ id: 't-vio', instrument: 'violao' }, { id: 't-pia', instrument: 'piano' }, { id: 't-x', instrument: 'canto' }] as unknown as Trail[]
const hm = (s: string, day = 11) => { const [h, m] = s.split(':').map(Number); return D(h!, m, day) }
function ev(trailId: string, s: string, e: string, day = 11): AgendaEvent {
  return { id: `${trailId}-${s}-${day}`, calendarId: 'trail', title: trailId, start: hm(s, day), end: hm(e, day), color: '', trailId, extra: false, recurringEventId: null, editable: true }
}
const act = (trailId: string, s: string, e: string): ActiveSession =>
  ({ eventId: 'a', trailId, plannedStart: hm(s).getTime(), plannedEnd: hm(e).getTime(), realStart: hm(s).getTime(), extra: false })
const run = (active: ActiveSession | null, events: AgendaEvent[], now: Date) => resolveLogoState({ active, events, trails, now })

describe('resolveLogoState', () => {
  it('sem nada: 🎶', () => expect(run(null, [], D(10))).toEqual(BASE_LOGO_STATE))

  it('sessão ativa', () => {
    const s = run(act('t-vio', '18:00', '19:00'), [], hm('18:10'))
    expect(s).toMatchObject({ current: 'violao', incoming: null, label: 'Agora: Violão' })
  })

  it('próximo horário de hoje', () => {
    const s = run(null, [ev('t-pia', '19:00', '20:00')], hm('15:00'))
    expect(s).toMatchObject({ current: 'piano', label: 'Hoje às 19h: Piano' })
  })

  it('horário de amanhã não conta (RF2)', () => {
    expect(run(null, [ev('t-pia', '09:00', '10:00', 12)], hm('22:00'))).toEqual(BASE_LOGO_STATE)
  })

  it('trilha desconhecida: 🎶 sem rótulo, sem erro (RF3)', () => {
    expect(run(null, [ev('apagada', '19:00', '20:00')], hm('15:00'))).toMatchObject({ current: 'base', label: null })
  })

  it('treino sem trilha', () => {
    expect(run(act('', '18:00', '19:00'), [], hm('18:10')).current).toBe('base')
  })

  it('sessão vencida não prende o ícone (RF4)', () => {
    const s = run(act('t-vio', '18:00', '19:00'), [ev('t-pia', '20:00', '21:00')], hm('19:20'))
    expect(s).toMatchObject({ current: 'piano', label: 'Hoje às 20h: Piano' })
  })

  describe('sobreposição', () => {
    const a = act('t-vio', '18:00', '19:00')
    const b = ev('t-pia', '18:45', '19:45')
    it('antes da janela', () => expect(run(a, [b], hm('18:30')).incoming).toBeNull())
    it('meio da janela', () => {
      const s = run(a, [b], hm('18:40'))
      expect(s).toMatchObject({ incoming: 'piano', progress: 0.5, label: 'Agora: Violão · 18:45: Piano' })
      expect(frontIcon(s)).toBe('piano')
    })
    it('depois do início', () => {
      const s = run(a, [b], hm('18:50'))
      expect(s).toMatchObject({ progress: 1, label: 'Agora: Piano · Violão até 19h' })
      expect(frontIcon(s)).toBe('piano')
    })
    it('fim do atual', () => expect(run(a, [b], hm('19:00'))).toMatchObject({ current: 'piano', incoming: null }))
    it('sem sobreposição', () => expect(run(a, [ev('t-pia', '19:10', '20:00')], hm('18:55')).incoming).toBeNull())
    it('três sobrepostos: vale o de início mais cedo', () => {
      expect(run(a, [ev('t-x', '18:50', '19:30'), b], hm('18:50')).incoming).toBe('piano')
    })
    it('progress cresce linear na janela', () => {
      expect(run(a, [b], new Date(hm('18:45').getTime() - APPROACH_MS / 4)).progress).toBeCloseTo(0.75)
    })
  })
})
