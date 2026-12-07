<script setup lang="ts">
import { computed } from 'vue'
import { itemKind, itemText, type ReleaseItem } from '@/data/releaseNotes'

/** Um item de novidade: verde para novidade (feat), vermelho para correção (fix). */
const props = defineProps<{ item: ReleaseItem }>()
const kind = computed(() => itemKind(props.item))
</script>

<template>
  <li class="rn-item" :class="kind && `is-${kind}`">
    <span v-if="kind" class="rn-tag">{{ kind === 'feat' ? 'Novo' : 'Correção' }}</span>
    {{ itemText(item) }}
  </li>
</template>

<style scoped>
.rn-item.is-feat::marker { color: var(--ok); }
.rn-item.is-fix::marker { color: var(--danger); }
.rn-tag {
  display: inline-block; margin-right: 6px; padding: 1px 7px; border-radius: 999px; vertical-align: 1px;
  font-size: var(--fs-caption); font-weight: 700; line-height: 1.5; border: 1px solid;
}
.is-feat .rn-tag { color: var(--ok-ink); background: var(--ok-tint); border-color: currentColor; }
.is-fix .rn-tag { color: var(--danger); background: var(--danger-tint); border-color: var(--danger-line); }
</style>
