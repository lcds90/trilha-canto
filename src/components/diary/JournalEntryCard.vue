<script setup lang="ts">
import { computed, ref } from 'vue'
import type { JournalEntry, SessionRecord } from '@/types'
import MoodFace from './MoodFace.vue'
import { MOOD_LABELS, moodColor, moodLabel } from '@/lib/moods'

/** Linha do diário: anotação (com humor) ou sessão ainda sem anotação. Edição inline. */
const props = defineProps<{
  entry: JournalEntry | null
  session: SessionRecord | null
  trailName: string | null
  /** Grava a anotação; rejeita em erro (o editor continua aberto com o texto). */
  save: (p: { text: string; mood: number | null }) => Promise<void>
}>()
const emit = defineEmits<{
  (e: 'open'): void
  (e: 'delete'): void
}>()

const editing = ref(false)
const text = ref('')
const mood = ref<number | null>(null)
const saving = ref(false)
const saveError = ref('')

const shownMood = computed(() => props.entry?.mood ?? props.session?.mood ?? null)
const meta = computed(() => {
  const s = props.session
  const parts = [props.trailName ?? 'Treino livre']
  if (s && s.minutes > 0) parts.push(`${s.minutes} min`)
  return parts.join(' · ')
})

function edit() {
  text.value = props.entry?.text ?? ''
  mood.value = shownMood.value
  saveError.value = ''
  editing.value = true
}
/** Fecha só depois de gravar; em erro mantém o que foi digitado e mostra o motivo. */
async function submit() {
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    await props.save({ text: text.value.trim(), mood: mood.value })
    editing.value = false
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : 'Não foi possível salvar a anotação.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <li class="jc">
    <template v-if="!editing">
      <button type="button" class="jc-main" @click="emit('open')">
        <span class="jc-meta">{{ meta }}</span>
        <span v-if="shownMood" class="jc-mood" :style="{ '--mood': moodColor(shownMood) }" role="img" :aria-label="`Humor ${shownMood} de 5: ${moodLabel(shownMood)}`"><MoodFace :value="shownMood" :size="20" />{{ moodLabel(shownMood) }}</span>
        <span v-if="entry?.text" class="jc-text">{{ entry.text }}</span>
      </button>
      <div class="jc-actions">
        <button type="button" class="jc-btn" @click="edit">{{ entry ? 'Editar' : 'Adicionar anotação' }}</button>
        <button v-if="entry" type="button" class="jc-btn danger" @click="emit('delete')">Excluir</button>
      </div>
    </template>
    <form v-else class="jc-form" @submit.prevent="submit">
      <div class="jc-moods" role="radiogroup" aria-label="Humor">
        <button
          v-for="(l, i) in MOOD_LABELS" :key="i" type="button" class="jc-mbtn" role="radio" :class="{ on: mood === i + 1 }" :style="{ '--mood': moodColor(i + 1) }"
          :aria-checked="mood === i + 1" :aria-label="`Humor ${i + 1} de 5: ${l}`" @click="mood = mood === i + 1 ? null : i + 1"
        ><MoodFace :value="i + 1" :size="24" /></button>
      </div>
      <p class="jc-mood-name" :class="{ set: mood }" :style="{ '--mood': moodColor(mood) }" aria-live="polite">{{ mood ? `Humor: ${moodLabel(mood)}` : 'Como foi o treino? (opcional)' }}</p>
      <textarea v-model="text" rows="3" class="jc-area" aria-label="Anotação"></textarea>
      <p v-if="saveError" class="jc-err" role="alert">{{ saveError }}</p>
      <div class="jc-actions">
        <button type="submit" class="jc-btn primary" :disabled="saving">{{ saving ? 'Salvando…' : 'Salvar' }}</button>
        <button type="button" class="jc-btn" @click="editing = false">Cancelar</button>
      </div>
    </form>
  </li>
</template>

<style scoped>
.jc { list-style: none; padding: 12px; border-radius: 12px; background: var(--surface-1); border: 1px solid var(--line-2); display: flex; flex-direction: column; gap: 8px; }
.jc-main { display: flex; flex-direction: column; gap: 4px; text-align: left; background: none; border: 0; color: var(--text); font: inherit; cursor: pointer; padding: 0; }
.jc-meta { color: var(--text-muted); font-size: var(--fs-body); }
.jc-mood { display: inline-flex; align-items: center; gap: 6px; color: var(--mood); font-size: var(--fs-label); }
.jc-mood-name { margin: 0; color: var(--text-muted); font-size: var(--fs-label); }
.jc-mood-name.set { color: var(--mood); font-weight: 600; }
.jc-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.jc-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.jc-btn { min-height: 40px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; cursor: pointer; }
.jc-btn.primary { background: var(--accent); color: var(--on-accent, #fff); }
.jc-btn.danger { color: var(--danger); }
.jc-err { margin: 0; color: var(--danger); font-size: var(--fs-label); }
.jc-form { display: flex; flex-direction: column; gap: 8px; }
.jc-moods { display: flex; gap: 6px; }
.jc-mbtn { flex: 1; display: grid; place-items: center; min-height: 40px; color: var(--text-soft); border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface-2); cursor: pointer; }
.jc-mbtn.on { background: color-mix(in srgb, var(--mood) 14%, var(--surface-2)); border-color: var(--mood); color: var(--mood); box-shadow: inset 0 0 0 1px var(--mood); }
.jc-area { width: 100%; padding: 8px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; resize: vertical; }
.jc-main:focus-visible, .jc-btn:focus-visible, .jc-mbtn:focus-visible, .jc-area:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
