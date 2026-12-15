/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from 'vitest'
import {
  createCalendarApi,
  toGoogleEvent,
  fromGoogleEvent,
  CalendarOfflineError,
  CalendarApiError,
} from './calendarApi'
import { CalendarAuthError } from './googleAuth'
import type { AgendaEvent } from '@/types'

type Call = {
  url: string
  method: string
  body: Record<string, any>
  headers: Record<string, string>
}

function fake(responses: (Response | Error | object)[]) {
  const calls: Call[] = []
  const fn = (async (url: string, init: RequestInit = {}) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      body: init.body ? JSON.parse(init.body as string) : undefined,
      headers: init.headers as Record<string, string>,
    })
    const r = responses.shift()
    if (r instanceof Error) throw r
    if (r instanceof Response) return r
    return new Response(JSON.stringify(r ?? {}), { status: 200 })
  }) as unknown as typeof fetch
  return { calls, fn }
}

const api = (f: typeof fetch) => createCalendarApi(async () => 'tok', f)

describe('calendarApi', () => {
  it('toGoogleEvent gera propriedades, lembrete e recorrência', () => {
    const g = toGoogleEvent({
      trailId: 'canto-essencial',
      title: 'Canto',
      start: new Date('2026-12-14T10:00:00Z'),
      end: new Date('2026-12-14T11:00:00Z'),
      rrule: 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
    }) as any
    expect(g.extendedProperties.private).toEqual({ app: 'trilha', trailId: 'canto-essencial' })
    expect(g.reminders).toEqual({
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 10 }],
    })
    expect(g.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'])
  })

  it('fromGoogleEvent: sem propriedades e dia inteiro', () => {
    const e = fromGoogleEvent(
      { id: 'a', start: { date: '2026-12-16' }, end: { date: '2026-12-17' } },
      'trail',
      '#fff',
      'trail',
    )
    expect(e.trailId).toBeNull()
    expect(e.editable).toBe(false)
    expect(e.start).toEqual(new Date(2026, 11, 16))
    const x = fromGoogleEvent(
      {
        id: 'b',
        start: { dateTime: '2026-12-16T10:00:00Z' },
        end: { dateTime: '2026-12-16T11:00:00Z' },
        extendedProperties: { private: { kind: 'extra' } },
      },
      'trail',
      '#fff',
      'trail',
    )
    expect(x.extra).toBe(true)
    expect(x.editable).toBe(true)
  })

  it('updateSlot following: PATCH no mestre com UNTIL e POST do novo', async () => {
    const f = fake([
      {
        id: 'm',
        recurrence: ['RRULE:FREQ=WEEKLY;COUNT=10;BYDAY=MO,WE', 'EXDATE:20261201T100000Z'],
      },
      {},
      { id: 'n' },
    ])
    const ev: AgendaEvent = {
      id: 'm_20261216T100000Z',
      calendarId: 'c',
      title: 'Canto',
      start: new Date('2026-12-16T10:00:00Z'),
      end: new Date('2026-12-16T11:00:00Z'),
      color: '#fff',
      trailId: 't',
      extra: false,
      recurringEventId: 'm',
      editable: true,
    }
    await api(f.fn).updateSlot('c', ev, { title: 'Novo' }, 'following')
    const writes = f.calls.filter((c) => c.method !== 'GET')
    expect(writes).toHaveLength(2)
    expect(writes[0]!.method).toBe('PATCH')
    expect(writes[0]!.headers['Content-Type']).toBe('application/json')
    expect(writes[0]!.headers.Authorization).toBe('Bearer tok')
    expect(writes[0]!.body.recurrence).toEqual([
      'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261216T095959Z',
      'EXDATE:20261201T100000Z',
    ])
    expect(writes[1]!.method).toBe('POST')
    expect(writes[1]!.body.start.dateTime).toBe('2026-12-16T10:00:00.000Z')
    expect(writes[1]!.body.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'])
    expect(writes[1]!.body.summary).toBe('Novo')
  })

  it('updateSlot following com trilha e horário juntos: exatamente 1 PATCH e 1 POST', async () => {
    const f = fake([{ id: 'm', recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'] }, {}, { id: 'n' }])
    const ev: AgendaEvent = {
      id: 'm_20261216T100000Z', calendarId: 'c', title: 'Canto', start: new Date('2026-12-16T10:00:00Z'),
      end: new Date('2026-12-16T11:00:00Z'), color: '#fff', trailId: 't', extra: false, recurringEventId: 'm', editable: true,
    }
    await api(f.fn).updateSlot('c', ev, {
      trailId: 't2', title: 'Violão', start: new Date('2026-12-16T12:00:00Z'), end: new Date('2026-12-16T13:00:00Z'),
    }, 'following')
    const writes = f.calls.filter((c) => c.method !== 'GET')
    expect(writes.map((w) => w.method)).toEqual(['PATCH', 'POST'])
    expect(writes[1]!.body.summary).toBe('Violão')
    expect(writes[1]!.body.start.dateTime).toBe('2026-12-16T12:00:00.000Z')
  })

  it('updateSlot following leva a descrição para a série nova', async () => {
    const f = fake([{ id: 'm', recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'] }, {}, { id: 'n' }])
    const ev: AgendaEvent = {
      id: 'm_20261216T100000Z', calendarId: 'c', title: 'Canto', start: new Date('2026-12-16T10:00:00Z'), description: 'Levar metrônomo',
      end: new Date('2026-12-16T11:00:00Z'), color: '#fff', trailId: 't', extra: false, recurringEventId: 'm', editable: true,
    }
    await api(f.fn).updateSlot('c', ev, { title: 'Novo' }, 'following')
    expect(f.calls.filter((c) => c.method === 'POST')[0]!.body.description).toBe('Levar metrônomo')
  })

  it('401 vira CalendarAuthError; rede vira CalendarOfflineError; 500 vira CalendarApiError', async () => {
    await expect(
      api(fake([new Response('', { status: 401 })]).fn).listCalendars(),
    ).rejects.toBeInstanceOf(CalendarAuthError)
    await expect(api(fake([new TypeError('x')]).fn).listCalendars()).rejects.toBeInstanceOf(
      CalendarOfflineError,
    )
    await expect(
      api(fake([new Response('', { status: 500 })]).fn).listCalendars(),
    ).rejects.toMatchObject({ status: 500 })
    expect(new CalendarApiError(404).status).toBe(404)
  })

  it('ensureTrailCalendar cria quando o id conhecido não está na lista', async () => {
    const f = fake([{ items: [{ id: 'outro', summary: 'x' }] }, { id: 'novo' }])
    expect(await api(f.fn).ensureTrailCalendar('x')).toBe('novo')
    expect(f.calls[1]!.method).toBe('POST')
    expect(f.calls[1]!.body.summary).toBe('Trilha Musical')
  })

  it('ensureTrailCalendar reaproveita a agenda Trilha Musical existente em vez de criar outra', async () => {
    const f = fake([{ items: [{ id: 'outro', summary: 'x' }, { id: 'trilha-velha', summary: 'Trilha Musical' }] }])
    expect(await api(f.fn).ensureTrailCalendar(null)).toBe('trilha-velha')
    expect(f.calls).toHaveLength(1)
    expect(f.calls[0]!.method).toBe('GET')
  })

  it('listEvents segue nextPageToken mantendo os parâmetros', async () => {
    const f = fake([
      {
        items: [
          {
            id: '1',
            start: { dateTime: '2026-12-16T10:00:00Z' },
            end: { dateTime: '2026-12-16T11:00:00Z' },
          },
        ],
        nextPageToken: 'p2',
      },
      {
        items: [
          {
            id: '2',
            start: { dateTime: '2026-12-17T10:00:00Z' },
            end: { dateTime: '2026-12-17T11:00:00Z' },
          },
        ],
      },
    ])
    const r = await api(f.fn).listEvents('c', new Date('2026-12-10'), new Date('2026-12-20'), 'c')
    expect(r.map((e) => e.id)).toEqual(['1', '2'])
    for (const c of f.calls) {
      expect(c.url).toContain('singleEvents=true')
      expect(c.url).toContain('orderBy=startTime')
    }
    expect(f.calls[1]!.url).toContain('pageToken=p2')
  })

  describe('deleteSlot e bordas do following', () => {
    const mk = (start: string): AgendaEvent => ({
      id: 'm_x',
      calendarId: 'c',
      title: 'Canto',
      start: new Date(start),
      end: new Date(new Date(start).getTime() + 3600_000),
      color: '#fff',
      trailId: 't',
      extra: false,
      recurringEventId: 'm',
      editable: true,
    })
    const master = (rec: string[]) => ({
      id: 'm',
      start: { dateTime: '2026-12-14T10:00:00Z' },
      recurrence: rec,
    })

    it('one: DELETE na instância', async () => {
      const f = fake([{}])
      await api(f.fn).deleteSlot('c', mk('2026-12-16T10:00:00Z'), 'one')
      expect(f.calls).toHaveLength(1)
      expect(f.calls[0]!.method).toBe('DELETE')
      expect(f.calls[0]!.url).toContain('/events/m_x')
    })

    it('following: GET do mestre e PATCH com UNTIL, sem POST nem DELETE', async () => {
      const f = fake([master(['RRULE:FREQ=WEEKLY']), {}])
      await api(f.fn).deleteSlot('c', mk('2026-12-16T10:00:00Z'), 'following')
      expect(f.calls.map((c) => c.method)).toEqual(['GET', 'PATCH'])
      expect(f.calls[1]!.body.recurrence).toEqual(['RRULE:FREQ=WEEKLY;UNTIL=20261216T095959Z'])
    })

    it('following na primeira ocorrência: update faz um PATCH no mestre', async () => {
      const f = fake([master(['RRULE:FREQ=WEEKLY']), {}])
      await api(f.fn).updateSlot(
        'c',
        mk('2026-12-14T10:00:00Z'),
        { title: 'Novo', rrule: 'FREQ=DAILY' },
        'following',
      )
      expect(f.calls.map((c) => c.method)).toEqual(['GET', 'PATCH'])
      expect(f.calls[1]!.url).toContain('/events/m')
      expect(f.calls[1]!.body.summary).toBe('Novo')
      expect(f.calls[1]!.body.recurrence).toEqual(['RRULE:FREQ=DAILY'])
    })

    it('following na primeira ocorrência: delete apaga o mestre', async () => {
      const f = fake([master(['RRULE:FREQ=WEEKLY']), {}])
      await api(f.fn).deleteSlot('c', mk('2026-12-14T10:00:00Z'), 'following')
      expect(f.calls.map((c) => c.method)).toEqual(['GET', 'DELETE'])
      expect(f.calls[1]!.url.endsWith('/events/m')).toBe(true)
    })

    it('mestre sem RRULE: cai para a instância', async () => {
      const f = fake([master(['EXDATE:20261201T100000Z']), {}])
      await api(f.fn).updateSlot('c', mk('2026-12-16T10:00:00Z'), { title: 'X' }, 'following')
      expect(f.calls.map((c) => c.method)).toEqual(['GET', 'PATCH'])
      expect(f.calls[1]!.url).toContain('/events/m_x')
      const g = fake([master([]), {}])
      await api(g.fn).deleteSlot('c', mk('2026-12-16T10:00:00Z'), 'following')
      expect(g.calls.map((c) => c.method)).toEqual(['GET', 'DELETE'])
      expect(g.calls[1]!.url).toContain('/events/m_x')
    })
  })
})

describe('calendarApi: registro de treino', () => {
  const input = { id: 'abc123', trailId: 't1', title: 'Piano', start: new Date('2026-12-14T20:00:00Z'), end: new Date('2026-12-14T21:00:00Z'), description: 'oi' }

  it('toGoogleEvent leva id próprio e descrição', () => {
    const g = toGoogleEvent(input) as any
    expect(g.id).toBe('abc123')
    expect(g.description).toBe('oi')
  })

  it('updateSlot envia a descrição', async () => {
    const { calls, fn } = fake([{}])
    const ev = { id: 'e1', recurringEventId: null } as AgendaEvent
    await api(fn).updateSlot('trail', ev, { description: 'x' }, 'one')
    expect(calls[0]).toMatchObject({ method: 'PATCH', body: { description: 'x' } })
  })

  it('getEvent devolve null para evento que não existe mais', async () => {
    for (const r of [new Response('', { status: 404 }), new Response('', { status: 410 }), { id: 'e1', status: 'cancelled' }]) {
      const { fn } = fake([r])
      expect(await api(fn).getEvent('trail', 'e1')).toBeNull()
    }
    const { fn } = fake([{ id: 'e1', summary: 'Piano', start: { dateTime: '2026-12-14T20:00:00Z' }, end: { dateTime: '2026-12-14T21:00:00Z' } }])
    expect(await api(fn).getEvent('trail', 'e1')).toMatchObject({ id: 'e1', title: 'Piano', editable: true })
  })

  it('createSlot repetido (409) devolve o evento que já existe', async () => {
    const { calls, fn } = fake([new Response('', { status: 409 }), { id: 'abc123', summary: 'Piano', start: { dateTime: '2026-12-14T20:00:00Z' }, end: { dateTime: '2026-12-14T21:00:00Z' } }])
    expect(await api(fn).createSlot('trail', input)).toMatchObject({ id: 'abc123' })
    expect(calls[1]).toMatchObject({ method: 'GET' })
    expect(calls[1]!.url).toContain('/events/abc123')
  })
})
