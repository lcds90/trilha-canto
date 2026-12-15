// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import YouTubePlayer from './YouTubePlayer.vue'

vi.mock('@/lib/ytCache', () => ({ reportPlayerMeta: vi.fn(() => Promise.resolve()) }))

let app: App | null = null
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; delete (window as { YT?: unknown }).YT })

async function mount(autoplay: boolean) {
  const api = { loadVideoById: vi.fn(), cueVideoById: vi.fn(), playVideo: vi.fn(), destroy: vi.fn(), getDuration: () => 90 }
  let events!: { onReady: (e: unknown) => void; onStateChange: (e: { data: number }) => void }
  const Player = vi.fn(function (_el: unknown, opts: { events: typeof events }) { events = opts.events; return api })
  ;(window as { YT?: unknown }).YT = { Player, PlayerState: { ENDED: 0, PLAYING: 1, CUED: 5 } }
  const props = reactive({ videoId: 'a', autoplay })
  const onReady = vi.fn()
  app = createApp({ render: () => h(YouTubePlayer, { ...props, onReady }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await nextTick()
  return { api, Player, props, onReady, events: () => events }
}

describe('YouTubePlayer: troca de vídeo', () => {
  it('reaproveita o mesmo player e toca o próximo (mantém a tela cheia)', async () => {
    const { api, Player, props, onReady, events } = await mount(true)
    events().onReady({})
    props.videoId = 'b'
    await nextTick()
    expect(api.loadVideoById).toHaveBeenCalledWith('b')
    expect(api.destroy).not.toHaveBeenCalled()
    expect(Player).toHaveBeenCalledTimes(1)
    // avisa de novo para o card novo receber duração e volume
    events().onStateChange({ data: 1 })
    expect(onReady).toHaveBeenCalledTimes(2)
  })
  it('sem autoplay, só carrega sem tocar', async () => {
    const { api, props, events } = await mount(false)
    events().onReady({})
    props.videoId = 'b'
    await nextTick()
    expect(api.cueVideoById).toHaveBeenCalledWith('b')
    expect(api.loadVideoById).not.toHaveBeenCalled()
  })
  it('troca antes de o player ficar pronto é aplicada no onReady', async () => {
    const { api, Player, props, events } = await mount(false)
    props.videoId = 'b'
    await nextTick()
    events().onReady({})
    expect(api.cueVideoById).toHaveBeenCalledWith('b')
    expect(Player).toHaveBeenCalledTimes(1)
  })
})
