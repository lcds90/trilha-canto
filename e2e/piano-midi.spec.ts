import { test, expect } from './fixtures'

test('piano: adiciona a trilha, toca a escala no piano da tela e conclui o card', async ({ page }) => {
  await page.goto('/foco')
  await page.getByRole('button', { name: /^Conta:/ }).click()
  await page.getByRole('menuitem', { name: 'Minhas trilhas' }).click()
  await page.locator('[data-offer="piano-essencial"]').getByRole('button', { name: 'Adicionar' }).click()
  await page.locator('[data-trail]', { hasText: 'Piano Essencial' }).getByRole('button', { name: 'Ativar' }).click()
  await expect(page.locator('.instrument-btn')).toContainText('Piano')

  await expect(page.locator('h1')).toContainText('Aquecimento e rotina')
  await page.getByRole('button', { name: '1. Escala de Dó subindo e descendo' }).click()

  const piano = page.getByRole('group', { name: 'Piano na tela' })
  await expect(piano).toBeVisible()
  for (const n of 'C4 D4 E4 F4 G4 F4 E4 D4 C4'.split(' ')) {
    await piano.getByRole('button', { name: n, exact: true }).click()
  }
  await expect(page.getByText('Card concluído!')).toBeVisible()
})
