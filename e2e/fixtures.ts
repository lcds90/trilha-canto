import { test as base, expect } from '@playwright/test'
import type { FakeCalendarSeed } from '../src/lib/fakeCalendar'

/** Usuário falso para pular a tela de login (lido em src/stores/auth.ts). */
export const E2E_USER = { uid: 'e2e', email: 'e2e@teste.local', displayName: 'Teste E2E', photoURL: null }

/** Calendário falso em memória (lido em src/main.ts); `null` = sem semente (Agenda real). */
export type CalendarSeed = FakeCalendarSeed | null

export const test = base.extend<{ calendar: CalendarSeed }>({
  calendar: [null, { option: true }],
  page: async ({ page, calendar }, use) => {
    await page.addInitScript(user => {
      ;(window as unknown as { __E2E_USER__: unknown }).__E2E_USER__ = user
    }, E2E_USER)
    if (calendar) {
      await page.addInitScript(seed => {
        ;(window as unknown as { __E2E_CALENDAR__: unknown }).__E2E_CALENDAR__ = seed
      }, calendar)
    }
    await use(page)
  },
})

export { expect }
