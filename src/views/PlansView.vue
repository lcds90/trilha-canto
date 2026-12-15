<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import TrailsPage from '@/components/TrailsPage.vue'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'

const route = useRoute()
// Só aceita um id de instrumento conhecido (ignora arrays e valores inválidos)
const instrument = computed<Instrument | null>(() => {
  const q = route.query.instrumento
  return INSTRUMENTS.find(i => i.id === q)?.id ?? null
})
</script>

<template>
  <!-- Raiz fixa: TrailsPage troca de elemento ao criar trilha, e a <Transition> de rota
       deixaria o novo preso em opacity: 0 -->
  <div class="plans">
    <TrailsPage embedded :initial-instrument="instrument" />
  </div>
</template>

<style scoped>
.plans { flex: 1; min-height: 0; display: flex; flex-direction: column; }
</style>
