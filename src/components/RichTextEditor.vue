<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { watch, onBeforeUnmount } from 'vue'

const props = withDefaults(defineProps<{
  modelValue?: string
  /** 'full': formulário (barra sempre visível). 'inline': painel, barra mínima que só aparece com foco. */
  variant?: 'full' | 'inline'
}>(), { variant: 'full' })

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const editor = useEditor({
  content: props.modelValue || '',
  extensions: [StarterKit],
  onUpdate: ({ editor }) => {
    emit('update:modelValue', editor.getHTML())
  },
})

watch(() => props.modelValue, (value) => {
  const isSame = editor.value?.getHTML() === value
  if (isSame) {
    return
  }
  editor.value?.commands.setContent(value || '')
})

onBeforeUnmount(() => {
  editor.value?.destroy()
})
</script>

<template>
  <div class="rich-text-editor" :class="`v-${variant}`" v-if="editor">
    <!-- mousedown.prevent mantém o foco no texto ao clicar nos botões -->
    <div class="toolbar" role="toolbar" aria-label="Formatação">
      <button type="button" aria-label="Negrito" v-tooltip="'Negrito'" :aria-pressed="editor.isActive('bold')"
        :class="{ 'is-active': editor.isActive('bold') }"
        @mousedown.prevent @click="editor.chain().focus().toggleBold().run()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" /></svg>
      </button>
      <button type="button" aria-label="Itálico" v-tooltip="'Itálico'" :aria-pressed="editor.isActive('italic')"
        :class="{ 'is-active': editor.isActive('italic') }"
        @mousedown.prevent @click="editor.chain().focus().toggleItalic().run()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5h8M6 19h8M14 5l-4 14" /></svg>
      </button>
      <button v-if="variant === 'full'" type="button" aria-label="Tachado" v-tooltip="'Tachado'" :aria-pressed="editor.isActive('strike')"
        :class="{ 'is-active': editor.isActive('strike') }"
        @mousedown.prevent @click="editor.chain().focus().toggleStrike().run()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M16 7a4 3 0 0 0-8 0c0 4 8 2 8 6a4 3 0 0 1-8 0" /></svg>
      </button>
      <span class="divider" aria-hidden="true"></span>
      <template v-if="variant === 'full'">
        <button v-for="level in ([1, 2, 3] as const)" :key="level" type="button" class="txt"
          :aria-label="`Título ${level}`" v-tooltip="`Título ${level}`" :aria-pressed="editor.isActive('heading', { level })"
          :class="{ 'is-active': editor.isActive('heading', { level }) }"
          @mousedown.prevent @click="editor.chain().focus().toggleHeading({ level }).run()">H{{ level }}</button>
      </template>
      <button v-else type="button" aria-label="Título" v-tooltip="'Título'" :aria-pressed="editor.isActive('heading', { level: 3 })"
        :class="{ 'is-active': editor.isActive('heading', { level: 3 }) }"
        @mousedown.prevent @click="editor.chain().focus().toggleHeading({ level: 3 }).run()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M18 5v14M6 12h12" /></svg>
      </button>
      <button type="button" aria-label="Lista" v-tooltip="'Lista (ou digite “- ”)'" :aria-pressed="editor.isActive('bulletList')"
        :class="{ 'is-active': editor.isActive('bulletList') }"
        @mousedown.prevent @click="editor.chain().focus().toggleBulletList().run()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10" /><circle cx="5" cy="6" r="1.2" /><circle cx="5" cy="12" r="1.2" /><circle cx="5" cy="18" r="1.2" /></svg>
      </button>
    </div>
    <editor-content :editor="editor" class="editor-content" />
  </div>
</template>

<style scoped>
.rich-text-editor { display: flex; flex-direction: column; border-radius: 10px; background: var(--surface-0); border: 1px solid var(--line-2); overflow: hidden; }
.toolbar { display: flex; align-items: center; gap: 2px; padding: 4px 6px; border-bottom: 1px solid var(--line-2); flex-wrap: wrap; }
.toolbar button {
  display: inline-grid; place-items: center; min-width: 40px; height: 40px; padding: 0 8px; border-radius: 8px; cursor: pointer;
  background: transparent; border: 0; color: var(--text-soft); font-family: var(--font-display); font-weight: 700; font-size: var(--fs-body);
  transition: background .15s ease, color .15s ease;
}
.toolbar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.toolbar svg circle { fill: currentColor; stroke: none; }
.toolbar button:hover { background: var(--surface-2); color: var(--text); }
.toolbar button:focus-visible { outline: 2px solid var(--line-3); outline-offset: -2px; }
/* Formatação ativa: neutro e marcado (amarelo é só para "agora"/ação principal) */
.toolbar button.is-active { background: var(--surface-2); color: var(--text-strong, var(--text)); box-shadow: inset 0 -2px 0 currentColor; }
.divider { width: 1px; height: 20px; margin: 0 4px; background: var(--line-2); }
.editor-content { padding: 10px 12px; min-height: 120px; max-height: 300px; overflow-y: auto; color: var(--text); display: flex; flex-direction: column; }

/* ---- Inline (painel): sem caixa própria; barra mínima abaixo do texto, só com foco ---- */
.v-inline { background: transparent; border: 0; border-radius: 0; overflow: visible; }
.v-inline .editor-content { order: 0; padding: 4px 0; min-height: 48px; max-height: none; overflow: visible; }
.v-inline .toolbar {
  order: 1; flex-wrap: nowrap; padding: 0; border-bottom: 0; border-top: 1px solid transparent;
  max-height: 0; opacity: 0; visibility: hidden; transform: translateY(-4px);
  transition: max-height .2s ease, opacity .2s ease, transform .2s ease, visibility 0s .2s, border-color .2s ease;
}
.v-inline:focus-within .toolbar {
  max-height: 48px; padding-top: 4px; opacity: 1; visibility: visible; transform: none; border-top-color: var(--line-2);
  transition: max-height .2s ease, opacity .2s ease, transform .2s ease, visibility 0s, border-color .2s ease;
}
@media (prefers-reduced-motion: reduce) {
  .v-inline .toolbar, .v-inline:focus-within .toolbar { transition: opacity .15s ease, visibility 0s; transform: none; }
}

:deep(.ProseMirror) { outline: none; font-family: inherit; font-size: var(--fs-body); line-height: 1.5; color: var(--text); flex: 1; min-height: 40px; }
:deep(.ProseMirror p) { margin: 0 0 0.5em; }
:deep(.ProseMirror p:last-child) { margin-bottom: 0; }
:deep(.ProseMirror ul) { list-style: disc; padding-left: 20px; margin: 0 0 0.5em; }
:deep(.ProseMirror ol) { list-style: decimal; padding-left: 20px; margin: 0 0 0.5em; }
:deep(.ProseMirror h1) { font-size: 1.5em; font-weight: 700; margin: 0.5em 0; }
:deep(.ProseMirror h2) { font-size: 1.3em; font-weight: 700; margin: 0.5em 0; }
:deep(.ProseMirror h3) { font-family: var(--font-display); font-size: 1.1em; font-weight: 700; margin: 0.5em 0; }
:deep(.ProseMirror strong) { font-weight: 800; }
</style>
