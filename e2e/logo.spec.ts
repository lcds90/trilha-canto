import { test, expect, type CalendarSeed } from './fixtures'

const MIN = 60000
function seedWith(startMin: number, endMin: number): CalendarSeed {
  const now = Date.now()
  return {
    trailCalendarId: 'trail',
    calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
    events: [{
      id: 'slot1', calendarId: 'trail', title: 'Violão', color: '#8b5cf6', trailId: 'violao-essencial', extra: false,
      recurringEventId: null, editable: true,
      start: new Date(now + startMin * MIN), end: new Date(now + endMin * MIN),
    }],
  }
}
const faviconHref = (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.querySelector('link[rel="icon"][type="image/svg+xml"]')!.getAttribute('href'))

// Relógio fixo às 15:00: o teste não depende da hora em que roda (perto da meia-noite o "próximo" seria amanhã)
const FIXED = new Date(2026, 11, 11, 15, 0)

test.describe('próximo horário de hoje', () => {
  test.use({
    calendar: {
      trailCalendarId: 'trail',
      calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
      events: [{
        id: 'slot1', calendarId: 'trail', title: 'Violão', color: '#8b5cf6', trailId: 'violao-essencial', extra: false,
        recurringEventId: null, editable: true,
        start: new Date(2026, 11, 11, 15, 30), end: new Date(2026, 11, 11, 16, 30),
      }],
    },
  })

  test('logo e favicon mostram o instrumento do próximo horário', async ({ page }) => {
    await page.clock.setFixedTime(FIXED)
    await page.goto('/agenda')
    await expect(page.locator('.brand')).toHaveAttribute('aria-label', 'Hoje às 15:30: Violão')
    await expect(page.locator('.brand .fig-current')).toHaveAttribute('data-icon', 'violao')
    await expect.poll(() => faviconHref(page)).toMatch(/^data:image\/svg\+xml/)
  })
})

test.describe('horário em andamento', () => {
  test.use({ calendar: seedWith(-10, 20) })

  test('o rótulo vira "Agora"', async ({ page }) => {
    await page.goto('/foco')
    await expect(page.locator('.brand')).toHaveAttribute('aria-label', 'Agora: Violão')
  })
})

test.describe('sem horário', () => {
  test('o logo é o 🎶 e não tem rótulo', async ({ page }) => {
    await page.goto('/agenda')
    await expect(page.locator('.brand .fig-current')).toHaveAttribute('data-icon', 'base')
    await expect(page.locator('.brand')).not.toHaveAttribute('aria-label', /.+/)
  })
})
