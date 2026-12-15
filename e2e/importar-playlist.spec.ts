import type { Page, Route } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * Importar playlist: YouTube Data API e Gemini (Firebase AI Logic) são mockados,
 * então o teste valida o fluxo da UI sem rede e sem gastar cota.
 */

const VIDEOS = [
  { id: 'resp000001a', title: 'Breathing Exercises 10 min', duration: 'PT10M25S' },
  { id: 'aquec00001b', title: 'Quick Vocal Warm-Up', duration: 'PT14M20S' },
  { id: 'karaoke001c', title: 'Karaoke Palpite - Vanessa Rangel', duration: 'PT3M58S' },
  { id: 'original01d', title: 'Palpite', duration: 'PT3M53S' },
]

const AI_GROUPS = {
  groups: [
    { stageId: 'respiracao', name: 'Respiração guiada', items: [{ videoId: 'resp000001a', role: 'video' }] },
    { stageId: 'aquecimento-vocal', name: 'Aquecimento rápido', items: [{ videoId: 'aquec00001b', role: 'video' }] },
    {
      stageId: 'pratica',
      name: 'Palpite – Vanessa Rangel',
      items: [{ videoId: 'karaoke001c', role: 'video' }, { videoId: 'original01d', role: 'reference' }],
    },
  ],
}

async function mockYouTube(page: Page) {
  await page.route('**/youtube/v3/playlistItems**', (route: Route) =>
    route.fulfill({
      json: { pageInfo: { totalResults: VIDEOS.length }, items: VIDEOS.map(v => ({ contentDetails: { videoId: v.id } })) },
    }),
  )
  await page.route('**/youtube/v3/videos**', (route: Route) =>
    route.fulfill({
      json: {
        items: VIDEOS.map(v => ({ id: v.id, snippet: { title: v.title, channelTitle: 'Canal' }, contentDetails: { duration: v.duration } })),
      },
    }),
  )
}

async function mockAI(page: Page, ok: boolean) {
  await page.route('**/firebasevertexai.googleapis.com/**', (route: Route) =>
    ok
      ? route.fulfill({
          json: { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(AI_GROUPS) }] }, finishReason: 'STOP', index: 0 }] },
        })
      : route.fulfill({ status: 500, json: { error: { code: 500, message: 'falha simulada' } } }),
  )
}

async function openImport(page: Page) {
  await page.goto('/perfil')
  await page.getByRole('button', { name: 'Importar playlist' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importar playlist' })
  await expect(dialog).toBeVisible()
  return dialog
}

test('mostra o status de YouTube e IA ao abrir', async ({ page }) => {
  const dialog = await openImport(page)
  const status = dialog.getByRole('region', { name: 'Status da importação' })
  await expect(status).toContainText('YouTube')
  await expect(status).toContainText('Pronto para ler')
  await expect(status).toContainText(/IA\s*Disponível/)
})

test('recusa link sem playlist', async ({ page }) => {
  const dialog = await openImport(page)
  await dialog.getByLabel('Link da playlist').fill('https://youtu.be/abc')
  await dialog.getByRole('button', { name: 'Ler', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('list=')
})

test('classifica com IA, permite revisar e adiciona nas etapas', async ({ page }) => {
  await mockYouTube(page)
  await mockAI(page, true)
  const dialog = await openImport(page)

  await dialog.getByLabel('Link da playlist').fill('https://www.youtube.com/playlist?list=PLe2eTeste')
  await dialog.getByRole('button', { name: 'Ler', exact: true }).click()

  await expect(dialog.getByText('4 vídeos · 3 exercícios sugeridos')).toBeVisible()
  await expect(dialog.getByLabel('Nome do exercício 3')).toHaveValue('Palpite – Vanessa Rangel')
  await expect(dialog.getByText('referência', { exact: true })).toBeVisible()

  // Revisão: pula o aquecimento e move a respiração para Vocalizes
  await dialog.getByRole('checkbox', { name: 'Quick Vocal Warm-Up' }).uncheck()
  await dialog.getByLabel('Etapa de Respiração guiada').selectOption('vocalizes')
  await dialog.getByRole('button', { name: 'Adicionar 2' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByRole('status').filter({ hasText: 'adicionados' })).toHaveText('2 exercícios adicionados à rotina')

  // Persistiu na rotina local: Vocalizes e Repertório, nada em Aquecimento Vocal
  const routine = await page.evaluate(() => {
    const trails = JSON.parse(localStorage.getItem('trilha-musical-trails:v1')!) as {
      id: string
      nodes: { id: string; exercises: { name: string; media?: { type: string; url: string }[] }[] }[]
    }[]
    // A etapa guarda só referências: o conteúdo vem dos itens
    const items = JSON.parse(localStorage.getItem('trilha-musical-items:v1')!)
    return trails.find(t => t.id === 'canto-essencial')!.nodes
      .map(n => ({ ...n, exercises: n.exercises.map(e => ({ ...e, ...items[(e as unknown as { itemId: string }).itemId] })) }))
  })
  const names = (id: string) => routine.find(n => n.id === id)!.exercises.map(e => e.name)
  expect(names('vocalizes')).toContain('Respiração guiada')
  expect(names('aquecimento-vocal')).not.toContain('Aquecimento rápido')
  const palpite = routine.find(n => n.id === 'pratica')!.exercises.find(e => e.name === 'Palpite – Vanessa Rangel')!
  expect(palpite.media!.map(m => m.type)).toEqual(['video', 'reference'])
  expect(palpite.media![0]!.url).toBe('https://www.youtube.com/watch?v=karaoke001c')
})

test('sem IA, coloca tudo em Repertório e avisa', async ({ page }) => {
  await mockYouTube(page)
  await mockAI(page, false)
  const dialog = await openImport(page)

  await dialog.getByLabel('Link da playlist').fill('https://www.youtube.com/watch?v=x&list=PLe2eTeste')
  await dialog.getByRole('button', { name: 'Ler', exact: true }).click()

  await expect(dialog.getByText('4 vídeos · 4 exercícios sugeridos')).toBeVisible()
  await expect(dialog.getByText(/A IA não respondeu: todos os vídeos foram para "Repertório"/)).toBeVisible()
  for (const select of await dialog.locator('select').all()) await expect(select).toHaveValue('pratica')
})

test('mobile abre em tela cheia', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const dialog = await openImport(page)
  // Ocupa a área visível inteira (largura sem a barra de rolagem da página)
  // Espera a animação de entrada (translateY) terminar
  await expect.poll(async () => (await dialog.boundingBox())!.y).toBe(0)
  const box = (await dialog.boundingBox())!
  const vw = await page.evaluate(() => document.documentElement.clientWidth)
  expect(box.x).toBe(0)
  expect(box.width).toBe(vw)
  expect(box.height).toBe(844)
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeInViewport()
})
