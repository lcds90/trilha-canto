<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useSessionsStore } from '@/stores/sessions'

/** Pergunta, ao fim do treino, como foi: humor 1–5 e uma anotação. Esc = Pular. */
const sessions = useSessionsStore()
const MOODS = [
  { v: 1, emoji: '😞', label: 'Humor 1 de 5: difícil' },
  { v: 2, emoji: '😕', label: 'Humor 2 de 5: cansativo' },
  { v: 3, emoji: '😐', label: 'Humor 3 de 5: normal' },
  { v: 4, emoji: '🙂', label: 'Humor 4 de 5: bom' },
  { v: 5, emoji: '😄', label: 'Humor 5 de 5: ótimo' },
]
const mood = ref<number | null>(null)
const text = ref('')
const saving = ref(false)
const error = ref('')
const area = ref<HTMLTextAreaElement | null>(null)
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null

function skip() { sessions.pendingJournal = null }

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
}
onMounted(() => { window.addEventListener('keydown', onKey, true); area.value?.focus() })
onUnmounted(() => { window.removeEventListener('keydown', onKey, true); opener?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="jp-back" @click.self="skip">
      <form class="jp" role="dialog" aria-modal="true" aria-labelledby="jp-t" @submit.prevent="save">
        <h3 id="jp-t">Como foi o treino?</h3>
        <div class="jp-moods" role="radiogroup" aria-label="Humor">
          <button
            v-for="m in MOODS" :key="m.v" type="button" class="jp-mood" role="radio"
            :aria-checked="mood === m.v" :aria-label="m.label" :class="{ on: mood === m.v }"
            @click="mood = mood === m.v ? null : m.v"
          >{{ m.emoji }}</button>
        </div>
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
.jp h3 { font-family: var(--font-display); font-size: var(--fs-title-md, 18px); font-weight: 600; margin: 0; }
.jp-moods { display: flex; gap: 8px; justify-content: space-between; }
.jp-mood { flex: 1; min-height: 44px; font-size: 22px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); cursor: pointer; }
.jp-mood.on { border-color: var(--accent); background: var(--surface-3, var(--surface-2)); box-shadow: 0 0 0 1px var(--accent); }
.jp-text { width: 100%; resize: vertical; padding: 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; }
.jp-err { margin: 0; color: var(--danger); font-size: var(--fs-body); }
.jp-actions { display: flex; gap: 8px; justify-content: flex-end; }
.jp-btn { padding: 10px 16px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--accent); color: var(--on-accent, #fff); font: inherit; font-weight: 600; cursor: pointer; }
.jp-btn.ghost { background: transparent; color: var(--text-muted); }
.jp-btn:disabled { opacity: 0.6; cursor: default; }
.jp-mood:focus-visible, .jp-btn:focus-visible, .jp-text:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
