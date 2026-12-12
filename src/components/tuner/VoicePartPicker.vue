<script setup lang="ts">
import { VOICE_PARTS, type VoicePart } from '@/lib/notes'

const model = defineModel<VoicePart>({ required: true })
</script>

<template>
  <select v-model="model" class="voice-select" aria-label="Naipe de voz">
    <option v-for="v in VOICE_PARTS" :key="v.id" :value="v.id">{{ v.label }} · {{ v.low }}–{{ v.high }}</option>
  </select>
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
.voice-select { display: none; }
.voice-picker { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0; scrollbar-width: none; }
.voice-picker button {
  flex: none; display: flex; flex-direction: column; align-items: center; gap: 1px; min-height: 48px; padding: 6px 14px; border-radius: 999px;
  background: var(--surface-1); border: 1px solid var(--line-2); color: var(--text-muted); font: inherit; cursor: pointer;
  transition: background .2s, border-color .2s, color .2s, transform .1s;
}
.voice-picker button:hover { color: var(--text); }
.voice-picker button small { font-size: var(--fs-caption); color: var(--text-dim); font-variant-numeric: tabular-nums; }
/* Escolha é estado, não "agora": seleção neutra, o amarelo fica com a nota-alvo */
.voice-picker button.on { background: var(--surface-2); border-color: var(--line-strong); color: var(--text-strong); font-weight: 600; }
.voice-picker button.on small { color: var(--text-soft); }
.voice-picker button:active { transform: scale(.98); }
@media (max-width: 719px) { .voice-picker { display: none; } }
@media (min-width: 720px) { .voice-picker { flex-wrap: wrap; justify-content: center; overflow: visible; } }
@media (prefers-reduced-motion: reduce) { .voice-picker button:active { transform: none; } }
</style>
