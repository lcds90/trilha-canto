import { beforeEach, describe, expect, it } from 'vitest'
import { PENDING_TRAIL_KEY, clearPendingTrail, setPendingTrail, takePendingTrail } from './pendingTrail'

describe('pendingTrail', () => {
  beforeEach(() => sessionStorage.clear())

  it('devolve a chave válida uma única vez', () => {
    setPendingTrail('piano-essencial')
    expect(sessionStorage.getItem(PENDING_TRAIL_KEY)).toBe('piano-essencial')
    expect(takePendingTrail()).toBe('piano-essencial')
    expect(takePendingTrail()).toBeNull()
  })

  it('chave inválida devolve null sem lançar erro e é apagada', () => {
    sessionStorage.setItem(PENDING_TRAIL_KEY, 'bateria-essencial')
    expect(() => takePendingTrail()).not.toThrow()
    expect(sessionStorage.getItem(PENDING_TRAIL_KEY)).toBeNull()
  })

  it('chave herdada do Object.prototype é inválida', () => {
    sessionStorage.setItem(PENDING_TRAIL_KEY, 'toString')
    expect(takePendingTrail()).toBeNull()
  })

  it('sem nada pendente devolve null', () => {
    expect(takePendingTrail()).toBeNull()
  })

  it('clearPendingTrail apaga a escolha', () => {
    setPendingTrail('canto-essencial')
    clearPendingTrail()
    expect(takePendingTrail()).toBeNull()
  })
})
