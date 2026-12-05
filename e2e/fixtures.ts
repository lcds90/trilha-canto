import { test as base, expect } from '@playwright/test'

/** Usuário falso para pular a tela de login (lido em src/stores/auth.ts). */
export const E2E_USER = { uid: 'e2e', email: 'e2e@teste.local', displayName: 'Teste E2E', photoURL: null }

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(user => {
      ;(window as unknown as { __E2E_USER__: unknown }).__E2E_USER__ = user
    }, E2E_USER)
    await use(page)
  },
})

export { expect }
