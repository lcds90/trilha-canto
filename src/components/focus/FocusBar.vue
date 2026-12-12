<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import FocusTools from '@/components/focus/FocusTools.vue'
import FocusSession from '@/components/focus/FocusSession.vue'
import { useStartScreen } from '@/composables/useStartScreen'

const route = useRoute()
const { launcherOpen } = useStartScreen()
// A sessão só existe no Foco; nas telas cheias e no launcher ficam só as ferramentas
const showSession = computed(() => route.name !== 'afinador' && route.name !== 'metronomo' && !launcherOpen.value)
</script>

<template>
  <div class="focus-bar">
    <FocusTools />
    <template v-if="showSession">
      <span class="sep" aria-hidden="true"></span>
      <FocusSession />
    </template>
  </div>
</template>

<style scoped>
/* Uma linha no desktop; quando não cabe, o bloco seguinte desce inteiro. Rola com o conteúdo. */
.focus-bar { position: relative; z-index: 20; flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 8px 12px; border-bottom: 1px solid var(--line); background: var(--bg); }
/* Seletor de instrumento aberto: acima da barra do player (z 40) */
.focus-bar:has(.picker) { z-index: 45; }
/* Separadores da linha: aqui e nos blocos da sessão */
.sep, .focus-bar :deep(.sep) { flex: none; align-self: center; width: 1px; height: 24px; background: var(--line-2); }
/* Dentro da sessão o espaço da linha é menor: iguala o respiro do primeiro separador */
.focus-bar :deep(.session .sep) { margin-inline: 8px; }
@media (max-width: 640px) {
  .sep, .focus-bar :deep(.sep) { display: none; }
  /* Celular: ferramentas, agenda, horário e ações centralizados */
  .focus-bar { justify-content: center; text-align: center; }
  .focus-bar :deep(.actions) { justify-content: center; }
}
</style>
