import { test, expect } from './fixtures'

for (const [width, height] of [[1366, 768], [1920, 1080]] as const) {
  test(`trilha: 5 etapas cabem sem rolagem e sem cortar o nome em ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/foco')
    const scroll = page.locator('.map-scroll')
    await expect(scroll.locator('a.node')).toHaveCount(5)
    await expect.poll(() => scroll.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0)
    const panel = (await scroll.boundingBox())!
    for (const label of await scroll.locator('a.node .label').all()) {
      const box = (await label.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(panel.x)
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width)
      expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height)
    }
  })
}

const sheetOverflow = (page: import('@playwright/test').Page) =>
  page.locator('.sheet-body').evaluate(el => ({ over: el.scrollHeight - el.clientHeight, bar: (el as HTMLElement).offsetWidth - el.clientWidth }))

for (const [width, height, scrolls] of [[427, 780, false], [390, 740, false], [360, 560, true]] as const) {
  test(`sheet mobile com 4 etapas em ${width}x${height} ${scrolls ? 'rola sem barra' : 'não rola'}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/foco')
    await expect(page.locator('.card-list li.card').first()).toBeVisible()
    await page.keyboard.press('i')
    await page.getByRole('option', { name: /Teoria/ }).or(page.getByRole('radio', { name: /Teoria/ })).or(page.getByRole('menuitemradio', { name: /Teoria/ })).first().click()
    await page.locator('.strip-open').click()
    await expect(page.locator('.sheet a.node')).toHaveCount(4)
    if (scrolls) {
      await expect.poll(async () => (await sheetOverflow(page)).over).toBeGreaterThan(0)
      expect((await sheetOverflow(page)).bar).toBe(0)
      await page.locator('.sheet-body').evaluate(el => { el.scrollTop = el.scrollHeight })
      await expect(page.locator('.sheet a.node').last()).toBeInViewport()
    } else await expect.poll(async () => (await sheetOverflow(page)).over).toBeLessThanOrEqual(0)
  })
}
