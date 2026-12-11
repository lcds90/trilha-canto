import { test, expect, type CalendarSeed } from './fixtures'

function at(h: number, m = 0): Date {
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d
}

const seed: CalendarSeed = {
  trailCalendarId: 'trail',
  calendars: [
    { id: 'primary', summary: 'Pessoal', color: '#3b82f6', primary: true, isTrail: false },
    { id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true },
  ],
  events: [
    {
      id: 'p1', calendarId: 'primary', title: 'Dentista', start: at(14), end: at(15), color: '#3b82f6',
      trailId: null, extra: false, recurringEventId: null, editable: false,
    },
  ],
}

test.describe('com agenda conectada', () => {
  test.use({ calendar: seed })

  test('cria um horário pelo formulário e o card aparece na semana', async ({ page }) => {
    await page.goto('/agenda')
    await expect(page.locator('.ag-card', { hasText: 'Dentista' })).toBeVisible()
    // clique numa célula do dia atual abre o formulário
    await page.locator('.vuecal__cell--today').first().click({ position: { x: 20, y: 200 } })
    const dialog = page.getByRole('dialog', { name: 'Novo horário de treino' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Criar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.locator('.ag-card.is-live, .ag-card:not(.personal)').first()).toBeVisible()
    await expect(page.locator('.ag-ev--mine .ag-card')).toHaveCount(1)
  })

  test('evento pessoal não é arrastável e o chip offline não aparece online', async ({ page }) => {
    await page.goto('/agenda')
    const personal = page.locator('.vuecal__event.ag-ev--personal')
    await expect(personal).toBeVisible()
    await expect(personal).not.toHaveAttribute('draggable', 'true')
    await expect(page.locator('.ag-chip.warn')).toHaveCount(0)
    await expect(page.getByText('Conecte o Google Agenda')).toHaveCount(0)
  })

  test('arrastar na grade cria um único formulário com o intervalo arrastado', async ({ page }) => {
    await page.goto('/agenda')
    const cell = page.locator('.vuecal__cell--today').first()
    const box = (await cell.boundingBox())!
    const view = (await page.locator('.vuecal__scrollable').first().boundingBox())!
    const y = view.y + 120
    await page.mouse.move(box.x + 30, y)
    await page.mouse.down()
    await page.mouse.move(box.x + 30, y + 60, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    // eslint-disable-next-line playwright/no-wait-for-timeout -- janela do clique que sucede o arrasto
    await page.waitForTimeout(500)
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(page.getByLabel('Duração')).not.toHaveValue('30')
  })

  test('botão Novo horário abre o formulário', async ({ page }) => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Novo horário' }).click()
    await expect(page.getByRole('dialog', { name: 'Novo horário de treino' })).toBeVisible()
  })

  test('Esc fecha o formulário', async ({ page }) => {
    await page.goto('/agenda')
    await page.locator('.vuecal__cell--today').first().click({ position: { x: 20, y: 200 } })
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
  })
})

test.describe('desconectada', () => {
  test.use({ calendar: { ...seed, events: [], tokenState: 'disconnected' } })

  test('mostra o cartão para conectar', async ({ page }) => {
    await page.goto('/agenda')
    await expect(page.getByText('Conecte o Google Agenda para ver sua rotina e marcar treinos.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Conectar Google Agenda' })).toBeVisible()
  })
})

test('sem semente, a agenda real mostra o aviso de indisponível ou conexão', async ({ page }) => {
  await page.goto('/agenda')
  await expect(page.getByText(/Agenda indisponível neste ambiente\.|Conecte o Google Agenda/)).toBeVisible()
})

// Último dia do mês: cai na última semana da grade, fora da janela da semana atual ±7 dias
const nowD = new Date()
const gridEnd = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0)

test.describe('mês', () => {
  test.use({
    calendar: {
      ...seed,
      events: [{
        id: 'm1', calendarId: 'primary', title: 'Fim da grade', color: '#3b82f6', trailId: null, extra: false,
        recurringEventId: null, editable: false,
        start: new Date(gridEnd.getFullYear(), gridEnd.getMonth(), gridEnd.getDate(), 10),
        end: new Date(gridEnd.getFullYear(), gridEnd.getMonth(), gridEnd.getDate(), 11),
      }],
    },
  })

  test('Semana → Mês recarrega e mostra evento da última semana da grade', async ({ page }) => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Mês' }).click()
    await expect(page.locator('.ag-card', { hasText: 'Fim da grade' }).first()).toBeVisible()
  })
})
