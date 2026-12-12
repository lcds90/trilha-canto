import { test, expect } from './fixtures'

test('ferramentas ficam na barra do Foco, não no cabeçalho', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.focus-bar .instrument-btn')).toContainText('Canto')
  await expect(page.locator('.app-header .instrument-btn, .app-header .mode-nav')).toHaveCount(0)
  await expect(page.locator('.focus-bar a.mode-btn')).toHaveCount(3)
  await page.keyboard.press('2')
  await expect(page).toHaveURL(/\/afinador$/)
  await expect(page.locator('.focus-bar .mode-nav')).toBeVisible()
  await page.keyboard.press('a')
  await expect(page.locator('.focus-bar')).toHaveCount(0)
})

test('celular: o seletor de instrumento abre logo abaixo da barra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/foco')
  await page.locator('.instrument-btn').click()
  const bar = await page.locator('.focus-bar').boundingBox()
  const list = await page.getByRole('listbox').boundingBox()
  expect(Math.abs(list!.y - (bar!.y + bar!.height))).toBeLessThan(2)
})
