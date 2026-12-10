<script setup lang="ts">
import { computed } from 'vue'
import type { DefaultTrailKey } from '@/types'
import { INSTRUMENTS } from '@/types'
import { TRAIL_TEMPLATES } from '@/data/trailTemplates'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'

const props = defineProps<{ trailKey: DefaultTrailKey; selected: boolean; isNew?: boolean }>()
defineEmits<{ select: [key: DefaultTrailKey] }>()

const tpl = computed(() => TRAIL_TEMPLATES[props.trailKey])
const instrumentLabel = computed(() => INSTRUMENTS.find(i => i.id === tpl.value.instrument)?.label ?? '')
const stageCount = computed(() => tpl.value.nodes.length)
const cardCount = computed(() => tpl.value.nodes.reduce((n, node) => n + node.exercises.length, 0))
const preview = computed(() => tpl.value.nodes.slice(0, 3).map(n => n.title))
</script>

<template>
  <button
    type="button"
    class="showcase-card"
    :class="{ 'is-selected': selected }"
    :aria-pressed="selected"
    @click="$emit('select', trailKey)"
  >
    <span class="showcase-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path :d="INSTRUMENT_ICONS[tpl.instrument]" />
      </svg>
    </span>
    <span class="showcase-body">
      <span class="showcase-head">
        <span class="showcase-name">{{ tpl.name }}</span>
        <span v-if="isNew" class="showcase-badge">Novo</span>
      </span>
      <span class="showcase-meta">
        {{ instrumentLabel }} · {{ stageCount }} etapas · {{ cardCount }} cards
      </span>
      <span class="showcase-steps">{{ preview.join(' · ') }}</span>
    </span>
  </button>
</template>

<style scoped>
.showcase-card {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--line-3);
  border-radius: 14px;
  background: var(--surface-1);
  color: var(--text-soft);
  text-align: left;
  transition: border-color .15s ease, background-color .15s ease;
}

.showcase-card:hover { border-color: var(--line-2); background: var(--surface-2); }
.showcase-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.showcase-card.is-selected {
  background: #1A180C;
  border-color: var(--accent);
  color: var(--text);
}

.showcase-icon {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--surface-2);
  color: var(--text-muted);
}

.showcase-icon svg { width: 20px; height: 20px; }

.showcase-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.showcase-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.showcase-name {
  font-family: var(--font-display);
  font-size: var(--fs-body);
  font-weight: 700;
  color: var(--text);
}

.showcase-badge {
  padding: 1px 8px;
  border: 1px solid var(--line-2);
  border-radius: 999px;
  background: var(--surface-2);
  font-size: var(--fs-label);
  font-weight: 600;
  color: var(--text-soft);
}

.showcase-meta {
  font-size: var(--fs-label);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.showcase-steps {
  font-size: var(--fs-label);
  color: var(--text-dim);
}

@media (prefers-reduced-motion: reduce) {
  .showcase-card { transition: none; }
}
</style>
