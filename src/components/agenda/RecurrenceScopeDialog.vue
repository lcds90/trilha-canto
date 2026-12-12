<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { SlotScope } from '@/lib/calendarApi'
import { trapTab } from '@/composables/useFocusTrap'

/** Pergunta o alcance de uma alteração em evento recorrente. */
defineProps<{ title?: string }>()
const emit = defineEmits<{ (e: 'pick', scope: SlotScope): void; (e: 'cancel'): void }>()
const first = ref<HTMLButtonElement | null>(null)
const dialog = ref<HTMLElement | null>(null)
const opener = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null

function onKey(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') { e.preventDefault(); emit('cancel') }
  trapTab(e, dialog.value)
}
onMounted(() => { window.addEventListener('keydown', onKey, true); first.value?.focus() })
onUnmounted(() => { window.removeEventListener('keydown', onKey, true); opener?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="rs-back" @click.self="emit('cancel')">
      <div ref="dialog" class="rs" role="dialog" aria-modal="true" aria-labelledby="rs-t">
        <h3 id="rs-t">{{ title ?? 'Este horário se repete' }}</h3>
        <p>Aplicar a mudança a quais ocorrências?</p>
        <div class="rs-actions">
          <button ref="first" type="button" class="rs-btn" @click="emit('pick', 'one')">Só este</button>
          <button type="button" class="rs-btn" @click="emit('pick', 'following')">Este e os seguintes</button>
          <button type="button" class="rs-btn ghost" @click="emit('cancel')">Cancelar</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.rs-back { position: fixed; inset: 0; z-index: 1300; display: grid; place-items: center; background: rgb(4 5 14 / 0.6); backdrop-filter: blur(4px); padding: 16px; }
.rs { width: min(380px, 100%); padding: 20px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--line-2); box-shadow: var(--shadow-pop); color: var(--text); }
.rs h3 { font-family: var(--font-display); font-size: var(--fs-title); font-weight: 600; margin: 0 0 4px; }
.rs p { margin: 0 0 14px; color: var(--text-muted); font-size: var(--fs-body); }
.rs-actions { display: flex; flex-direction: column; gap: 8px; }
.rs-btn { padding: 10px 14px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
.rs-btn:hover { border-color: var(--accent); }
.rs-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.rs-btn.ghost { background: transparent; border-color: transparent; color: var(--text-muted); }
</style>
