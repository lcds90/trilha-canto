import { onScopeDispose, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { getLocalDayISO } from '@/lib/date'

/**
 * Na abertura, depois do login:
 * - envia os treinos que ficaram na fila (de novo ao reconectar a agenda ou voltar a rede);
 * - sessões perdidas são registradas uma vez por conta, só quando a leitura do Google deu certo
 *   (senão tenta de novo quando a agenda reconectar ou a agenda da trilha mudar).
 */
export function useSessionsOnOpen(): void {
  const authStore = useAuthStore()
  const calendarStore = useCalendarStore()
  const sessionsStore = useSessionsStore()

  const send = () => {
    if (authStore.user && authStore.ready) void sessionsStore.flush().then(() => sessionsStore.refreshDay(getLocalDayISO()))
  }
  watch(
    () => [authStore.user?.uid ?? null, authStore.ready, calendarStore.tokenState, calendarStore.trailCalendarId] as const,
    send,
    { immediate: true },
  )
  window.addEventListener('online', send)
  onScopeDispose(() => window.removeEventListener('online', send))

  let backfilledUid: string | null = null
  let running = false
  watch(
    () => [authStore.user?.uid ?? null, authStore.ready, calendarStore.tokenState, calendarStore.trailCalendarId] as const,
    ([uid, ready, token]) => {
      if (!uid) { backfilledUid = null; return }
      if (!ready || token !== 'connected' || backfilledUid === uid || running) return
      running = true
      // A fila vai antes: um treino ainda não enviado não pode virar "Perdido"
      sessionsStore.flush()
        .then(() => sessionsStore.backfillMissed())
        .then(async (n) => {
          if (n === null) return
          backfilledUid = uid
          if (await sessionsStore.queueMissingLinks()) await sessionsStore.flush()
        })
        .catch((e) => console.error('Falha ao registrar sessões perdidas', e))
        .finally(() => { running = false })
    },
    { immediate: true },
  )
}
