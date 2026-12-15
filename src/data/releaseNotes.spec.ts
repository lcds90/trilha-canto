import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { notesBetween, RELEASE_NOTES } from './releaseNotes'
import { compareVersions } from '@/lib/version'

describe('minAppVersion', () => {
  // Versões antes da 6.2 não reconhecem o treino ligado ao horário e gravariam "Perdido" por cima
  it('bloqueia as versões que contariam o mesmo horário como feito e perdido', () => {
    expect(compareVersions(pkg.minAppVersion, '6.2.0')).toBeGreaterThanOrEqual(0)
  })
})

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

describe('notesBetween', () => {
  const list = ['5.0.0', '4.2.0', '4.1.1', '4.0.0'].map(version => ({ version }))

  it('traz todas as versões entre a vista e a atual, não só a última', () => {
    expect(notesBetween(list, '4.0.0', '5.0.0').map(n => n.version)).toEqual(['5.0.0', '4.2.0', '4.1.1'])
  })

  it('ignora o que está acima da versão atual e não repete a já vista', () => {
    expect(notesBetween(list, '4.1.1', '4.2.0').map(n => n.version)).toEqual(['4.2.0'])
    expect(notesBetween(list, '5.0.0', '5.0.0')).toEqual([])
  })
})
