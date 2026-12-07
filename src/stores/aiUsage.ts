import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

const DAILY_LIMIT = 1500
const PER_MINUTE_LIMIT = 10
const WARNING_PERCENT = 80
const CRITICAL_PERCENT = 95
/** A partir de quanto % do limite diário as ações de IA ficam bloqueadas (folga contra cobrança). */
export const NEAR_LIMIT_PERCENT = 90
const STORAGE_KEY = 'trilha-canto-ai-usage'
import { getLocalDayISO as getTodayISO } from '@/lib/date'

export const useAIUsageStore = defineStore('aiUsage', () => {
  const date = ref(getTodayISO())
  const requestCount = ref(0)
  const minuteTimestamps = ref<number[]>([])

  function load(): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed.date === getTodayISO()) {
          date.value = parsed.date
          requestCount.value = parsed.requestCount
        } else {
          date.value = getTodayISO()
          requestCount.value = 0
          save()
        }
      }
    } catch (e) {
      console.error('Failed to parse AI usage from storage', e)
    }
  }

  function save(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      date: date.value,
      requestCount: requestCount.value,
    }))
  }

  const usagePercent = computed<number>(() => {
    return Math.min(100, Math.max(0, Math.round((requestCount.value / DAILY_LIMIT) * 100)))
  })

  const canCall = computed<boolean>(() => {
    checkDayReset()
    if (requestCount.value >= DAILY_LIMIT) return false
    const now = Date.now()
    const recent = minuteTimestamps.value.filter(t => now - t < 60000)
    if (recent.length >= PER_MINUTE_LIMIT) return false
    return true
  })

  const isWarning = computed<boolean>(() => {
    return usagePercent.value >= WARNING_PERCENT
  })

  const isCritical = computed<boolean>(() => {
    return usagePercent.value >= CRITICAL_PERCENT
  })

  const isBlocked = computed<boolean>(() => {
    return requestCount.value >= DAILY_LIMIT
  })

  /** Relógio reativo (1s) para a janela do minuto e o "volta em Xs" expirarem sozinhos. */
  const now = ref(Date.now())
  if (typeof window !== 'undefined') setInterval(() => { now.value = Date.now() }, 1000)

  const recentInMinute = computed<number[]>(() => {
    const t = Math.max(now.value, Date.now())
    return minuteTimestamps.value.filter(x => t - x < 60000)
  })

  /**
   * Motivo do bloqueio das ações de IA: 'daily' com ≥90% do limite diário (para nunca
   * chegar perto de cobrança), 'minute' com a janela de 1 minuto cheia; null = liberado.
   */
  const blockReason = computed<null | 'daily' | 'minute'>(() => {
    if (requestCount.value * 100 >= DAILY_LIMIT * NEAR_LIMIT_PERCENT) return 'daily'
    if (recentInMinute.value.length >= PER_MINUTE_LIMIT) return 'minute'
    return null
  })

  /** Ações de IA usam `!isNearLimit` (não só `canCall`). */
  const isNearLimit = computed<boolean>(() => blockReason.value !== null)

  /** Quanto falta (ms) para liberar: até a meia-noite local, ou até a chamada mais antiga sair do minuto. */
  const resetsInMs = computed<number>(() => {
    const t = Math.max(now.value, Date.now())
    if (blockReason.value === 'minute') {
      const oldest = Math.min(...recentInMinute.value)
      return Math.max(0, oldest + 60000 - t)
    }
    const midnight = new Date(t)
    midnight.setHours(24, 0, 0, 0)
    return midnight.getTime() - t
  })

  const remainingToday = computed<number>(() => {
    return Math.max(0, DAILY_LIMIT - requestCount.value)
  })

  function checkDayReset(): void {
    if (date.value !== getTodayISO()) {
      date.value = getTodayISO()
      requestCount.value = 0
      minuteTimestamps.value = []
      save()
    }
  }

  function recordCall(): void {
    checkDayReset()
    requestCount.value++
    minuteTimestamps.value.push(Date.now())
    minuteTimestamps.value = minuteTimestamps.value.filter(t => Date.now() - t < 60000)
    save()
  }

  load()

  return {
    requestCount,
    /** Horários das chamadas recentes (janela de 1 min), para mostrar quanto falta. */
    minuteTimestamps,
    usagePercent,
    canCall,
    isWarning,
    isCritical,
    isBlocked,
    remainingToday,
    isNearLimit,
    blockReason,
    resetsInMs,
    recordCall,
    checkDayReset,
    DAILY_LIMIT,
    PER_MINUTE_LIMIT,
  }
})
