import { notesBetween, parseReleaseItems, type ReleaseItem } from '@/data/releaseNotes'
import { ref } from 'vue'
import { compareVersions } from '@/lib/version'

/**
 * Atualização obrigatória (singleton de módulo).
 * Lê /version.json direto da rede e bloqueia o app quando a versão em execução
 * está abaixo da mínima publicada. Sem rede, segue liberado: o app é offline-first.
 */

const currentVersion = __APP_VERSION__
const requiredVersion = ref<string | null>(null)
// Versão publicada no servidor (para mostrar "→ nova versão" no aviso de atualização)
const latestVersion = ref<string | null>(null)
// Novidades da versão publicada (version.json), exibidas na tela de atualização
const latestNotes = ref<ReleaseItem[]>([])
const mustUpdate = ref(false)
const updating = ref(false)
const updateError = ref<string | null>(null)
let initialized = false

async function check() {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const { version, minVersion, notes, history } = (await res.json()) as {
      version?: string; minVersion?: string; notes?: unknown; history?: { version: string; items: unknown }[]
    }
    if (version) latestVersion.value = version
    const missed = Array.isArray(history) ? notesBetween(history, currentVersion) : []
    latestNotes.value = missed.length ? missed.flatMap(n => parseReleaseItems(n.items)) : parseReleaseItems(notes)
    if (!minVersion) return
    requiredVersion.value = minVersion
    mustUpdate.value = compareVersions(currentVersion, minVersion) < 0
  } catch {
    // Offline ou version.json ausente: não bloqueia a prática
  }
}

export function initForceUpdate() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  // Pré-visualização em dev: /?forcar-atualizacao
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('forcar-atualizacao')) {
    requiredVersion.value = '9.9.9'
    mustUpdate.value = true
    return
  }
  // Pré-visualização em dev do aviso de nova versão: /?nova-versao
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('nova-versao')) {
    latestVersion.value = '9.9.9'
    latestNotes.value = ['Exemplo de novidade da nova versão.', 'Outra melhoria para a prática.']
    return
  }
  if (!import.meta.env.PROD) return

  check()
  // O PWA instalado fica dias aberto: confere de novo ao voltar para o app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
}

export function useForceUpdate() {
  async function applyForcedUpdate() {
    if (updating.value) return
    updating.value = true
    updateError.value = null
    try {
      if (!navigator.onLine) throw new Error('offline')
      const reg = await navigator.serviceWorker?.getRegistration()
      if (reg) {
        await reg.update()
        const waiting = reg.waiting ?? reg.installing
        if (waiting) {
          // Recarrega quando o novo SW assumir; fallback se o evento não vier
          navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
          waiting.postMessage({ type: 'SKIP_WAITING' })
          setTimeout(() => location.reload(), 4000)
          return
        }
      }
      location.reload()
    } catch {
      updating.value = false
      updateError.value = 'Sem conexão. Conecte-se à internet e tente de novo.'
    }
  }

  return { currentVersion, requiredVersion, latestVersion, latestNotes, mustUpdate, updating, updateError, applyForcedUpdate, refreshVersion: check }
}
