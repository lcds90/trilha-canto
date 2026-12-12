import { watch } from 'vue'
import type { Router } from 'vue-router'
import { useCalendarStore } from '@/stores/calendar'
import { useAppPrefs } from '@/composables/useAppPrefs'
import { currentSlot } from '@/lib/schedule'

/**
 * A rota '/' decide Foco/Agenda na hora, com o que já houver em memória (às vezes nada).
 * Se a abertura caiu na Agenda e os horários chegam depois (cache ou primeira leitura),
 * confere uma única vez: há horário agora e a preferência permite → vai para o Foco.
 * Nunca redireciona depois que a pessoa navegou.
 */
export function useFocusOnOpen(router: Router): void {
  const calendar = useCalendarStore()
  const { focusOnOpen } = useAppPrefs()

  void router.isReady().then(() => {
    const initial = router.currentRoute.value
    if (initial.name !== 'agenda' || initial.redirectedFrom?.path !== '/') return
    let navigated = false
    let done = false
    const stopNav = router.afterEach((to) => { if (to.fullPath !== initial.fullPath) navigated = true })
    const stop = watch(
      () => calendar.events.length > 0,
      (has) => {
        if (!has || done) return
        done = true
        stopNav()
        queueMicrotask(() => stop())
        if (navigated || !focusOnOpen.value || router.currentRoute.value.name !== 'agenda') return
        if (currentSlot(calendar.trailEvents, new Date())) void router.replace('/foco')
      },
      { immediate: true },
    )
  })
}
