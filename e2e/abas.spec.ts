import { test, expect } from './fixtures'

test('abre em /agenda e navega pelas abas com atalhos', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/agenda$/)
  await page.keyboard.press('2')
  await expect(page).toHaveURL(/\/foco$/)
  await expect(page.locator('.stage-map')).toBeVisible()
  await page.keyboard.press('3')
  await expect(page).toHaveURL(/\/planos$/)
  await expect(page.locator('.tp-list').first()).toBeVisible()
  await page.keyboard.press('4')
  await expect(page).toHaveURL(/\/diario$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/planos$/)
})

test('aba ativa tem aria-current e tecla 2 leva ao Foco', async ({ page }) => {
  await page.goto('/agenda')
  await expect(page.getByRole('link', { name: 'Agenda' }).first()).toHaveAttribute('aria-current', 'page')
  await page.keyboard.press('2')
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

test('mobile: barra de abas e barra do player não se sobrepõem no Foco', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/foco')
  const tabs = await page.locator('.app-tabs.is-bottom').boundingBox()
  const bar = await page.locator('.mobile-bar').boundingBox()
  expect(tabs).not.toBeNull()
  expect(bar).not.toBeNull()
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(tabs!.y + 1)
})

test('filtro de Planos acompanha ?instrumento= já em /planos', async ({ page }) => {
  await page.goto('/planos')
  await page.goto('/planos?instrumento=violao')
  await expect(page.getByRole('button', { name: 'Violão', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('4 dentro de um campo de texto não navega', async ({ page }) => {
  await page.goto('/planos')
  await page.getByRole('button', { name: 'Criar do zero' }).click()
  const input = page.locator('input[type="text"], input:not([type]), textarea').first()
  await input.focus()
  await page.keyboard.press('4')
  await expect(page).toHaveURL(/\/planos$/)
})

test('sem Agenda conectada o cartão usa o calendário da família de ícones, sem amarelo', async ({ page }) => {
  await page.goto('/agenda')
  const icon = page.locator('.ag-card-msg svg[data-icon="agenda"]')
  await expect(icon).toBeVisible()
  const colors = await page.evaluate(() => {
    const el = document.querySelector('.ag-card-msg svg[data-icon="agenda"]')!
    return { icon: getComputedStyle(el).color, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() }
  })
  expect(colors.icon).not.toBe(colors.accent)
})

test('voltar de "Criar com IA" e "Criar do zero" mostra Planos de novo', async ({ page }) => {
  await page.goto('/planos')
  for (const name of ['Criar com IA', 'Criar do zero']) {
    await page.getByRole('button', { name }).click()
    await page.getByRole('button', { name: /Voltar/ }).first().click()
    // toBeVisible ignora opacity: 0, por isso a checagem é no CSS
    await expect(page.locator('.ep')).toHaveCSS('opacity', '1')
  }
})

test('ir a Planos e voltar mostra o Foco de novo', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.app-body')).toBeVisible()
  for (let i = 0; i < 2; i++) {
    await page.getByRole('link', { name: 'Planos' }).first().click()
    await expect(page.locator('.plans')).toBeVisible()
    await page.getByRole('link', { name: 'Foco' }).first().click()
    await expect(page.locator('.app-body')).toBeVisible()
  }
})
