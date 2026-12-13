import { test, expect, type CalendarSeed } from './fixtures'

const start = new Date(); start.setHours(13, 0, 0, 0)
const end = new Date(); end.setHours(15, 0, 0, 0)
const seed: CalendarSeed = {
  trailCalendarId: 'trail',
  calendars: [{ id: 'primary', summary: 'Pessoal', color: '#99e2e6', primary: true, isTrail: false }],
  events: [{
    id: 'aula', calendarId: 'primary', title: 'Curso de Violão', start, end, color: '#99e2e6',
    trailId: null, extra: false, recurringEventId: 'serie', editable: false,
  }],
}

test.describe('músicas do evento', () => {
  test.use({ calendar: seed })

  test('adiciona uma música à aula, ela fica na etapa Repertório e abre no Foco', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/agenda')
    const open = async () => { await page.getByRole('button', { name: 'Curso de Violão' }).last().click() }
    await open()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Violão', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await dialog.getByLabel('Nova música').fill('Asa Branca')
    await dialog.getByRole('button', { name: 'Adicionar' }).click()
    await expect(dialog.getByRole('checkbox', { name: 'Asa Branca' })).toBeChecked()

    await dialog.getByRole('button', { name: 'Fechar' }).click()
    await open()
    await expect(dialog.getByRole('checkbox', { name: 'Asa Branca' })).toBeChecked()

    await dialog.getByRole('button', { name: 'Abrir Asa Branca' }).click()
    await expect(page).toHaveURL(/\/foco/)
    await expect(page.getByText('Asa Branca').first()).toBeVisible()
  })

  for (const [name, width, height] of [['desktop', 1280, 800], ['celular', 390, 844]] as const) {
    test(`o detalhe não muda de tamanho ao trocar de instrumento (${name})`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/agenda')
      await page.getByRole('button', { name: 'Curso de Violão' }).last().click()
      const dialog = page.getByRole('dialog')
      // offsetHeight ignora a animação de entrada (transform)
      const size = () => dialog.evaluate((el: HTMLElement) => el.offsetHeight)
      const before = await size()
      await dialog.getByRole('button', { name: 'Canto', exact: true }).click()
      await expect(dialog.getByText('Interpretação e dinâmicas')).toBeVisible()
      expect(await size()).toBe(before)
    })
  }

  test('avisa quando nada está marcado e quando a lista está vazia', async ({ page }) => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Curso de Violão' }).last().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('status')).toHaveText('Nenhuma música marcada para esta aula.')
    await dialog.getByRole('checkbox', { name: 'Música do dia' }).check()
    await expect(dialog.getByRole('status')).toHaveText('1 música nesta aula.')
  })
})
