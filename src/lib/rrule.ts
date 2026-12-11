/** Dias da semana do RRULE (RFC 5545), na ordem Seg..Dom. */
export type RruleDay = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU'
export const RRULE_DAYS: readonly RruleDay[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']

export interface RruleInput {
  kind: 'none' | 'weekly' | 'daily'
  days?: RruleDay[]
}

/** Monta a regra de repetição (sem o prefixo `RRULE:`); `none` não repete. */
export function buildRrule(input: RruleInput): string | undefined {
  if (input.kind === 'daily') return 'FREQ=DAILY'
  if (input.kind === 'weekly') {
    const days = RRULE_DAYS.filter((d) => input.days?.includes(d))
    return days.length ? `FREQ=WEEKLY;BYDAY=${days.join(',')}` : 'FREQ=WEEKLY'
  }
  return undefined
}

/** Inverso de `buildRrule`; aceita o prefixo `RRULE:` e ignora UNTIL/COUNT/INTERVAL. */
export function parseRrule(rule: string): RruleInput {
  const parts = Object.fromEntries(
    rule.replace(/^RRULE:/, '').split(';').filter(Boolean).map((p) => p.split('=') as [string, string]),
  )
  if (parts.FREQ === 'DAILY') return { kind: 'daily' }
  if (parts.FREQ === 'WEEKLY') {
    const days = (parts.BYDAY ?? '').split(',').filter((d): d is RruleDay => (RRULE_DAYS as readonly string[]).includes(d))
    return { kind: 'weekly', days }
  }
  return { kind: 'none' }
}
