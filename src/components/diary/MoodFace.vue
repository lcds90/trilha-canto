<script setup lang="ts">
/** Rosto de humor 1–5 em SVG (currentColor): a boca muda de uma carranca a um sorriso aberto. */
defineProps<{ value: number; size?: number }>()
const MOUTHS: Record<number, string> = {
  1: 'M8 17.2c1.2-1.9 2.6-2.8 4-2.8s2.8.9 4 2.8',
  2: 'M9 16.4c1-.7 2-1 3-1s2 .3 3 1',
  3: 'M9 15.6h6',
  4: 'M8.5 14.6c1 1.1 2.2 1.6 3.5 1.6s2.5-.5 3.5-1.6',
  5: 'M7.6 13.6c.7 2.5 2.4 3.8 4.4 3.8s3.7-1.3 4.4-3.8z',
}
</script>

<template>
  <svg :width="size ?? 24" :height="size ?? 24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <circle cx="9" cy="9.6" r=".9" fill="currentColor" stroke="none" />
    <circle cx="15" cy="9.6" r=".9" fill="currentColor" stroke="none" />
    <path :d="MOUTHS[value] ?? MOUTHS[3]" />
  </svg>
</template>
