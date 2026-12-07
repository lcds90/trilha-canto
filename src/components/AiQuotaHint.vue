<script setup lang="ts">
import { computed } from 'vue'
import { useAIUsageStore } from '@/stores/aiUsage'

/**
 * Cota de IA sempre visível junto de cada ação de IA ("N de 1500 hoje").
 * Bloqueia com ≥90% do limite diário (para nunca chegar perto de cobrança) ou com o
 * minuto cheio, explicando o motivo e quando volta. O slot padrão recebe `disabled` e
 * `title` para o botão pai.
 */
const props = withDefaults(defineProps<{ cost?: number }>(), { cost: 1 })

const usage = useAIUsageStore()

/** Bloqueado também se esta ação (cost chamadas) passaria do limite seguro. */
const reason = computed<null | 'daily' | 'minute'>(() => {
  if (usage.blockReason) return usage.blockReason
  if ((usage.requestCount + props.cost) * 100 > usage.DAILY_LIMIT * 90) return 'daily'
  return null
})
const disabled = computed(() => reason.value !== null)
const seconds = computed(() => Math.max(1, Math.ceil(usage.resetsInMs / 1000)))
const message = computed(() =>
  reason.value === 'daily'
    ? 'Limite diário de IA quase no fim para evitar cobrança. Volta amanhã.'
    : reason.value === 'minute'
      ? `Muitas chamadas seguidas. Tente em ${seconds.value}s.`
      : '',
)
const title = computed(() => message.value || `Usa ${props.cost} de ${usage.remainingToday} chamadas de IA restantes hoje`)

defineExpose({ disabled, title })
</script>

<template>
  <div class="aqh">
    <slot :disabled="disabled" :title="title" />
    <p class="aqh-count" :class="{ warn: usage.isWarning }">{{ usage.requestCount }} de {{ usage.DAILY_LIMIT }} hoje</p>
    <p v-if="disabled" class="aqh-block" role="status" data-testid="ai-quota-block">{{ message }}</p>
  </div>
</template>

<style scoped>
.aqh { display: grid; gap: 4px; }
.aqh-count { margin: 0; font-size: .8rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.aqh-count.warn { color: #f59e0b; }
.aqh-block { margin: 0; font-size: .85rem; color: #c4b5fd; }
</style>
