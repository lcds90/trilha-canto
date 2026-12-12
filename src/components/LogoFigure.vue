<script setup lang="ts">
import { computed } from 'vue'
import { LOGO_FIGURES, withColor, type LogoIconId } from '@/lib/logoArt'

/** Só a figura do ícone (sem a moldura do logo), na cor do texto atual. */
const props = withDefaults(defineProps<{ icon: LogoIconId; size?: number }>(), { size: 96 })
const art = computed(() => withColor(LOGO_FIGURES[props.icon].fill, 'currentColor'))
const box = computed(() => {
  const [x, y, w, h] = LOGO_FIGURES[props.icon].bbox
  const pad = 12
  return `${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`
})
</script>

<template>
  <svg class="logo-figure" :viewBox="box" :width="size" :height="size" :data-icon="icon" aria-hidden="true" v-html="art" />
</template>

<style scoped>
.logo-figure { display: block; flex-shrink: 0; }
</style>
