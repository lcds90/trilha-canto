import { test, expect, backdateTraining, type CalendarSeed } from './fixtures'

const MIN = 60000
const seed: CalendarSeed = (() => {
  const now = Date.now()
  return {
    trailCalendarId: 'trail',
    calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
    events: [{
      id: 'slot1', calendarId: 'trail', title: 'Violão', color: '#8b5cf6', trailId: 'violao-essencial', extra: false,
      recurringEventId: null, editable: true, start: new Date(now - 10 * MIN), end: new Date(now + 20 * MIN),
    }],
  }
})()

test.use({ calendar: seed })

test('anotação ao encerrar o treino aparece no Diário e o excluir pode ser desfeito', async ({ page }) => {
  await page.goto('/foco')
  await page.getByRole('button', { name: 'Iniciar Violão' }).click()
  await backdateTraining(page, 10)
  await page.getByRole('button', { name: 'Encerrar treino' }).click()

  const modal = page.getByRole('dialog', { name: 'Como foi o treino?' })
  await expect(modal).toBeVisible()
  await modal.getByRole('radio', { name: /Humor 4 de 5/ }).click()
  await modal.getByRole('textbox', { name: 'Anotação do treino' }).fill('Voz firme no agudo')
  await modal.getByRole('button', { name: 'Salvar' }).click()
  await expect(modal).toBeHidden()

  await page.keyboard.press('4')
  await expect(page).toHaveURL(/\/diario$/)
  await expect(page.getByText('Voz firme no agudo')).toBeVisible()

  await page.getByRole('button', { name: 'Excluir' }).click()
  await expect(page.getByText('Voz firme no agudo')).toBeHidden()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByText('Voz firme no agudo')).toBeVisible()
})

test('Esc no modal equivale a Pular', async ({ page }) => {
  await page.goto('/foco')
  await page.getByRole('button', { name: 'Iniciar Violão' }).click()
  await backdateTraining(page, 10)
  await page.getByRole('button', { name: 'Encerrar treino' }).click()
  const modal = page.getByRole('dialog', { name: 'Como foi o treino?' })
  await expect(modal).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()
})
