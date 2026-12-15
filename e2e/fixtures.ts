import { test as base, expect } from '@playwright/test'
import type { FakeCalendarSeed } from '../src/lib/fakeCalendar'

/** Usuário falso para pular a tela de login (lido em src/stores/auth.ts). */
export const E2E_USER = { uid: 'e2e', email: 'e2e@teste.local', displayName: 'Teste E2E', photoURL: null }

/** Calendário falso em memória (lido em src/main.ts); `null` = sem semente (Agenda real). */
export type CalendarSeed = FakeCalendarSeed | null

export const test = base.extend<{ calendar: CalendarSeed; startedToday: boolean }>({
  calendar: [null, { option: true }],
  /** `true`: algo já começou hoje, então o Foco abre no palco e não no painel de trilhas. */
  startedToday: [true, { option: true }],
  page: async ({ page, calendar, startedToday }, use) => {
    if (startedToday) {
      await page.addInitScript(() => {
        const d = new Date()
        const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')
        localStorage.setItem('trilha-musical-started-day:v1', day)
      })
    }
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

/** Recua o início do treino aberto (o relógio do teste não anda sozinho) e recarrega. */
export async function backdateTraining(page: import('@playwright/test').Page, minutes: number) {
  await page.evaluate((m) => {
    const key = 'trilha-musical-active-session:v2'
    const a = JSON.parse(localStorage.getItem(key)!)
    a.realStart -= m * 60000
    localStorage.setItem(key, JSON.stringify(a))
  }, minutes)
  await page.reload()
}
