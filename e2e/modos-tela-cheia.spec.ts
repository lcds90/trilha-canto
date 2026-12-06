import { test, expect } from './fixtures'

test('abre o afinador em tela cheia pelo header e volta às lições', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.stage-map')).toBeVisible()
  await page.getByRole('button', { name: 'Afinador em tela cheia' }).click()
  await expect(page).toHaveURL(/\/afinador$/)
  await expect(page.getByRole('heading', { name: 'Afinador' })).toBeVisible()
  await expect(page.getByText('Use fone de ouvido')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.stage-map')).toBeVisible()
})

test('afinador troca naipe e mostra o teclado', async ({ page }) => {
  await page.goto('/afinador')
  await page.getByRole('radio', { name: /Soprano/ }).click()
  await expect(page.getByText('Faixa Soprano: C4–C6')).toBeVisible()
  await page.getByRole('radio', { name: 'Teclado' }).click()
  await expect(page.getByRole('group', { name: 'Teclado de piano' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Faixa Soprano: C4–C6')).toBeVisible()
})

test('abre o metrônomo em tela cheia pelo header', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Metrônomo em tela cheia' }).click()
  await expect(page).toHaveURL(/\/metronomo$/)
  await expect(page.getByRole('heading', { name: 'Metrônomo' })).toBeVisible()
  await page.getByRole('button', { name: 'Voltar às lições' }).click()
  await expect(page.locator('.stage-map')).toBeVisible()
})

test.describe('FullscreenNav no mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  for (const [path, title] of [['/afinador', 'Afinador'], ['/metronomo', 'Metrônomo']] as const) {
    test(`${title}: footer fixo embaixo com voltar`, async ({ page }) => {
      await page.goto(path)
      const nav = page.locator('nav.fs-nav')
      await expect(nav).toContainText(title)
      expect(await nav.evaluate(el => getComputedStyle(el).position)).toBe('fixed')
      // a tela entra com uma animação curta (transform): espera assentar
      // encosta na base da área visível (desconta barra de rolagem do Chromium desktop)
      await expect.poll(() => nav.evaluate(el => Math.round(el.getBoundingClientRect().bottom) === document.documentElement.clientHeight)).toBe(true)
      await nav.getByRole('button', { name: 'Voltar às lições' }).click()
      await expect(page.locator('.stage-map')).toBeVisible()
    })
  }
})

test('FullscreenNav no desktop fica no topo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/afinador')
  expect(await page.locator('nav.fs-nav').evaluate(el => getComputedStyle(el).position)).not.toBe('fixed')
})
