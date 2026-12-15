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

/** O padrão é Dia · Relógio; estes testes partem da grade semanal. */
const openOnWeek = () => { localStorage.setItem('trilha-musical-agenda-view:v1', 'week') }

test.describe('com agenda conectada', () => {
  test.use({ calendar: seed })

  test.beforeEach(async ({ page }) => { await page.addInitScript(openOnWeek) })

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

  test('a grade do dia abre nas 07:00 ao voltar do Relógio', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Dia', exact: true }).click()
    await page.getByRole('button', { name: 'Relógio' }).click()
    await page.getByRole('button', { name: 'Mês' }).click()
    await page.getByRole('button', { name: 'Dia', exact: true }).click()
    await page.getByRole('button', { name: 'Grade' }).click()
    await expect.poll(() => page.locator('.vuecal__scrollable').first().evaluate((el) => el.scrollTop)).toBeGreaterThan(300)
  })

  test('no celular o cabeçalho fica e só o corpo rola', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/agenda')
    for (const v of ['Semana', 'Mês', 'Dia']) {
      await page.getByRole('button', { name: v, exact: true }).click()
      await expect.poll(() => page.locator('.app-scroll').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
      await expect(page.locator('.ag-head')).toBeInViewport()
    }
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

// Mês fixo (março de 2027, grade de 1 mar a 4 abr): evento na última semana, longe do âncora 15/mar
test.describe('mês', () => {
  test.beforeEach(async ({ page }) => { await page.addInitScript(openOnWeek) })

  test.use({
    calendar: {
      ...seed,
      events: [{
        id: 'm1', calendarId: 'primary', title: 'Fim da grade', color: '#3b82f6', trailId: null, extra: false,
        recurringEventId: null, editable: false,
        start: new Date(2027, 2, 31, 10), end: new Date(2027, 2, 31, 11),
      }],
    },
  })

  test('Semana → Mês recarrega e mostra evento da última semana da grade', async ({ page }) => {
    await page.goto('/agenda?data=2027-03-15')
    await page.getByRole('button', { name: 'Mês' }).click()
    await expect(page.locator('.ag-card', { hasText: 'Fim da grade' }).first()).toBeVisible()
  })
})

test.describe('celular com a lista cheia', () => {
  test.use({
    calendar: {
      ...seed,
      events: Array.from({ length: 40 }, (_, i) => ({
        id: `n${i}`, calendarId: 'primary', title: `Compromisso ${i + 1}`, color: '#3b82f6', trailId: null, extra: false,
        recurringEventId: null, editable: false, start: at(6, i * 15), end: at(6, i * 15 + 15),
      })),
    },
  })

  test('Semana e Mês rolam só a lista, com o cabeçalho no lugar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/agenda')
    for (const v of ['Semana', 'Mês']) {
      await page.getByRole('button', { name: v, exact: true }).click()
      const head = (await page.locator('.ag-head').boundingBox())!.y
      const list = page.locator('.al')
      await list.getByText('Compromisso 40').scrollIntoViewIfNeeded()
      await expect(list.getByText('Compromisso 40')).toBeInViewport()
      expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      expect((await page.locator('.ag-head').boundingBox())!.y).toBe(head)
      expect(await page.locator('.app-scroll').evaluate((el) => el.scrollTop)).toBe(0)
    }
  })
})

test.describe('horário em andamento', () => {
  test.use({
    calendar: {
      ...seed,
      events: [{
        id: 't1', calendarId: 'trail', title: 'Treino agora', color: '#8b5cf6', trailId: null, extra: false,
        recurringEventId: null, editable: true, start: new Date(Date.now() - 600000), end: new Date(Date.now() + 1800000),
      }],
    },
  })

  test('sem preferência abre em Dia · Relógio e o detalhe leva ao treino', async ({ page }) => {
    await page.goto('/agenda')
    await expect(page.getByRole('button', { name: 'Relógio' })).toHaveAttribute('aria-pressed', 'true')
    await page.locator('.clock .arc').first().click()
    await page.getByRole('button', { name: 'Iniciar treino' }).click()
    await expect(page).toHaveURL(/\/foco/)
  })
})
