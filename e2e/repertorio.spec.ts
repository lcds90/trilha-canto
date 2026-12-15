import { test, expect, type CalendarSeed } from './fixtures'

const start = new Date(); start.setHours(13, 0, 0, 0)
const end = new Date(); end.setHours(15, 0, 0, 0)
const seed: CalendarSeed = {
  trailCalendarId: 'trail',
  calendars: [{ id: 'primary', summary: 'Pessoal', color: '#99e2e6', primary: true, isTrail: false }, { id: 'trail', summary: 'Trilha Musical', color: '#8b5cf6', primary: false, isTrail: true }],
  events: [{
    id: 'aula', calendarId: 'primary', title: 'Curso de Violão', start, end, color: '#99e2e6',
    trailId: null, extra: false, recurringEventId: 'serie', editable: false,
  }],
}

test.describe('músicas do evento', () => {
  test.use({ calendar: seed })

  test('adiciona uma música à aula, ela fica na etapa Repertório e abre no Foco', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/agenda')
    const open = async () => { await page.getByRole('button', { name: 'Curso de Violão' }).last().click(); await page.getByRole('dialog').getByRole('button', { name: 'Músicas', exact: true }).click() }
    await open()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Violão', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await dialog.getByLabel('Buscar ou adicionar música').fill('Asa Branca')
    await dialog.getByRole('button', { name: 'Adicionar “Asa Branca”' }).click()
    await expect(dialog.getByRole('checkbox', { name: 'Asa Branca' })).toBeChecked()

    await dialog.getByRole('button', { name: 'Fechar' }).click()
    await open()
    await expect(dialog.getByRole('checkbox', { name: 'Asa Branca' })).toBeChecked()

    await dialog.getByRole('button', { name: 'Abrir Asa Branca' }).click()
    await expect(page).toHaveURL(/\/foco/)
    await expect(page.getByText('Asa Branca').first()).toBeVisible()
  })

  for (const [name, width, height] of [['desktop', 1280, 800], ['celular', 390, 844]] as const) {
    test(`o detalhe não muda de tamanho ao trocar de instrumento (${name})`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/agenda')
      await page.getByRole('button', { name: 'Curso de Violão' }).last().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Músicas', exact: true }).click()
      const dialog = page.getByRole('dialog')
      // offsetHeight ignora a animação de entrada (transform)
      const size = () => dialog.evaluate((el: HTMLElement) => el.offsetHeight)
      const before = await size()
      await dialog.getByRole('button', { name: 'Canto', exact: true }).click()
      await expect(dialog.getByText('Interpretação e dinâmicas')).toBeVisible()
      expect(await size()).toBe(before)
    })
  }

  test('avisa quando nada está marcado e quando a lista está vazia', async ({ page }) => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Curso de Violão' }).last().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Músicas', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('status')).toHaveText('Nenhuma música marcada para esta aula.')
    await dialog.getByRole('checkbox', { name: 'Música do dia' }).check()
    await expect(dialog.getByRole('status')).toHaveText('1 música nesta aula.')
  })

  test('busca filtra sem acento, Enter não duplica e há atalho para o repertório todo', async ({ page }) => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Curso de Violão' }).last().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Músicas', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const field = dialog.getByLabel('Buscar ou adicionar música')
    await field.fill('musica do')
    await expect(dialog.getByRole('checkbox')).toHaveCount(1)
    await field.fill('musica do dia')
    await expect(dialog.getByRole('button', { name: /^Adicionar/ })).toHaveCount(0)
    await field.press('Enter')
    await expect(dialog.getByRole('checkbox', { name: 'Música do dia' })).toBeChecked()

    await field.fill('Wave')
    await field.press('Enter')
    await expect(field).toHaveValue('')
    await expect(dialog.getByRole('checkbox', { name: 'Wave' })).toBeChecked()

    await dialog.getByRole('button', { name: 'Abrir repertório' }).click()
    await expect(page).toHaveURL(/\/foco/)
    await expect(page.getByText('Wave').first()).toBeVisible()
  })

  test('Repetir toca a música de novo ao terminar e fica salvo no card', async ({ page }) => {
    // player do YouTube falso: registra os comandos e deixa o teste disparar o fim
    await page.addInitScript(() => {
      type State = { events: { onStateChange(e: { data: number }): void; onReady(e: object): void } }
      const w = window as unknown as { __yt: string[]; __end(): void; YT: object }
      w.__yt = []
      w.YT = {
        PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
        Player: class {
          constructor(_el: unknown, o: State) {
            w.__end = () => o.events.onStateChange({ data: 0 })
            setTimeout(() => o.events.onReady({}))
          }
          playVideo() { w.__yt.push('play') }
          pauseVideo() {}
          seekTo(t: number) { w.__yt.push('seek:' + t) }
          setVolume() {}
          getDuration() { return 120 }
          getCurrentTime() { return 0 }
          destroy() {}
        },
      }
    })
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Curso de Violão' }).last().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Músicas', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Buscar ou adicionar música').fill('Wave')
    await dialog.getByLabel('Link da música').fill('https://youtu.be/dQw4w9WgXcQ')
    await dialog.getByRole('button', { name: 'Adicionar “Wave”' }).click()
    await dialog.getByRole('listitem').filter({ hasText: 'Wave' }).getByRole('button', { name: 'Abrir' }).click()

    const loop = page.getByRole('button', { name: 'Repetir música' })
    await loop.click()
    await expect(loop).toHaveAttribute('aria-pressed', 'true')
    await page.evaluate(() => { const w = window as unknown as { __yt: string[]; __end(): void }; w.__yt.length = 0; w.__end() })
    await expect.poll(() => page.evaluate(() => (window as unknown as { __yt: string[] }).__yt.join())).toContain('seek:0,play')
    await page.waitForTimeout(2000) // o auto-avanço esperaria 1,5 s
    await expect(page.getByRole('button', { name: 'Repetir música' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('Novo horário já leva as músicas marcadas e uma nova', async ({ page }) => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Novo horário' }).click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Início').fill('16:00')
    await form.getByLabel('Nova música').fill('Wave')
    await form.getByLabel('Nova música').press('Enter')
    await expect(form.getByRole('checkbox', { name: 'Wave' })).toBeChecked()
    const trail = await form.getByLabel('Trilha').locator('option:checked').innerText()
    await form.getByRole('button', { name: 'Criar' }).click()

    await expect(form).toBeHidden()
    await page.getByRole('button', { name: trail }).last().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Músicas', exact: true }).click()
    await expect(page.getByRole('dialog').getByRole('checkbox', { name: 'Wave' })).toBeChecked()
  })
})
