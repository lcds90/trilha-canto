import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

/** Criar card agora fica no modo de edição da rotina: Editar rotina → + Novo. */
async function novoCard(page: Page) {
  await page.getByRole('button', { name: 'Editar rotina' }).click()
  await page.getByRole('button', { name: 'Novo card', exact: true }).click()
}

/** Salva o card e sai do modo de edição (volta à prática). */
async function salvarCard(page: Page) {
  await page.getByRole('button', { name: 'Salvar card' }).click()
  await page.getByRole('button', { name: 'Concluir edição' }).click()
}

test('mostra a etapa atual com mapa, cards e barra de prática', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('h1')).toContainText('Respiração e Suporte')
  await expect(page.locator('.stage-map')).toBeVisible()
  await expect(page.locator('.card-list .card')).toHaveCount(5)
  await expect(page.locator('.toolbar-desktop.section-head')).toBeVisible()
})

test('marca card como feito e atualiza o progresso', async ({ page }) => {
  await page.goto('/foco')
  await page.locator('.card-list .card').first().getByRole('button', { name: /como feito$/ }).click()
  await expect(page.locator('.progress-tip')).toContainText('1 de')
})

test('cria um card sem vídeo pelo formulário', async ({ page }) => {
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Postura no espelho')
  await salvarCard(page)
  await expect(page.locator('.card-list .card')).toHaveCount(6)
  await expect(page.locator('.toolbar-desktop.section-head h2')).toHaveText('Postura no espelho')
})

test('reordena cards com os botões de mover', async ({ page }) => {
  await page.goto('/foco')
  const titles = page.locator('.card-list .title')
  const first = await titles.nth(0).textContent()
  await page.getByRole('button', { name: 'Editar rotina' }).click()
  await page.getByRole('button', { name: 'Mover para baixo' }).first().click()
  await expect(titles.nth(1)).toHaveText(first ?? '')
})

test('navega para a próxima etapa', async ({ page }) => {
  await page.goto('/foco')
  await page.getByRole('button', { name: /Próxima etapa: Aquecimento Corporal/ }).click()
  await expect(page.locator('h1')).toContainText('Aquecimento Corporal')
})

test('card com Cadência mostra badge, repetições e tooltip', async ({ page }) => {
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Escala com cadência')
  await page.getByRole('checkbox', { name: /Cadência/ }).check()
  await page.getByLabel('BPM', { exact: true }).fill('90')
  await page.getByLabel('Duração (s)', { exact: true }).fill('2')
  await page.getByLabel('Repetições', { exact: true }).fill('2')
  await salvarCard(page)
  const cadence = page.locator('.toolbar-desktop.section-meters .cadence')
  await expect(cadence).toContainText('Cadência')
  await expect(cadence).toContainText('rep. 1/2')
  await expect(cadence.locator('[role="tooltip"]')).toContainText('Metrônomo de prática')
})

test('instrução aparece na barra de prática, no topo da coluna', async ({ page }) => {
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Com instrução')
  await page.getByLabel('Instrução').fill("⚡ Staccato ('S')")
  await salvarCard(page)
  await expect(page.locator('.toolbar-desktop.section-head .instruction')).toHaveText("Instrução: ⚡ Staccato ('S')")
  await expect(page.locator('.instruction')).toHaveCount(1) // só na barra, sem repetir no detalhe
  await expect(page.locator('.stage-col > :first-child')).toHaveClass(/toolbar-desktop/)
})

test('card sem instrução não mostra a linha', async ({ page }) => {
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Sem instrução')
  await salvarCard(page)
  await expect(page.locator('.toolbar-desktop.section-head .instruction')).toHaveCount(0)
})

test('mobile: barra no topo e mobile-bar com setas, Praticar e concluir', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/foco')
  await expect(page.locator('.stage-col > :first-child')).toHaveClass(/toolbar-desktop/)
  await expect(page.locator('.mobile-bar button')).toHaveCount(4)
  await expect(page.locator('.mobile-bar .mb-arrow')).toHaveCount(2)
  await expect(page.locator('.mobile-bar')).toContainText('Praticar')
})

