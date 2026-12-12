import { test, expect, type CalendarSeed } from './fixtures'

const MIN = 60000
function seedWith(startMin: number, endMin: number, trailId: string | null): CalendarSeed {
  const now = Date.now()
  return {
    trailCalendarId: 'trail',
    calendars: [{ id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
    events: [{
      id: 'slot1', calendarId: 'trail', title: 'Violão', color: '#8b5cf6', trailId, extra: false,
      recurringEventId: null, editable: true,
      start: new Date(now + startMin * MIN), end: new Date(now + endMin * MIN),
    }],
  }
}

test.describe('horário em andamento', () => {
  test.use({ calendar: seedWith(-10, 20, 'violao-essencial') })

  test('abre o Foco, sugere o horário e Entrar ativa a trilha', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/foco$/)
    const card = page.getByRole('region', { name: 'Seu horário agora' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('Violão Essencial')
    await card.getByRole('button', { name: 'Entrar' }).click()
    await expect(card).toBeHidden()
    await expect(page.getByRole('button', { name: 'Encerrar treino' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => {
      const st = JSON.parse(localStorage.getItem('trilha-musical-active:v1') ?? '{}')
      return Object.values(st.lastTrailByInstrument ?? {})
    })).toContain('violao-essencial')
    await expect(page.locator('h1')).not.toContainText('Aquecimento Corporal')
  })
})

test.describe('horário em andamento, horários chegam depois da abertura', () => {
  test.use({ calendar: { ...seedWith(-10, 20, 'violao-essencial')!, skipPreload: true } })

  test('"/" cai na Agenda e vai para o Foco quando os horários chegam', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/foco$/)
    await expect(page.getByRole('region', { name: 'Seu horário agora' })).toBeVisible()
  })
})

test.describe('sem horário agora', () => {
  test.use({ calendar: seedWith(60, 90, 'canto-essencial') })

  test('mostra a contagem para o próximo horário', async ({ page }) => {
    await page.goto('/foco')
    const idle = page.getByRole('region', { name: 'Próximo horário' })
    await expect(idle).toContainText(/em (1 hora|\d+ minutos)/)
    await expect(idle.getByRole('button', { name: 'Começar antes' })).toBeVisible()
    await expect(idle.getByRole('button', { name: 'Outra trilha' })).toHaveCount(0)
  })
})


test.describe('nada iniciado e sem horário', () => {
  test.use({ startedToday: false, calendar: { ...seedWith(60, 90, 'canto-essencial')!, events: [] } })

  test('o Foco abre na escolha da trilha, e ela não volta depois de escolher', async ({ page }) => {
    await page.goto('/foco')
    const titulo = page.getByRole('heading', { name: 'Qual trilha vamos praticar hoje?' })
    await expect(titulo).toBeVisible()
    await expect(page.locator('.focus-bar')).toHaveCount(0)
    await page.getByRole('button', { name: 'Entrar na trilha Violão Essencial' }).click()
    await expect(titulo).toBeHidden()
    await page.reload()
    await expect(page.locator('.focus-bar .instrument-btn')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(titulo).toBeHidden()
  })
})

test.describe('menu de instrumento', () => {
  test('o menu de instrumento mostra o contador de todas as trilhas, sem listar etapas', async ({ page }) => {
    await page.goto('/foco')
    await page.locator('.instrument-btn').click()
    const lista = page.getByRole('listbox')
    await expect(lista).toContainText('Canto Essencial (0/5)')
    await expect(lista).toContainText('Violão Essencial (0/4)')
    await expect(lista).toContainText('Teoria Musical (0/4)')
    await expect(page.locator('.picker ol')).toHaveCount(0)
  })
})
