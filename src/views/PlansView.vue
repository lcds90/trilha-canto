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
  <TrailsPage embedded :initial-instrument="instrument" />
</template>
