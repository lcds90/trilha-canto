// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import router from './index'
import { peekLinkedTrail } from '@/lib/trailLink'
import { useStartScreen } from '@/composables/useStartScreen'

describe('link da trilha', () => {
  it('/?trilha=t2 abre o Foco, guarda a trilha e pula a tela de escolha', async () => {
    localStorage.clear()
    setActivePinia(createPinia())
    await router.push('/?trilha=t2')
    expect(router.currentRoute.value.name).toBe('foco')
    expect(router.currentRoute.value.query).toEqual({})
    expect(peekLinkedTrail()).toBe('t2')
    expect(useStartScreen().startedToday()).toBe(true)
  })
})
