import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/** Ofensiva ativa hoje: o botão fica estreito ("1 dia"), o pior caso do tooltip. */
const seedStreak = (page: Page) => page.addInitScript(() => {
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  localStorage.setItem('trilha-canto-streak', JSON.stringify([{ date, completedNodes: [], totalDuration: 60 }]))
})
const expectNoHScroll = async (page: Page, width: number) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

for (const width of [320, 360, 390]) {
  test(`ofensiva ativa não cria rolagem horizontal em ${width}px`, async ({ page }) => {
    await seedStreak(page)
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/foco')
    const pill = page.locator('.streak-pill')
    await expect(pill).toContainText('1 dia')
    await expect(page.locator('.card-list li.card').first()).toBeVisible()
    await expectNoHScroll(page, width)
    const tip = page.locator('.pill-tip')
    await expect(tip).toBeHidden()
    await page.keyboard.press('Tab')
    await pill.focus()
    await expect(tip).toBeVisible()
    const box = (await tip.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
  })
}

test('modo de edição também cabe em 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/foco')
  await page.getByRole('button', { name: 'Editar rotina' }).click()
  await expect(page.getByRole('button', { name: 'Concluir edição' })).toBeVisible()
  await expectNoHScroll(page, 320)
})

test.describe('tela baixa (360x640)', () => {
  test.use({ viewport: { width: 360, height: 640 } })

  test('barras ficam fixas e só o miolo rola', async ({ page }) => {
    await page.goto('/foco')
    await expect(page.locator('.card-list li.card').first()).toBeVisible()
    const scroller = page.locator('.app-scroll')
    const bars = async () => ({
      header: (await page.locator('.app-header').boundingBox())!.y,
      mobileBar: (await page.locator('.mobile-bar').boundingBox())!.y,
      tabs: (await page.locator('.app-tabs.is-bottom').boundingBox())!.y,
    })
    await expect(scroller).toHaveCount(1)
    const before = await bars()
    await scroller.evaluate(el => { el.scrollTop = el.scrollHeight })
    expect(await scroller.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(640)
    expect(await bars()).toEqual(before)
    expect(before.header).toBe(0)
    const end = await page.locator('.stage > :not(.mobile-bar)').evaluateAll(
      els => Math.max(...els.filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().bottom)))
    expect(end).toBeLessThanOrEqual(before.mobileBar + 1)
  })

  test('trocar de aba abre no topo', async ({ page }) => {
    await page.goto('/agenda')
    const scroller = page.locator('.app-scroll')
    await expect(page.locator('.vuecal__scrollable').first()).toBeVisible()
    await scroller.evaluate(el => { el.scrollTop = el.scrollHeight })
    await page.locator('.app-tabs.is-bottom').getByRole('link', { name: 'Planos' }).click()
    await expect(page).toHaveURL(/\/planos$/)
    await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(0)
  })
})

test('recolher e reabrir a lista não alarga a página', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/foco')
  const list = page.locator('.col-list')
  const size = async () => (await list.boundingBox())!
  await expect(page.locator('.card-list li.card').first()).toBeVisible()
  const before = await size()
  await page.getByRole('button', { name: 'Recolher exercícios' }).click()
  await expect(list).toBeHidden()
  await expectNoHScroll(page, 320)
  await page.getByRole('button', { name: /Ver todos os exercícios/ }).click()
  await expect(list).toBeVisible()
  await expectNoHScroll(page, 320)
  expect((await size()).width).toBe(before.width)
  await expect(page.locator('.head-actions')).toHaveCount(1)
  await page.getByRole('tab', { name: 'Acervo' }).click()
  await expectNoHScroll(page, 320)
})

test('trocar de card pela .mobile-bar não muda a largura dos cards', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/foco')
  const card = page.locator('.card-list li.card').first()
  await expect(card).toBeVisible()
  const width = (await card.boundingBox())!.width
  await page.locator('.mobile-bar .mb-arrow').last().click()
  // o selo "Salvando" do painel de Anotações aparece junto com a troca
  await expect(page.locator('.saving-badge')).toBeVisible()
  expect((await card.boundingBox())!.width).toBe(width)
  expect(await page.locator('.app-scroll').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
})

test('lista gruda no topo do miolo, sem vão abaixo do cabeçalho', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/foco')
  await expect(page.locator('.list-sticky')).toHaveCSS('top', '-2px')
})

test('mobile: Filtrar e Editar rotina alinham à esquerda e o bloco fixo cobre toda a largura', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/foco')
  await expect(page.locator('.card-list li.card').first()).toBeVisible()
  const title = (await page.locator('#list-sticky-head h2').boundingBox())!
  const actions = (await page.locator('.head-actions').boundingBox())!
  expect(actions.x).toBe(title.x)
  expect(actions.y).toBeGreaterThanOrEqual(title.y + title.height)
  const sticky = page.locator('.list-sticky')
  const box = (await sticky.boundingBox())!
  expect([box.x, box.width]).toEqual([0, 390])
  // fundo opaco: nada dos cards aparece por trás
  expect(await sticky.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/)
})

test('mobile: progresso do dia só aparece com a trilha aberta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/foco')
  await expect(page.locator('.strip-open')).toBeVisible()
  await expect(page.locator('.map-strip')).not.toContainText('/')
  await page.locator('.strip-open').click()
  await expect(page.locator('.sheet')).toContainText(/hoje\s*0\/\d+ etapas/)
})

test('guia Acervo cabe em 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/foco')
  await page.getByRole('tab', { name: 'Acervo' }).click()
  await expect(page.getByRole('region', { name: 'Acervo de vídeos' })).toBeAttached()
  await expectNoHScroll(page, 320)
})

for (const [name, size, box] of [['celular', { width: 390, height: 560 }, '.app-scroll'], ['desktop', { width: 1280, height: 560 }, '#stage-list']] as const) {
  test(`ao concluir a edição, volta ao primeiro exercício (${name})`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/foco')
    await page.getByRole('button', { name: 'Editar rotina' }).click()
    await page.locator(box).evaluate(e => e.scrollTo(0, e.scrollHeight))
    const first = page.locator('.card-list li.card').first()
    await expect(first).not.toBeInViewport()
    await page.getByRole('button', { name: 'Concluir edição' }).click()
    await expect(first).toBeInViewport({ ratio: 1 })
  })
}
