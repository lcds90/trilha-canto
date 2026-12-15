import { describe, expect, it } from 'vitest'
import type { AgendaEvent, SessionRecord } from '@/types'
import { addCard, appBlock, eventIdOf, pickSlot, removeCard, timeAfter, undoCard, validateTimes, withAppBlock } from './training'

const at = (h: number, m: number) => new Date(2026, 11, 14, h, m)
const card = { nodeId: 'n1', cardId: 'c1', name: 'Escala de Dó', stage: 'Aquecimento e rotina' }
const link = 'https://app.test/?trilha=t1'

function ev(id: string, trailId: string, start: Date, extra = false): AgendaEvent {
  return { id, calendarId: 'trail', title: id, start, end: new Date(+start + 3600_000), color: '#000', trailId, extra, recurringEventId: null, editable: true }
}
const events = [ev('p09', 'piano', at(9, 0)), ev('p17', 'piano', at(17, 0)), ev('c1730', 'canto', at(17, 30)), ev('x', 'piano', at(17, 20), true)]
const rec = (over: Partial<SessionRecord>): SessionRecord => ({
  id: 'r', date: '2026-12-14', trailId: 'piano', instrument: 'piano', plannedStart: 0, plannedEnd: 0,
  realStart: 0, realEnd: 0, status: 'done', minutes: 1, cardCount: 0, cardIds: [], mood: null, journalId: null, ...over,
})

describe('cards do registro', () => {
  it('addCard soma vezes; undoCard desfaz uma; no zero sai da lista', () => {
    const two = addCard(addCard([], card), card)
    expect(two).toEqual([{ ...card, times: 2 }])
    expect(undoCard(two, 'c1')).toEqual([{ ...card, times: 1 }])
    expect(undoCard(undoCard(two, 'c1'), 'c1')).toEqual([])
    expect(removeCard(two, 'c1')).toEqual([])
  })
})

describe('pickSlot', () => {
  it('mesma trilha, mesmo dia local, ainda livre, o início mais próximo', () => {
    expect(pickSlot(events, [], 'piano', at(17, 28))!.id).toBe('p17')
    expect(pickSlot(events, [rec({ eventId: 'p17' })], 'piano', at(17, 28))!.id).toBe('p09')
    expect(pickSlot(events, [rec({ id: 'p17', eventId: undefined, status: 'missed' })], 'piano', at(17, 28))!.id).toBe('p17')
    expect(pickSlot(events, [], 'violao', at(17, 28))).toBeNull()
    expect(pickSlot(events, [], 'piano', new Date(2026, 11, 15, 17, 0))).toBeNull()
  })

  it('eventIdOf: registro antigo usa o próprio id', () => {
    expect(eventIdOf(rec({ id: 'e1' }))).toBe('e1')
    expect(eventIdOf(rec({ id: 'r1', eventId: null }))).toBeNull()
  })
})

describe('bloco da descrição', () => {
  it('appBlock: link sempre; treino por etapa, com ×n', () => {
    expect(appBlock({ trailName: 'Piano Essencial', link })).toBe(`— Trilha Musical —\nAbrir Piano Essencial: ${link}\n— fim —`)
    expect(appBlock({ trailName: 'Piano Essencial', link, training: { realStart: +at(17, 28), realEnd: +at(18, 20), minutes: 52, cards: [
      { ...card, times: 1 }, { nodeId: 'n1', cardId: 'c2', name: 'Aquecimento dos dedos', stage: 'Aquecimento e rotina', times: 2 },
    ] } })).toBe(`— Trilha Musical —\nAbrir Piano Essencial: ${link}\n17:28 – 18:20 · 52 min treinados\nAquecimento e rotina\n✓ Escala de Dó\n✓ Aquecimento dos dedos ×2\n— fim —`)
  })

  it('withAppBlock preserva o texto do usuário e substitui só o bloco, mesmo em HTML', () => {
    const a = withAppBlock('Levar metrônomo', '— Trilha Musical —\nA\n— fim —')
    expect(a).toBe('Levar metrônomo\n\n— Trilha Musical —\nA\n— fim —')
    expect(withAppBlock(a, '— Trilha Musical —\nB\n— fim —')).toBe('Levar metrônomo\n\n— Trilha Musical —\nB\n— fim —')
    const html = withAppBlock('x<br><br>— Trilha Musical —<br><a href="u">u</a><br>— fim —', '— Trilha Musical —\nB\n— fim —')
    expect(html).toBe('x<br><br>— Trilha Musical —<br>B<br>— fim —')
    expect(withAppBlock(a, null)).toBe('Levar metrônomo')
    expect(withAppBlock(undefined, null)).toBe('')
  })
})

describe('validateTimes', () => {
  it('rejeita fim antes do início, menos de 1 minuto e futuro; aceita a virada do dia', () => {
    expect(validateTimes(at(18, 0), at(17, 0), at(20, 0))).toBe('O fim precisa ser depois do início.')
    expect(validateTimes(at(18, 0), new Date(+at(18, 0) + 30_000), at(20, 0))).toBe('O treino precisa ter pelo menos 1 minuto.')
    expect(validateTimes(at(19, 0), at(21, 0), at(20, 0))).toBe('Não dá para registrar um treino no futuro.')
    expect(validateTimes(new Date(2026, 11, 13, 23, 40), new Date(2026, 11, 14, 0, 20), at(9, 0))).toBeNull()
  })
})

describe('timeAfter', () => {
  it('hora menor que a do início é do dia seguinte', () => {
    const start = new Date(2026, 11, 13, 23, 40, 30)
    expect(timeAfter(start, '00:20')).toEqual(new Date(2026, 11, 14, 0, 20))
    expect(timeAfter(start, '23:50')).toEqual(new Date(2026, 11, 13, 23, 50))
    expect(timeAfter(start, '23:40')).toEqual(new Date(2026, 11, 13, 23, 40))
  })
})
