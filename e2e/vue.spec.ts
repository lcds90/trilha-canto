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
