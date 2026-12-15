<script setup lang="ts">
import { computed } from 'vue'
import { formatDistanceToNowStrict, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent } from '@/types'

/** Sem horário em andamento: contagem até o próximo. */
const props = defineProps<{ next: AgendaEvent | null; now: Date; connected?: boolean }>()

// `now` entra na dependência para a contagem acompanhar o relógio do tracker
const distance = computed(() =>
  props.next && props.now ? formatDistanceToNowStrict(props.next.start, { locale: ptBR, addSuffix: true }) : '',
)
const at = computed(() => (props.next ? format(props.next.start, 'HH:mm', { locale: ptBR }) : ''))
</script>

<template>
  <section class="idle" aria-label="Próximo horário">
    <p v-if="next" class="when">
      Próximo horário <strong>{{ distance }}</strong> ({{ at }}) · {{ next.title }}
    </p>
    <!-- Sem a agenda conectada não dá para afirmar que não há horário -->
    <p v-else-if="connected" class="when">Nenhum horário de treino por vir.</p>
  </section>
</template>

<style scoped>
.idle { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.when { flex: 0 1 auto; min-width: 0; margin: 0; font-size: var(--fs-body); color: var(--text); overflow-wrap: anywhere; }
/* Celular: frase e botões entram direto no fluxo da barra, ao lado do "Hoje (n)" */
@media (max-width: 640px) { .idle { display: contents; } .when { flex: 1 1 200px; } }
</style>
