import { test, expect } from './fixtures'

test('abre em /agenda e navega pelas abas com atalhos', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/agenda$/)
  await page.keyboard.press('f')
  await expect(page).toHaveURL(/\/foco$/)
  await expect(page.locator('.stage-map')).toBeVisible()
  await page.keyboard.press('p')
  await expect(page).toHaveURL(/\/planos$/)
  await expect(page.locator('.tp-list').first()).toBeVisible()
  await page.keyboard.press('d')
  await expect(page).toHaveURL(/\/diario$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/planos$/)
})

test('aba ativa tem aria-current e tecla 1 leva ao Foco', async ({ page }) => {
  await page.goto('/agenda')
  await expect(page.getByRole('link', { name: 'Agenda' }).first()).toHaveAttribute('aria-current', 'page')
  await page.keyboard.press('1')
  await expect(page).toHaveURL(/\/foco$/)
})

test('no mobile a barra de abas fica visível embaixo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/agenda')
  const bar = page.locator('.app-tabs.is-bottom')
  await expect(bar).toBeVisible()
  const box = await bar.boundingBox()
  expect(box!.y + box!.height).toBeGreaterThan(800)
})
