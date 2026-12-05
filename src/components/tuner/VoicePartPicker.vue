<script setup lang="ts">
import { VOICE_PARTS, type VoicePart } from '@/lib/notes'

const model = defineModel<VoicePart>({ required: true })
</script>

<template>
  <div class="voice-picker" role="radiogroup" aria-label="Naipe de voz">
    <button
      v-for="v in VOICE_PARTS"
      :key="v.id"
      type="button"
      role="radio"
      :aria-checked="model === v.id"
      :class="{ on: model === v.id }"
      @click="model = v.id"
    >
      <span>{{ v.label }}</span>
      <small>{{ v.low }}–{{ v.high }}</small>
    </button>
  </div>
</template>

<style scoped>
.voice-picker { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
.voice-picker button {
  flex: none; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 6px 12px; border-radius: 12px;
  background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-soft); font: inherit; cursor: pointer;
}
.voice-picker button small { font-size: var(--fs-caption); color: var(--text-dim); }
.voice-picker button.on { border-color: var(--accent); color: var(--accent); background: var(--accent-tint); }
.voice-picker button.on small { color: var(--accent-ink-soft); }
@media (min-width: 720px) { .voice-picker { flex-wrap: wrap; justify-content: center; overflow: visible; } }
</style>
