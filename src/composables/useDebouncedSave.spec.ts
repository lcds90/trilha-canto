import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useDebouncedSave } from './useDebouncedSave'

describe('useDebouncedSave', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('agrupa várias digitações em um único salvamento', () => {
    const save = vi.fn()
    const s = useDebouncedSave(save, 1000)
    s.schedule('a'); vi.advanceTimersByTime(500)
    s.schedule('ab'); vi.advanceTimersByTime(500)
    s.schedule('abc')
    expect(save).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('abc')
  })

  it('flush salva na hora e não salva de novo depois', () => {
    const save = vi.fn()
    const s = useDebouncedSave(save, 1000)
    s.schedule('x')
    s.flush()
    expect(save).toHaveBeenCalledWith('x')
    vi.advanceTimersByTime(2000)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('flush sem pendência não salva', () => {
    const save = vi.fn()
    useDebouncedSave(save).flush()
    expect(save).not.toHaveBeenCalled()
  })

  it('cancel descarta a pendência', () => {
    const save = vi.fn()
    const s = useDebouncedSave(save, 1000)
    s.schedule('x'); s.cancel()
    vi.advanceTimersByTime(2000)
    expect(save).not.toHaveBeenCalled()
  })
})
