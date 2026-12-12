<script setup lang="ts">
import { computed } from 'vue'
import { formatDistanceToNowStrict, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { AgendaEvent } from '@/types'

/** Sem horário em andamento: contagem até o próximo e atalhos para treinar mesmo assim. */
const props = defineProps<{ next: AgendaEvent | null; now: Date; lastTrailName: string | null; connected?: boolean }>()
const emit = defineEmits<{ early: [ev: AgendaEvent]; continueLast: []; other: [] }>()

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
    <span class="sep" aria-hidden="true"></span>
    <div class="actions">
      <button v-if="next" type="button" class="btn primary" @click="emit('early', next)">Começar antes</button>
      <button v-if="lastTrailName" type="button" class="btn" @click="emit('continueLast')">Continuar {{ lastTrailName }}</button>
      <button type="button" class="btn" @click="emit('other')">Outra trilha</button>
    </div>
  </section>
</template>

<style scoped>
.idle { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.when { flex: 0 1 auto; min-width: 0; margin: 0; font-size: var(--fs-body); color: var(--text); overflow-wrap: anywhere; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn { font: inherit; font-weight: 500; font-size: var(--fs-label); min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); cursor: pointer; }
.btn.primary { background: var(--accent); color: var(--on-accent); border-color: transparent; }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* Celular: frase e botões entram direto no fluxo da barra, ao lado do "Hoje (n)" */
@media (max-width: 640px) { .idle { display: contents; } .when { flex: 1 1 200px; } .actions { flex-basis: 100%; } }
</style>
