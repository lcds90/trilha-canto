import { test, expect } from './fixtures'

const DESKTOP = { width: 1280, height: 800 }
const MOBILE = { width: 390, height: 844 }

test.describe('trilha no desktop', () => {
  test.use({ viewport: DESKTOP })

  test('recolhe e mantém após reload', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: 'Recolher trilha' }).click()
    const expand = page.getByRole('button', { name: 'Expandir trilha' })
    await expect(expand).toHaveAttribute('aria-expanded', 'false')
    await expect.poll(async () => (await page.locator('.stage-map').boundingBox())!.width).toBeLessThan(80)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Expandir trilha' })).toBeVisible()
  })

  test('trilho recolhido navega', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: 'Recolher trilha' }).click()
    await page.locator('.stage-map').getByRole('button', { name: /^Etapa 2:/ }).click()
    await expect(page.locator('h1')).toContainText('Aquecimento Corporal')
  })

  test('recolhido no desktop não afeta mobile', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: 'Recolher trilha' }).click()
    await page.setViewportSize(MOBILE)
    await expect(page.getByRole('button', { name: /Ver trilha completa/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Expandir trilha' })).toBeHidden()
  })
})

test.describe('trilha no mobile', () => {
  test.use({ viewport: MOBILE })

  test('sheet abre e fecha ao escolher etapa', async ({ page }) => {
    await page.goto('/foco')
    await expect(page.getByRole('button', { name: 'Recolher trilha' })).toBeHidden()
    await page.getByRole('button', { name: /Ver trilha completa/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Trilha completa' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('link', { name: /^Etapa 2:/ }).click()
    await expect(sheet).toBeHidden()
    await expect(page.locator('h1')).toContainText('Aquecimento Corporal')
  })

  test('Esc fecha o sheet', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: /Ver trilha completa/ }).click()
    await expect(page.getByRole('dialog', { name: 'Trilha completa' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Trilha completa' })).toBeHidden()
  })

  test('atalhos globais não vazam com o sheet aberto e foco fora dele', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: /Ver trilha completa/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Trilha completa' })
    await expect(sheet).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('h1')).toContainText('Respiração e Suporte')
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })

  test('Tab fica preso dentro do sheet', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: /Ver trilha completa/ }).click()
    for (let i = 0; i < 8; i++) await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('.sheet'))).toBe(true)
  })

  test('sheet fecha ao cruzar para desktop', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: /Ver trilha completa/ }).click()
    await page.setViewportSize(DESKTOP)
    await expect(page.getByRole('dialog', { name: 'Trilha completa' })).toBeHidden()
  })
})

test.describe('cabeçalho da etapa', () => {
  test('pílula anterior mostra nome da etapa anterior', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto('/foco')
    await page.getByRole('button', { name: /^Próxima etapa:/ }).click()
    const prev = page.getByRole('button', { name: 'Etapa anterior: Respiração e Suporte' })
    await expect(prev).toBeVisible()
    await expect(prev).toContainText('Respiração e Suporte')
    await prev.click()
    await expect(page.locator('h1')).toContainText('Respiração e Suporte')
  })

  test('primeira etapa centraliza título sem pílula anterior', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto('/foco')
    await expect(page.getByRole('button', { name: /^Etapa anterior:/ })).toHaveCount(0)
    const head = (await page.locator('.stage-head').boundingBox())!
    const h1 = (await page.locator('h1').boundingBox())!
    expect(Math.abs(h1.x + h1.width / 2 - (head.x + head.width / 2))).toBeLessThan(40)
  })

  test('pílulas trunca nomes em 220px', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.goto('/foco')
    for (let i = 0; i < 4; i++) {
      for (const pill of await page.locator('.step-pill').all()) {
        expect((await pill.boundingBox())!.width).toBeLessThanOrEqual(220)
      }
      await page.getByRole('button', { name: /^Próxima etapa:/ }).click()
    }
  })

  test('pílulas ocultas no mobile e progresso visível', async ({ page }) => {
    await page.setViewportSize(MOBILE)
    await page.goto('/foco')
    await page.getByRole('button', { name: 'Próxima etapa' }).click()
    await expect(page.getByRole('button', { name: /^Etapa anterior:/ })).toBeHidden()
    await expect(page.getByRole('button', { name: /^Próxima etapa:/ })).toBeHidden()
    await expect(page.locator('.segs')).toBeVisible()
  })
})
