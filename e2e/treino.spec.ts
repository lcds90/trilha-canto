import { test, expect, backdateTraining, type CalendarSeed } from './fixtures'

const MIN = 60000
/** Hoje no horário pedido: o teste não depende da hora em que roda. */
const todayAt = (h: number, m: number) => new Date(new Date().setHours(h, m, 0, 0))

// 00:13: o horário começou ontem, e o registro fica no dia do início
for (const [quando, now] of [['de dia', todayAt(15, 0)], ['atravessando a meia-noite', todayAt(0, 13)]] as const) {
  test.describe(quando, () => {
    const seed: CalendarSeed = {
      trailCalendarId: 'trail',
      calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
      events: [{
        id: 'slot1', calendarId: 'trail', title: 'Aula de canto', color: '#8b5cf6', trailId: 'canto-essencial', extra: false,
        recurringEventId: null, editable: true, start: new Date(now.getTime() - 60 * MIN), end: new Date(now.getTime() + 20 * MIN),
      }],
    }
    test.use({ calendar: seed })

    test('o treino começa e termina pela pessoa, e o horário mostra o que foi feito', async ({ page }) => {
      await page.clock.install({ time: now })
      await page.goto('/foco')
      const marcar = page.getByRole('button', { name: /^Marcar .* como feito$/ })
      await marcar.first().click()
      await marcar.first().click()

      const aviso = page.getByRole('region', { name: 'Treino' })
      await expect(aviso).toContainText('Iniciar o treino de Canto Essencial?')
      await aviso.getByRole('button', { name: 'Ver o que marquei (2)' }).click()
      await expect(aviso.getByRole('listitem')).toHaveCount(2)
      await aviso.getByRole('button', { name: 'Iniciar treino' }).click()
      await expect(aviso).toBeHidden()

      await page.getByRole('button', { name: /^Repetir exercício / }).first().click()
      await backdateTraining(page, 52)
      await expect(page.locator('.focus-bar')).toContainText('Treinando Canto Essencial · 52 min')
      await page.getByRole('button', { name: 'Encerrar treino' }).click()
      await expect(page.getByRole('dialog', { name: 'Como foi o treino?' })).toBeVisible()
      await page.keyboard.press('Escape')

      await page.getByRole('link', { name: 'Agenda' }).first().click()
      await page.locator('.clock .arc').first().click()
      const detalhe = page.getByRole('dialog')
      await expect(detalhe).toContainText('52 min treinados')
      await expect(detalhe).toContainText('×2')
      await expect(detalhe.getByRole('button', { name: 'Corrigir treino' })).toBeVisible()
      await expect(detalhe).not.toContainText('Trilha Musical —')
    })
  })
}

test.describe('link do evento', () => {
  test('o link do evento abre o Foco na trilha, mesmo com outra aberta', async ({ page }) => {
    await page.goto('/foco')
    await expect(page.locator('.instrument-btn')).toContainText('Canto')
    await page.goto('/?trilha=violao-essencial')
    await expect(page).toHaveURL(/\/foco$/)
    await expect(page.locator('.instrument-btn')).toContainText('Violão')
  })
})
