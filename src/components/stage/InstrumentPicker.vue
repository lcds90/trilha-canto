<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { pickActiveTrail } from '@/lib/trails'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { pickerKeyAction } from '@/lib/instrumentPicker'

const emit = defineEmits<{ (e: 'close'): void; (e: 'select', i: Instrument): void }>()
const trails = useTrailsStore()

const options = computed(() => INSTRUMENTS.map(i => ({
  ...i,
  trail: pickActiveTrail(trails.trails, i.id, trails.lastTrailByInstrument),
})))
const index = ref(Math.max(0, INSTRUMENTS.findIndex(i => i.id === trails.activeInstrument)))

function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const a = pickerKeyAction(e.key, index.value, options.value.length)
  if (!a) return
  e.preventDefault()
  e.stopPropagation()
  if (a.type === 'move') index.value = a.index
  else if (a.type === 'choose') emit('select', options.value[a.index]!.id)
  else emit('close')
}
// Captura: o seletor tem prioridade sobre os atalhos globais enquanto aberto
const listEl = ref<HTMLElement | null>(null)
onMounted(() => { document.addEventListener('keydown', onKey, true); listEl.value?.focus() })
onUnmounted(() => document.removeEventListener('keydown', onKey, true))

</script>

<template>
  <div class="picker-backdrop" @click="emit('close')"></div>
  <div ref="listEl" tabindex="-1" class="picker" role="listbox" aria-label="Instrumento">
    <button
      v-for="(o, i) in options"
      :key="o.id"
      type="button"
      role="option"
      class="opt"
      :class="{ focus: i === index, active: o.id === trails.activeInstrument }"
      :aria-selected="o.id === trails.activeInstrument"
      @mouseenter="index = i"
      @click="emit('select', o.id)"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[o.id]" /></svg>
      <span class="txt">
        <strong>{{ o.label }}</strong>
        <small>{{ o.trail ? o.trail.name : 'Sem trilha ativa · abrir trilhas' }}</small>
      </span>
    </button>
  </div>
</template>

<style scoped>
.picker-backdrop { position: fixed; inset: 0; z-index: 40; }
.picker {
  position: absolute; top: calc(100% + 8px); right: 0; z-index: 41; min-width: 260px; padding: 6px;
  background: var(--surface-2); border: 1px solid var(--line-2); border-radius: 14px;
  backdrop-filter: blur(14px); box-shadow: 0 12px 32px rgb(0 0 0 / 0.5);
}
.picker:focus { outline: none; }
.opt {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-height: 48px;
  background: transparent; border: 1px solid transparent; border-radius: 10px; color: var(--text-soft); text-align: left;
}
.opt .txt { display: flex; flex-direction: column; min-width: 0; }
.opt small { color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opt.focus { background: var(--surface-3, rgb(255 255 255 / 0.06)); border-color: var(--line-strong); }
.opt.active { color: #ffe500; }
.opt.active svg { color: #ffe500; }
@media (max-width: 640px) {
  .picker {
    position: fixed; left: 0; right: 0; bottom: 0; top: auto; border-radius: 18px 18px 0 0;
    padding: 12px 12px calc(12px + env(safe-area-inset-bottom));
  }
  .picker-backdrop { background: rgb(0 0 0 / 0.5); }
}
</style>
