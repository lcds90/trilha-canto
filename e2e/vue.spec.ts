import { test, expect } from '@playwright/test'

test('mostra a etapa atual com mapa, cards e barra de prática', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('Respiração e Suporte')
  await expect(page.locator('.stage-map')).toBeVisible()
  await expect(page.locator('.card-list .card')).toHaveCount(5)
  await expect(page.locator('.toolbar-desktop')).toBeVisible()
})

test('marca card como feito e atualiza o progresso', async ({ page }) => {
  await page.goto('/')
  await page.locator('.card-list .card').first().getByRole('button', { name: 'Marcar como feito' }).click()
  await expect(page.locator('.progress-txt')).toContainText('1 de 5')
})

test('cria um card sem vídeo pelo formulário', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Postura no espelho')
  await page.getByRole('button', { name: 'Salvar card' }).click()
  await expect(page.locator('.card-list .card')).toHaveCount(6)
  await expect(page.locator('.instructions h2')).toHaveText('Postura no espelho')
})

test('reordena cards com os botões de mover', async ({ page }) => {
  await page.goto('/')
  const titles = page.locator('.card-list .title')
  const first = await titles.nth(0).textContent()
  await page.getByRole('button', { name: 'Mover para baixo' }).click()
  await expect(titles.nth(1)).toHaveText(first ?? '')
})

test('navega para a próxima etapa', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Próxima etapa: Aquecimento Corporal/ }).click()
  await expect(page.locator('h1')).toHaveText('Aquecimento Corporal')
})

test('card com Cadência mostra badge, repetições e tooltip', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Escala com cadência')
  await page.getByRole('checkbox', { name: /Cadência/ }).check()
  await page.getByLabel('BPM').fill('90')
  await page.getByLabel('Duração (s)').fill('2')
  await page.getByLabel('Repetições').fill('2')
  await page.getByRole('button', { name: 'Salvar card' }).click()
  const cadence = page.locator('.toolbar-desktop .cadence')
  await expect(cadence).toContainText('Cadência')
  await expect(cadence).toContainText('rep. 1/2')
  await expect(cadence.locator('[role="tooltip"]')).toContainText('Metrônomo de prática')
})

test('instrução aparece na barra de prática, no topo da coluna', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Com instrução')
  await page.getByLabel('Instrução').fill("⚡ Staccato ('S')")
  await page.getByRole('button', { name: 'Salvar card' }).click()
  await expect(page.locator('.toolbar-desktop .instruction')).toHaveText("⚡ Staccato ('S')")
  await expect(page.locator('.detail .instruction')).toHaveCount(0)
  await expect(page.locator('.col-main > :first-child')).toHaveClass(/toolbar-desktop/)
})

test('card sem instrução não mostra a linha', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Sem instrução')
  await page.getByRole('button', { name: 'Salvar card' }).click()
  await expect(page.locator('.toolbar-desktop .instruction')).toHaveCount(0)
})

test('mobile: barra no topo e mobile-bar só com setas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('.col-main > :first-child')).toHaveClass(/toolbar-desktop/)
  await expect(page.locator('.mobile-bar button')).toHaveCount(2)
  await expect(page.locator('.mobile-bar')).not.toContainText('Praticar')
})

test('barra é sticky no desktop e static no mobile', async ({ page }) => {
  await page.goto('/')
  const pos = () => page.locator('.toolbar-desktop').evaluate(el => getComputedStyle(el).position)
  expect(await pos()).toBe('sticky')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await pos()).toBe('static')
})

test('instrução longa não gera overflow horizontal no mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Longa')
  await page.getByLabel('Instrução').fill('⚡ ' + 'instruçãomuitolongasemespaços'.repeat(4))
  await page.getByRole('button', { name: 'Salvar card' }).click()
  const bar = page.locator('.toolbar-desktop')
  expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('painel de ajustes aberto cabe na tela baixa do desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Ajustes do metrônomo e timer' }).click()
  // Com o painel aberto a barra deixa de ser sticky para não tampar o conteúdo
  expect(await page.locator('.toolbar-desktop').evaluate(el => getComputedStyle(el).position)).toBe('static')
})
