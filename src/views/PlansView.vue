<script setup lang="ts">
import { useRoute } from 'vue-router'
import TrailsPage from '@/components/TrailsPage.vue'
import type { Instrument } from '@/types'

const route = useRoute()
</script>

<template>
  <TrailsPage embedded :initial-instrument="route.query.instrumento as Instrument | undefined" />
</template>
