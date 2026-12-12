<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useSessionsStore } from '@/stores/sessions'
import { trapTab } from '@/composables/useFocusTrap'
import MoodFace from './MoodFace.vue'
import { MOOD_LABELS, moodColor, moodLabel } from '@/lib/moods'

/** Pergunta, ao fim do treino, como foi: humor 1–5 e uma anotação. Esc = Pular. */
const sessions = useSessionsStore()
const mood = ref<number | null>(null)
const text = ref('')
const saving = ref(false)
const error = ref('')
const area = ref<HTMLTextAreaElement | null>(null)
const dialog = ref<HTMLElement | null>(null)
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null

function skip() { sessions.pendingJournal = null }
/** Toque fora só dispensa o diálogo se nada foi escrito; senão o texto digitado se perderia. */
function onBackdrop() { if (mood.value === null && !text.value.trim()) skip() }

async function save() {
  const s = sessions.pendingJournal
  if (!s || saving.value) return
  if (mood.value === null && !text.value.trim()) { skip(); return }
  saving.value = true
  error.value = ''
  try {
    await sessions.saveJournal({ sessionId: s.id, text: text.value.trim(), mood: mood.value })
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível salvar a anotação.'
  } finally {
    saving.value = false
  }
}

function onKey(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') { e.preventDefault(); skip() }
  trapTab(e, dialog.value)
}
// No toque, focar o campo abriria o teclado por cima dos humores logo após a celebração: o foco vai para o diálogo.
onMounted(() => {
  window.addEventListener('keydown', onKey, true)
  if (window.matchMedia?.('(pointer: coarse)').matches) dialog.value?.focus()
  else area.value?.focus()
})
onUnmounted(() => { window.removeEventListener('keydown', onKey, true); opener?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="jp-back" @click.self="onBackdrop">
      <form ref="dialog" class="jp" role="dialog" aria-modal="true" aria-labelledby="jp-t" tabindex="-1" @submit.prevent="save">
        <h3 id="jp-t">Como foi o treino?</h3>
        <div class="jp-moods" role="radiogroup" aria-label="Humor">
          <button
            v-for="(l, i) in MOOD_LABELS" :key="i" type="button" class="jp-mood" role="radio"
            :aria-checked="mood === i + 1" :aria-label="`Humor ${i + 1} de 5: ${l}`" :class="{ on: mood === i + 1 }" :style="{ '--mood': moodColor(i + 1) }"
            @click="mood = mood === i + 1 ? null : i + 1"
          ><MoodFace :value="i + 1" :size="26" /></button>
        </div>
        <p class="jp-mood-name" :class="{ set: mood }" :style="{ '--mood': moodColor(mood) }" aria-live="polite">{{ mood ? `Humor: ${moodLabel(mood)}` : 'Toque num rosto para marcar o humor (opcional)' }}</p>
        <textarea ref="area" v-model="text" class="jp-text" rows="4" placeholder="O que você treinou, o que ficou difícil…" aria-label="Anotação do treino"></textarea>
        <p v-if="error" class="jp-err" role="alert">{{ error }}</p>
        <div class="jp-actions">
          <button type="button" class="jp-btn ghost" @click="skip">Pular</button>
          <button type="submit" class="jp-btn" :disabled="saving">Salvar</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.jp-back { position: fixed; inset: 0; z-index: 1300; display: grid; place-items: center; background: rgb(4 5 14 / 0.6); backdrop-filter: blur(4px); padding: 16px; }
.jp { width: min(420px, 100%); padding: 20px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); display: flex; flex-direction: column; gap: 12px; }
.jp h3 { font-family: var(--font-display); font-size: var(--fs-title); font-weight: 600; margin: 0; }
.jp-moods { display: flex; gap: 8px; justify-content: space-between; }
.jp-mood-name { margin: -4px 0 0; color: var(--text-muted); font-size: var(--fs-label); }
.jp-mood-name.set { color: var(--mood); font-weight: 600; }
.jp-mood { flex: 1; display: grid; place-items: center; min-height: 44px; color: var(--text-soft); border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); cursor: pointer; }
.jp-mood.on { background: color-mix(in srgb, var(--mood) 14%, var(--surface-2)); border-color: var(--mood); color: var(--mood); box-shadow: inset 0 0 0 1px var(--mood); }
.jp-text { width: 100%; resize: vertical; padding: 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; }
.jp-err { margin: 0; color: var(--danger); font-size: var(--fs-body); }
.jp-actions { display: flex; gap: 8px; justify-content: flex-end; }
.jp-btn { padding: 10px 16px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--accent); color: var(--on-accent, #fff); font: inherit; font-weight: 600; cursor: pointer; }
.jp-btn.ghost { background: transparent; color: var(--text-muted); }
.jp-btn:disabled { opacity: 0.6; cursor: default; }
.jp:focus-visible { outline: none; }
.jp-mood:focus-visible, .jp-btn:focus-visible, .jp-text:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
