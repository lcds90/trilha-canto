import { test, expect } from './fixtures'

test('abre o afinador em tela cheia pelo header e volta às lições', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.stage-map')).toBeVisible()
  await page.getByRole('link', { name: 'Afinador em tela cheia' }).click()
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
  await page.goto('/foco')
  await page.getByRole('link', { name: 'Metrônomo em tela cheia' }).click()
  await expect(page).toHaveURL(/\/metronomo$/)
  await expect(page.getByRole('heading', { name: 'Metrônomo' })).toBeVisible()
  await page.locator('.mode-nav').getByRole('link', { name: 'Foco' }).click()
  await expect(page.locator('.stage-map')).toBeVisible()
})

test.describe('FullscreenNav no mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('Afinador: título no topo e Livre | Vocalizes em rodapé fixo', async ({ page }) => {
    await page.goto('/afinador')
    await expect(page.getByRole('heading', { name: 'Afinador' })).toBeVisible()
    const extra = page.locator('nav.fs-nav .extra')
    expect(await extra.evaluate(el => getComputedStyle(el).position)).toBe('fixed')
    await page.locator('.mode-nav').getByRole('link', { name: 'Foco' }).click()
    await expect(page.locator('.stage-map')).toBeVisible()
  })

  test('Metrônomo: título no topo e sem rodapé', async ({ page }) => {
    await page.goto('/metronomo')
    const nav = page.locator('nav.fs-nav')
    await expect(page.getByRole('heading', { name: 'Metrônomo' })).toBeVisible()
    expect(await nav.evaluate(el => getComputedStyle(el).position)).not.toBe('fixed')
    await expect(page.locator('a.mode-btn.is-current')).toHaveAttribute('aria-current', 'page')
  })
})

test('FullscreenNav no desktop fica no topo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/afinador')
  expect(await page.locator('nav.fs-nav').evaluate(el => getComputedStyle(el).position)).not.toBe('fixed')
})

test('afinador mostra o seletor de microfone quando há mais de um', async ({ page }) => {
  await page.addInitScript(() => {
    const devs = [
      { kind: 'audioinput', deviceId: 'default', label: 'Padrão', groupId: '' },
      { kind: 'audioinput', deviceId: 'm1', label: 'Mic interno', groupId: '' },
      { kind: 'audioinput', deviceId: 'm2', label: 'USB Mic', groupId: '' },
    ]
    Object.defineProperty(navigator, 'mediaDevices', {
      value: Object.assign(new EventTarget(), { enumerateDevices: async () => devs, getUserMedia: async () => { throw new Error('sem mic') } }),
    })
  })
  await page.goto('/afinador')
  const select = page.getByLabel('Microfone')
  await expect(select.locator('option')).toHaveText(['Padrão do sistema', 'Mic interno', 'USB Mic'])
  await select.selectOption('m2')
  await page.reload()
  await expect(page.getByLabel('Microfone')).toHaveValue('m2')
})

test('afinador esconde o seletor com um só microfone', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: Object.assign(new EventTarget(), { enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'm1', label: 'Único', groupId: '' }] }),
    })
  })
  await page.goto('/afinador')
  await expect(page.getByRole('heading', { name: 'Afinador' })).toBeVisible()
  await expect(page.getByLabel('Microfone')).toHaveCount(0)
})
