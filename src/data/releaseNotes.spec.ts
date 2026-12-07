import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { RELEASE_NOTES } from './releaseNotes'
import { compareVersions } from '@/lib/version'

describe('RELEASE_NOTES', () => {
  it('a primeira entrada é a versão atual do package.json', () => {
    expect(RELEASE_NOTES[0]?.version).toBe(pkg.version)
  })
  it('está em ordem decrescente, sem versões repetidas e com itens', () => {
    for (let i = 1; i < RELEASE_NOTES.length; i++)
      expect(compareVersions(RELEASE_NOTES[i - 1]!.version, RELEASE_NOTES[i]!.version)).toBeGreaterThan(0)
    for (const n of RELEASE_NOTES) {
      expect(n.items.length).toBeGreaterThan(0)
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })
  it('todos os itens são tipados (feat verde / fix vermelho)', () => {
    for (const it of RELEASE_NOTES.flatMap(n => n.items)) {
      expect(typeof it).toBe('object')
      expect(['feat', 'fix']).toContain((it as { kind: string }).kind)
    }
  })
})
