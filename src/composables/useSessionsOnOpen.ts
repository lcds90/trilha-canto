import { watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'

/**
 * Verificações de sessão na abertura, depois do login:
 * - horário que venceu com o app fechado é encerrado por tempo (até o fim planejado);
 * - sessões perdidas são registradas uma vez por conta, só quando a leitura do Google deu certo
 *   (senão tenta de novo quando a agenda reconectar ou a agenda da trilha mudar).
 */
export function useSessionsOnOpen(): void {
  const authStore = useAuthStore()
  const calendarStore = useCalendarStore()
  const sessionsStore = useSessionsStore()

  let expiredCheckedUid: string | null = null
  watch(() => [authStore.user?.uid ?? null, authStore.ready] as const, ([uid, ready]) => {
    if (!uid) { expiredCheckedUid = null; return }
    if (!ready || expiredCheckedUid === uid) return
    expiredCheckedUid = uid
    sessionsStore.finishIfExpired().catch((e) => console.error('Falha ao encerrar o treino vencido', e))
  }, { immediate: true })

  let backfilledUid: string | null = null
  let running = false
  watch(
    () => [authStore.user?.uid ?? null, authStore.ready, calendarStore.tokenState, calendarStore.trailCalendarId] as const,
    ([uid, ready, token]) => {
      if (!uid) { backfilledUid = null; return }
      if (!ready || token !== 'connected' || backfilledUid === uid || running) return
      running = true
      sessionsStore.backfillMissed()
        .then((n) => { if (n !== null) backfilledUid = uid })
        .catch((e) => console.error('Falha ao registrar sessões perdidas', e))
        .finally(() => { running = false })
    },
    { immediate: true },
  )
}
