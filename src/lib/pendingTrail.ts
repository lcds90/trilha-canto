import type { DefaultTrailKey } from '@/types'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'

/** Trilha escolhida na vitrine do login, aplicada depois que o usuário entra. */
export const PENDING_TRAIL_KEY = 'trilha-canto:pending-trail'

function isDefaultTrailKey(v: string): v is DefaultTrailKey {
  return Object.prototype.hasOwnProperty.call(TRAIL_TEMPLATES, v)
}

export function setPendingTrail(key: DefaultTrailKey): void {
  try { sessionStorage.setItem(PENDING_TRAIL_KEY, key) } catch { /* armazenamento indisponível */ }
}

export function clearPendingTrail(): void {
  try { sessionStorage.removeItem(PENDING_TRAIL_KEY) } catch { /* armazenamento indisponível */ }
}

/** Lê a escolha pendente, valida contra os templates e a apaga. */
export function takePendingTrail(): DefaultTrailKey | null {
  try {
    const raw = sessionStorage.getItem(PENDING_TRAIL_KEY)
    sessionStorage.removeItem(PENDING_TRAIL_KEY)
    return raw && isDefaultTrailKey(raw) ? raw : null
  } catch {
    return null
  }
}
