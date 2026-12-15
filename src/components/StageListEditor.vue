<script setup lang="ts">
import { computed } from 'vue'
import { useTrailsStore } from '@/stores/trails'
import { newDraft, type StageDraft } from '@/lib/stages'
import type { Instrument } from '@/types'

/** Lista editável de etapas: nome, tempo, ordem, repertório e itens da biblioteca a vincular. */
const props = defineProps<{ modelValue: StageDraft[]; instrument: Instrument }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: StageDraft[]): void }>()

const trails = useTrailsStore()
const library = computed(() => trails.library.filter(i => i.instrument === props.instrument))

const patch = (i: number, p: Partial<StageDraft>) =>
  emit('update:modelValue', props.modelValue.map((d, k) => (k === i ? { ...d, ...p } : d)))
function move(i: number, delta: number) {
  const next = [...props.modelValue]
  const [d] = next.splice(i, 1)
  next.splice(i + delta, 0, d!)
  emit('update:modelValue', next)
}
const remove = (i: number) => emit('update:modelValue', props.modelValue.filter((_, k) => k !== i))
const add = () => emit('update:modelValue', [...props.modelValue, newDraft()])
// Só uma etapa de repertório por trilha
const setRepertoire = (i: number, on: boolean) =>
  emit('update:modelValue', props.modelValue.map((d, k) => ({ ...d, repertoire: on && k === i })))
function toggleItem(i: number, id: string) {
  const items = props.modelValue[i]!.items
  patch(i, { items: items.includes(id) ? items.filter(x => x !== id) : [...items, id] })
}
const value = (e: Event) => (e.target as HTMLInputElement).value
const checked = (e: Event) => (e.target as HTMLInputElement).checked
</script>

<template>
  <div class="sl">
    <ol class="sl-list">
      <li v-for="(d, i) in modelValue" :key="d.id" class="sl-stage">
        <div class="sl-row">
          <span class="sl-n" aria-hidden="true">{{ i + 1 }}</span>
          <input class="sl-in sl-title" :value="d.title" maxlength="60" :placeholder="`Etapa ${i + 1}`" :aria-label="`Nome da etapa ${i + 1}`" @input="patch(i, { title: value($event) })" />
          <input class="sl-in sl-time" :value="d.time" maxlength="30" placeholder="Tempo" :aria-label="`Tempo estimado da etapa ${i + 1} (opcional)`" @input="patch(i, { time: value($event) })" />
        </div>
        <div class="sl-row sl-actions">
          <label class="sl-rep"><input type="checkbox" :checked="d.repertoire" @change="setRepertoire(i, checked($event))" />Repertório</label>
          <button type="button" class="sl-btn" :disabled="i === 0" :aria-label="`Mover etapa ${i + 1} para cima`" @click="move(i, -1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg></button>
          <button type="button" class="sl-btn" :disabled="i === modelValue.length - 1" :aria-label="`Mover etapa ${i + 1} para baixo`" @click="move(i, 1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg></button>
          <button type="button" class="sl-btn del" :disabled="modelValue.length === 1" :aria-label="`Excluir etapa ${i + 1}`" @click="remove(i)">Excluir</button>
        </div>
        <details v-if="library.length" class="sl-lib">
          <summary>Vincular da biblioteca<template v-if="d.items.length"> · {{ d.items.length }}</template></summary>
          <ul>
            <li v-for="it in library" :key="it.itemId">
              <label><input type="checkbox" :checked="d.items.includes(it.itemId)" @change="toggleItem(i, it.itemId)" />{{ it.name }} <small>{{ it.stage }}</small></label>
            </li>
          </ul>
        </details>
      </li>
    </ol>
    <button type="button" class="sl-btn sl-add" @click="add">+ Adicionar etapa</button>
  </div>
</template>

<style scoped>
.sl { display: grid; gap: 8px; }
.sl-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.sl-stage { display: grid; gap: 8px; padding: 12px; border-radius: 14px; border: 1px solid var(--line-2); background: var(--surface-1); }
.sl-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.sl-n { width: 24px; text-align: center; color: var(--text-dim); font-weight: 700; }
.sl-in { min-height: 40px; min-width: 0; padding: 0 12px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-0); color: var(--text-strong); font: inherit; }
.sl-title { flex: 3 1 220px; }
.sl-time { flex: 1 1 130px; }
.sl-rep { min-height: 40px; display: inline-flex; align-items: center; gap: 6px; margin-right: auto; color: var(--text-soft); font-size: var(--fs-label); }
.sl-btn svg { width: 18px; height: 18px; vertical-align: middle; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.sl-btn { min-height: 40px; min-width: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; }
.sl-btn:disabled { opacity: .4; cursor: not-allowed; }
.sl-btn.del { border-color: var(--danger-line); color: var(--danger); }
.sl-lib summary { padding: 10px 0; cursor: pointer; color: var(--text-soft); font-size: var(--fs-label); font-weight: 600; }
.sl-lib ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; max-height: 180px; overflow: auto; color: var(--text-strong); font-size: var(--fs-body); }
.sl-lib label { display: flex; align-items: center; gap: 8px; }
.sl-lib small { color: var(--text-dim); }
</style>