test('barra não é sticky no desktop nem no mobile', async ({ page }) => {
  await page.goto('/foco')
  const pos = () => page.locator('.toolbar-desktop.section-head').evaluate(el => getComputedStyle(el).position)
  expect(await pos()).not.toBe('sticky')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await pos()).not.toBe('sticky')
})

test('instrução longa não gera overflow horizontal no mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Longa')
  await page.getByLabel('Instrução').fill('⚡ ' + 'instruçãomuitolongasemespaços'.repeat(4))
  await salvarCard(page)
  const bar = page.locator('.toolbar-desktop.section-head')
  expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('painel de ajustes aberto cabe na tela baixa do desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/foco')
  await page.getByRole('button', { name: 'Ajustes do metrônomo e timer' }).click()
  expect(await page.locator('.toolbar-desktop.section-head').evaluate(el => getComputedStyle(el).position)).not.toBe('sticky')
})

test('instrução some da barra durante a edição do card', async ({ page }) => {
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Editável')
  await page.getByLabel('Instrução').fill('🛡️ Isometria')
  await salvarCard(page)
  await expect(page.locator('.toolbar-desktop.section-head .instruction')).toBeVisible()
  await page.getByRole('button', { name: 'Editar rotina' }).click()
  await page.locator('.card-list .card').last().getByRole('button', { name: 'Editar', exact: true }).click()
  await expect(page.locator('.toolbar-desktop.section-head .instruction')).toHaveCount(0)
})

test('tooltip da Cadência não ultrapassa a largura da tela no mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/foco')
  await novoCard(page)
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Tip')
  await page.getByRole('checkbox', { name: /Cadência/ }).check()
  await salvarCard(page)
  await page.locator('.toolbar-desktop.section-meters .cadence .badge').focus()
  const box = await page.locator('.toolbar-desktop.section-meters [role="tooltip"]').boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(320)
})

test('mobile reserva espaço da safe-area atrás da barra inferior', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/foco')
  const pb = await page.locator('.stage').evaluate(el => getComputedStyle(el).paddingBottom)
  const bar = await page.locator('.mobile-bar').evaluate(el => el.getBoundingClientRect().height)
  expect(parseFloat(pb)).toBeGreaterThanOrEqual(bar)
})

test.describe('sem login', () => {
  test('mostra a tela de entrada em vez dos exercícios', async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto('/foco')
    await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
    await expect(page.locator('.card-list')).toHaveCount(0)
    await page.close()
  })
})

test('instrumento: I + seta + Enter troca para Violão', async ({ page }) => {
  await page.goto('/foco')
  await page.keyboard.press('i')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('.instrument-btn')).toContainText('Violão')
  await expect(page.locator('.stage-map')).toContainText('Violão Essencial')
})

test('trilhas: criar do zero, excluir e desfazer; padrão não tem Excluir', async ({ page }) => {
  await page.goto('/foco')
  await page.goto('/planos')
  // Padrão não oferece Excluir
  await page.getByRole('button', { name: 'Mais ações de Canto Essencial' }).click()
  await expect(page.getByRole('menuitem', { name: 'Renomear' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Excluir' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Mais ações de Canto Essencial' }).click()
  await page.getByRole('button', { name: 'Criar do zero' }).click()
  await page.locator('#tc-name').fill('Repertório MPB')
  await page.getByRole('radio', { name: 'Violão' }).click()
  await page.getByRole('button', { name: 'Criar trilha' }).click()
  await expect(page.locator('.instrument-btn')).toContainText('Violão')
  await expect(page.locator('body')).toContainText('Repertório MPB')
  // Excluir → Desfazer
  await page.getByRole('link', { name: 'Planos' }).first().click()
  await page.getByRole('button', { name: 'Mais ações de Repertório MPB' }).click()
  await page.getByRole('menuitem', { name: 'Excluir' }).click()
  await expect(page.locator('[data-trail]', { hasText: 'Repertório MPB' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('[data-trail]', { hasText: 'Repertório MPB' })).toHaveCount(1)
})
