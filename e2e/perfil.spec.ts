import { test, expect } from './fixtures'

test.describe('Perfil', () => {
  test('avatar abre o Perfil com as 7 seções', async ({ page }) => {
    await page.goto('/foco')
    await page.getByRole('link', { name: /Conta:/ }).click()
    await expect(page).toHaveURL(/\/perfil$/)
    for (const t of ['Conta', 'Aparência', 'Prática', 'Agenda', 'Foco', 'Conteúdo', 'Sobre']) {
      await expect(page.getByRole('heading', { level: 2, name: t, exact: true })).toBeVisible()
    }
    await expect(page.getByText(/Agenda indisponível neste ambiente\.|Não conectada/)).toBeVisible()
  })

  test('trocar o Tema muda html[data-theme]', async ({ page }) => {
    await page.goto('/perfil')
    await page.getByRole('radio', { name: 'Claro' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('radio', { name: 'Escuro' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('ligar "Entrar sozinho" grava a preferência', async ({ page }) => {
    await page.goto('/perfil')
    const sw = page.getByRole('switch', { name: 'Entrar sozinho na trilha do horário' })
    await sw.click()
    await expect(sw).toHaveAttribute('aria-checked', 'true')
    expect(await page.evaluate(() => localStorage.getItem('trilha-musical-auto-enter-slot:v1'))).toBe('true')
  })

  test('âncora #foco rola até a seção', async ({ page }) => {
    await page.goto('/perfil#foco')
    await expect(page.getByRole('heading', { level: 2, name: 'Foco', exact: true })).toBeInViewport()
  })

  test('Sair chama o logout sem erro', async ({ page }) => {
    // O usuário do fixture é injetado e não depende do Firebase: aqui só se garante que o botão responde sem exceções
    const errors: string[] = []
    page.on('pageerror', e => errors.push(String(e)))
    await page.goto('/perfil')
    const sair = page.getByRole('button', { name: 'Sair' })
    await expect(sair).toBeVisible()
    await sair.click()
    expect(errors).toEqual([])
  })
})
