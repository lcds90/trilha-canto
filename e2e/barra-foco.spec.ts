import { test, expect } from './fixtures'

test('ferramentas ficam na barra do Foco, não no cabeçalho', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.focus-bar .instrument-btn')).toContainText('Canto')
  await expect(page.locator('.app-header .instrument-btn, .app-header .mode-nav')).toHaveCount(0)
  await expect(page.locator('.focus-bar a.mode-btn')).toHaveCount(3)
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/\/afinador$/)
  await expect(page.locator('.focus-bar .mode-nav')).toBeVisible()
  await page.keyboard.press('1')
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

test.describe('com um próximo horário', () => {
  const start = Date.now() + 60 * 60000
  test.use({
    calendar: {
      trailCalendarId: 'trail',
      calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
      events: [{
        id: 'slot1', calendarId: 'trail', title: 'Ensaio '.repeat(12), color: '#8b5cf6', trailId: 'canto-essencial', extra: false,
        recurringEventId: null, editable: true, start: new Date(start), end: new Date(start + 30 * 60000),
      }],
    },
  })

  test('launcher aberto: ferramentas ficam e a sessão some', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('button', { name: 'Outra trilha', exact: true }).click()
    await expect(page.locator('.focus-bar .instrument-btn')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Próximo horário' })).toHaveCount(0)
  })

  test('título longo em 390px não cria rolagem horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/foco')
    await expect(page.getByRole('region', { name: 'Próximo horário' })).toContainText('Ensaio')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

const x = async (l: import('@playwright/test').Locator) => (await l.boundingBox())!.x

test('sem agenda conectada: Conectar antes dos botões, separados, sem frase de horário', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 800 })
  await page.goto('/foco')
  const bar = page.locator('.focus-bar')
  await expect(bar.getByRole('button', { name: 'Outra trilha', exact: true })).toBeVisible()
  await expect(bar).not.toContainText('Nenhum horário de treino por vir.')
  await expect(bar.locator('.sep:visible')).toHaveCount(2)
  expect(await x(bar.locator('.tl'))).toBeLessThan(await x(bar.getByRole('button', { name: /^Continuar/ })))
})

test.describe('agenda conectada e vazia', () => {
  test.use({ calendar: { trailCalendarId: 'trail', calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }], events: [] } })

  test('Hoje (0), a frase e os botões na mesma linha, nesta ordem', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 800 })
    await page.goto('/foco')
    const hoje = page.locator('.focus-bar .tl')
    const frase = page.getByText('Nenhum horário de treino por vir.')
    await expect(hoje).toContainText('Hoje (0)')
    expect(await x(hoje)).toBeLessThan(await x(frase))
    expect(await x(frase)).toBeLessThan(await x(page.getByRole('button', { name: /^Continuar/ })))
    const a = (await hoje.boundingBox())!, b = (await frase.boundingBox())!
    expect(b.x - (a.x + a.width)).toBeLessThan(40)
  })
})

test('destaque da aba fica alinhado mesmo quando a fonte chega atrasada', async ({ page }) => {
  await page.route('**/*.woff2*', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue() })
  await page.goto('/foco')
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(async () => {
    const pill = (await page.locator('.app-header .indicator').boundingBox())!
    const tab = (await page.locator('.app-header .tab[aria-current="page"]').boundingBox())!
    return Math.abs(pill.x - tab.x) + Math.abs(pill.width - tab.width)
  }).toBeLessThan(1)
})

test('900px: a saudação não aparece cortada', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await page.goto('/foco')
  await expect(page.locator('.app-header .greet')).toBeHidden()
})

test('atalhos de tela não trocam de tela com um diálogo aberto', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.focus-bar .mode-nav')).toBeVisible()
  await page.keyboard.press('h')
  await expect(page.getByRole('dialog', { name: 'Atalhos de teclado' })).toBeVisible()
  await page.keyboard.press('2')
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/foco$/)
})

test('botão de trilha em foco: ← → trocam de trilha sem abrir a lista e saem pelas pontas', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.card.selected')).toBeVisible()
  const btn = page.locator('.instrument-btn')
  const list = page.getByRole('listbox')
  await page.keyboard.press('ArrowLeft')
  await expect(btn).toBeFocused()
  await expect(btn).toContainText('Canto Essencial')
  await page.keyboard.press('ArrowRight')
  await expect(btn).toContainText('Violão Essencial')
  await expect(list).toBeHidden()
  await page.keyboard.press('ArrowLeft')
  await expect(btn).toContainText('Canto Essencial')
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(/\/metronomo$/)
  await expect(btn).not.toBeFocused()
})

test('com a lista aberta, ↑ ↓ andam nela; fechada, andam nos cards', async ({ page }) => {
  await page.goto('/foco')
  const selected = page.locator('.card.selected')
  await expect(selected).toBeVisible()
  const first = await selected.innerText()
  await page.keyboard.press('i')
  await page.keyboard.press('ArrowDown')
  await expect(selected).toHaveText(first, { useInnerText: true })
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowDown')
  await expect(selected).not.toHaveText(first, { useInnerText: true })
  await page.keyboard.press('ArrowUp')
  await expect(selected).toHaveText(first, { useInnerText: true })
})
