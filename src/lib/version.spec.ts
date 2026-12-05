import { describe, expect, it } from 'vitest'
import { compareVersions } from './version'

describe('compareVersions', () => {
  it('ordena por major, minor e patch', () => {
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0)
    expect(compareVersions('1.2.3+abc1234', '1.2.3')).toBe(0)
    expect(compareVersions('1.2.3+abc', '1.2.4')).toBeLessThan(0)
    expect(compareVersions('1.2.3', '1.3.0')).toBeLessThan(0)
    expect(compareVersions('2.0.0', '1.9.9')).toBeGreaterThan(0)
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0)
  })
  it('trata segmentos ausentes como zero', () => {
    expect(compareVersions('1.2', '1.2.0')).toBe(0)
  })
})
