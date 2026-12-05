<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { watch, onBeforeUnmount } from 'vue'

const props = defineProps<{
  modelValue?: string
}>()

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
  <div class="rich-text-editor" v-if="editor">
    <div class="toolbar">
      <button
        type="button"
        @click="editor.chain().focus().toggleBold().run()"
        :class="{ 'is-active': editor.isActive('bold') }"
        title="Negrito"
      >
        <strong>B</strong>
      </button>
      <button
        type="button"
        @click="editor.chain().focus().toggleItalic().run()"
        :class="{ 'is-active': editor.isActive('italic') }"
        title="Itálico"
      >
        <em>I</em>
      </button>
      <button
        type="button"
        @click="editor.chain().focus().toggleStrike().run()"
        :class="{ 'is-active': editor.isActive('strike') }"
        title="Tachado"
      >
        <del>S</del>
      </button>
      <span class="divider">|</span>
      <button
        type="button"
        @click="editor.chain().focus().toggleHeading({ level: 1 }).run()"
        :class="{ 'is-active': editor.isActive('heading', { level: 1 }) }"
        title="Título 1"
      >
        H1
      </button>
      <button
        type="button"
        @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
        :class="{ 'is-active': editor.isActive('heading', { level: 2 }) }"
        title="Título 2"
      >
        H2
      </button>
      <button
        type="button"
        @click="editor.chain().focus().toggleHeading({ level: 3 }).run()"
        :class="{ 'is-active': editor.isActive('heading', { level: 3 }) }"
        title="Título 3"
      >
        H3
      </button>
      <button
        type="button"
        @click="editor.chain().focus().toggleBulletList().run()"
        :class="{ 'is-active': editor.isActive('bulletList') }"
        title="Lista"
      >
        • Lista
      </button>
    </div>
    <editor-content :editor="editor" class="editor-content" />
  </div>
</template>

<style scoped>
.rich-text-editor { border-radius: 10px; background: var(--surface-0); border: 1px solid var(--line-2); overflow: hidden; }
.toolbar { display: flex; gap: 4px; padding: 8px; background: var(--surface-1); border-bottom: 1px solid var(--line-2); flex-wrap: wrap; }
.toolbar button {
  min-width: 36px; height: 34px; padding: 0 10px; border-radius: 8px; cursor: pointer; font-size: var(--fs-body);
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text);
}
.toolbar button:hover { border-color: var(--accent); }
.toolbar button.is-active { background: var(--accent); border-color: var(--accent); color: var(--surface-0); }
.divider { color: var(--line-2); margin: 0 4px; align-self: center; }
.editor-content { padding: 10px 12px; min-height: 120px; max-height: 300px; overflow-y: auto; color: var(--text); display: flex; flex-direction: column; }
:deep(.ProseMirror) { outline: none; font-family: inherit; font-size: var(--fs-body); line-height: 1.5; color: var(--text); flex: 1; min-height: 100px; }
:deep(.ProseMirror p) { margin: 0 0 0.5em; }
:deep(.ProseMirror p:last-child) { margin-bottom: 0; }
:deep(.ProseMirror ul) { list-style: disc; padding-left: 20px; margin: 0 0 0.5em; }
:deep(.ProseMirror ol) { list-style: decimal; padding-left: 20px; margin: 0 0 0.5em; }
:deep(.ProseMirror h1) { font-size: 1.5em; font-weight: 700; margin: 0.5em 0; }
:deep(.ProseMirror h2) { font-size: 1.3em; font-weight: 700; margin: 0.5em 0; }
:deep(.ProseMirror h3) { font-size: 1.1em; font-weight: 700; margin: 0.5em 0; }
:deep(.ProseMirror strong) { font-weight: 800; }
</style>
