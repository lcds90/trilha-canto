<script setup lang="ts">
import { ref, watch } from 'vue'
import { gsap } from 'gsap'
import { reducedMotion } from '@/composables/useCardStagger'

/** Número que "rola" ao mudar (contagens das listas). */
const props = defineProps<{ value: number }>()
const el = ref<HTMLElement | null>(null)
watch(() => props.value, (now, before) => {
  if (!el.value || reducedMotion()) return
  gsap.fromTo(el.value, { y: now > before ? 8 : -8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.25, ease: 'power3.out', overwrite: true })
}, { flush: 'post' })
</script>

<template>
  <span ref="el" class="num">{{ value }}</span>
</template>

<style scoped>
.num { display: inline-block; font-variant-numeric: tabular-nums; }
</style>
