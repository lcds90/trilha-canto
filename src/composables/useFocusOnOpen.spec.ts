// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import type { AgendaEvent } from '@/types'

vi.mock('@/lib/firebase', () => ({ auth: { currentUser: null }, db: {} }))

import { setCalendarDeps, useCalendarStore } from '@/stores/calendar'
import { useAppPrefs } from './useAppPrefs'
import { useFocusOnOpen } from './useFocusOnOpen'
import { ref } from 'vue'

const Screen = { render: () => null }
function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', redirect: '/agenda' },
      { path: '/agenda', name: 'agenda', component: Screen },
      { path: '/foco', name: 'foco', component: Screen },
      { path: '/planos', name: 'planos', component: Screen },
    ],
  })
}
function slotNow(): AgendaEvent {
  const now = Date.now()
  return {
    id: 's', calendarId: 'trail', title: 'Canto', start: new Date(now - 600_000), end: new Date(now + 1800_000),
    color: '#000', trailId: 't1', extra: false, recurringEventId: null, editable: true,
  }
}
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  setCalendarDeps({ auth: { state: ref('connected') }, api: {} } as never)
  useCalendarStore().trailCalendarId = 'trail'
})

describe('useFocusOnOpen', () => {
  it('horários chegam depois da abertura em "/": vai para o Foco', async () => {
    const router = makeRouter()
    useFocusOnOpen(router)
    await router.push('/')
    await flush()
    expect(router.currentRoute.value.name).toBe('agenda')
    useCalendarStore().events = [slotNow()]
    await flush()
    expect(router.currentRoute.value.name).toBe('foco')
  })

  it('pessoa navegou antes dos horários chegarem: não redireciona', async () => {
    const router = makeRouter()
    useFocusOnOpen(router)
    await router.push('/')
    await flush()
    await router.push('/planos')
    await router.push('/agenda')
    useCalendarStore().events = [slotNow()]
    await flush()
    expect(router.currentRoute.value.name).toBe('agenda')
  })

  it('confere uma vez só e respeita a preferência', async () => {
    useAppPrefs().setFocusOnOpen(false)
    const router = makeRouter()
    useFocusOnOpen(router)
    await router.push('/')
    useCalendarStore().events = [slotNow()]
    await flush()
    expect(router.currentRoute.value.name).toBe('agenda')
    useAppPrefs().setFocusOnOpen(true)
    useCalendarStore().events = []
    await flush()
    useCalendarStore().events = [slotNow()]
    await flush()
    expect(router.currentRoute.value.name).toBe('agenda')
  })

  it('abertura direta em /agenda (sem "/") não redireciona', async () => {
    const router = makeRouter()
    useFocusOnOpen(router)
    await router.push('/agenda')
    useCalendarStore().events = [slotNow()]
    await flush()
    expect(router.currentRoute.value.name).toBe('agenda')
  })
})
