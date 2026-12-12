import { computed, onMounted, ref, watch } from 'vue'
import type { AgendaEvent } from '@/types'
import { useCalendarStore } from '@/stores/calendar'
import { useSessionsStore } from '@/stores/sessions'
import { useTrailsStore } from '@/stores/trails'
import { useAppPrefs } from '@/composables/useAppPrefs'
import { currentSlot, nextSlot } from '@/lib/schedule'
import { useClock } from '@/composables/useClock'

// Memória da sessão do app: horários dispensados, entrados sozinhos e já encerrados por tempo
const dismissed = ref<Set<string>>(new Set())
const autoEntered = new Set<string>()
const timeEnded = new Set<string>()

/** Só para testes: zera a memória compartilhada entre instâncias. */
export function resetSessionTracker(): void {
  dismissed.value = new Set()
  autoEntered.clear()
  timeEnded.clear()
}

/**
 * Único ponto que inicia sessão: ativa a trilha do horário e encerra antes a que estiver em curso,
 * para não perdê-la. Fica fora do composable para a Agenda usar sem ligar o "entrar sozinho".
 */
export async function enterSlot(ev: AgendaEvent): Promise<void> {
  const sessions = useSessionsStore()
  if (ev.trailId) useTrailsStore().activate(ev.trailId)
  // Horário anterior já vencido encerra por tempo; o que ainda está em curso, manualmente
  if (sessions.active) {
    await sessions.finishIfExpired()
    if (sessions.active) await sessions.finish('manual')
  }
  sessions.start(ev)
}

/** Acompanha o horário em andamento, o próximo, conflitos e o fim por tempo da sessão ativa. */
export function useSessionTracker() {
  const calendar = useCalendarStore()
  const sessions = useSessionsStore()
  const trails = useTrailsStore()
  const { autoEnterSlot } = useAppPrefs()

  const now = useClock()

  const slot = computed<AgendaEvent | null>(() => currentSlot(calendar.trailEvents, now.value))
  const next = computed<AgendaEvent | null>(() => nextSlot(calendar.trailEvents, now.value))

  const conflict = computed(() => {
    const a = sessions.active
    const s = slot.value
    if (!a || !s) return false
    return !!s.trailId && trails.activeTrail?.id !== s.trailId
  })

  /** Horário a sugerir: em andamento, ainda não dispensado e sem sessão já ligada a ele. */
  const suggestion = computed<AgendaEvent | null>(() => {
    const s = slot.value
    if (!s || dismissed.value.has(s.id)) return null
    if (sessions.active?.eventId === s.id && !conflict.value) return null
    return s
  })

  async function enter(ev: AgendaEvent, mode: 'replace' | 'extra'): Promise<void> {
    if (mode === 'extra') {
      dismissed.value = new Set(dismissed.value).add(ev.id)
      return
    }
    await enterSlot(ev)
  }

  /** Horário sem trilha: grava a trilha escolhida no evento e só então entra. */
  async function enterWithTrail(ev: AgendaEvent, trailId: string): Promise<void> {
    await calendar.retrailSlot(ev, trailId, 'one')
    await enter({ ...ev, trailId }, 'replace')
  }

  /** Conflito: a trilha ativa passa a ser a deste horário, e a sessão em curso vira a dele. */
  async function swapSlotTrail(ev: AgendaEvent): Promise<void> {
    const t = trails.activeTrail
    if (!t) return
    await calendar.retrailSlot(ev, t.id, 'one')
    if (sessions.active?.eventId !== ev.id) await enterSlot({ ...ev, trailId: t.id })
  }

  async function endNow(): Promise<void> {
    await sessions.finish('manual')
  }

  function tick(): void {
    const a = sessions.active
    if (a && !a.extra && now.value.getTime() >= a.plannedEnd && !timeEnded.has(a.eventId)) {
      timeEnded.add(a.eventId)
      sessions.finish('timeEnded').catch((e) => {
        timeEnded.delete(a.eventId) // tenta de novo no próximo tick
        console.error('Falha ao encerrar o treino por tempo', e)
      })
    }
  }

  watch(
    [slot, () => sessions.active, conflict, autoEnterSlot],
    () => {
      const s = slot.value
      if (!autoEnterSlot.value || !s || !s.trailId || sessions.active?.eventId === s.id || conflict.value) return
      if (dismissed.value.has(s.id) || autoEntered.has(s.id)) return
      autoEntered.add(s.id)
      enter(s, 'replace').catch((e) => console.error('Falha ao entrar no horário', e))
    },
    { immediate: true },
  )

  // O relógio compartilhado marca o passo (30 s); cada tick confere o fim por tempo
  onMounted(tick)
  watch(now, tick, { flush: 'sync' })

  return { now, slot, next, conflict, suggestion, enter, enterWithTrail, swapSlotTrail, endNow }
}
