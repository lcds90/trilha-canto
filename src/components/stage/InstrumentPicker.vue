<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { pickActiveTrail } from '@/lib/trails'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { pickerKeyAction } from '@/lib/instrumentPicker'

const emit = defineEmits<{ (e: 'close'): void; (e: 'step', delta: 1 | -1): void; (e: 'select', i: Instrument): void; (e: 'trails', i: Instrument): void }>()
const trails = useTrailsStore()
const options = computed(() => INSTRUMENTS.map(i => {
  const trail = pickActiveTrail(trails.trails, i.id, trails.lastTrailByInstrument)
  // Progresso de hoje: etapas concluídas sobre o total da trilha
  const progress = trail ? `(${trail.nodes.filter(n => n.completed).length}/${trail.nodes.length})` : ''
  return { ...i, trail, progress }
}))
const activeLabel = computed(() => INSTRUMENTS.find(i => i.id === trails.activeInstrument)?.label ?? '')
const switchTip = computed(() => `Trocar trilha de ${activeLabel.value} (${trails.visibleByInstrument(trails.activeInstrument).length})`)
const index = ref(Math.max(0, INSTRUMENTS.findIndex(i => i.id === trails.activeInstrument)))

function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const a = pickerKeyAction(e.key, index.value, options.value.length)
  if (!a) return
  // Botão focado com Tab (ex.: "Trocar trilha"): o Enter é dele
  if (a.type === 'choose' && (e.target as HTMLElement).tagName === 'BUTTON') return
  e.preventDefault()
  e.stopPropagation()
  if (a.type === 'move') index.value = a.index
  else if (a.type === 'step') emit('step', a.delta)
  else if (a.type === 'choose') emit('select', options.value[a.index]!.id)
  else emit('close')
}
// Captura: o seletor tem prioridade sobre os atalhos globais enquanto aberto
const listEl = ref<HTMLElement | null>(null)
const activeId = computed(() => `picker-opt-${options.value[index.value]?.id}`)
// Mobile: o seletor ocupa a tela toda abaixo da barra do Foco (mede a borda inferior dela)
const headerBottom = ref(0)
onMounted(() => {
  headerBottom.value = Math.max(0, listEl.value?.closest('.focus-bar')?.getBoundingClientRect().bottom ?? 0)
  document.addEventListener('keydown', onKey, true)
  document.documentElement.classList.add('instrument-picker-open')
  listEl.value?.focus()
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKey, true)
  document.documentElement.classList.remove('instrument-picker-open')
})

</script>

<template>
  <div class="picker-backdrop" :style="{ '--picker-top': `${headerBottom}px` }" @click="emit('close')"></div>
  <div ref="listEl" :style="{ '--picker-top': `${headerBottom}px` }" tabindex="-1" class="picker" role="listbox" aria-label="Instrumento" :aria-activedescendant="activeId">
    <p class="sheet-title" aria-hidden="true">Instrumento</p>
    <div v-for="(o, i) in options" :key="o.id" class="row">
      <button
        :id="`picker-opt-${o.id}`"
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
          <small>{{ o.trail ? o.trail.name : 'Sem trilha ativa · abrir trilhas' }}<template v-if="o.progress">{{ ' ' + o.progress }}</template></small>
        </span>
      </button>
      <button
        v-if="o.id === trails.activeInstrument"
        type="button"
        id="picker-switch"
        class="switch"
        :data-tip="switchTip"
        :aria-label="switchTip"
        @click="emit('trails', o.id)"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
        <span class="switch-txt"></span>
      </button>
    </div>
    <!-- Ajuda de teclado: some em telas de toque -->
    <p class="keys" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd> alternar</span>
      <span><kbd>Enter</kbd> escolher</span>
      <span><kbd>Esc</kbd> sair</span>
    </p>
  </div>
</template>

<style scoped>
.picker-backdrop { position: fixed; inset: 0; z-index: 40; }
.picker {
  position: absolute; top: calc(100% + 8px); left: 0; z-index: 41; width: 320px; padding: 6px;
  background: var(--surface-2); border: 1px solid var(--line-strong); border-radius: 14px;
  box-shadow: var(--shadow-pop);
}
.picker:focus { outline: none; }
.sheet-title { display: none; }
.keys {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; margin: 6px 2px 0; padding: 10px 8px 4px;
  border-top: 1px solid var(--line-2); font-size: var(--fs-caption); color: var(--text-muted);
}
.keys span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.keys kbd {
  min-width: 22px; padding: 2px 6px; border-radius: 6px; background: var(--surface-1); border: 1px solid var(--line-strong); border-bottom-width: 2px;
  color: var(--text); font-family: var(--font-display); font-weight: 700; font-size: var(--fs-caption); line-height: 1.3; text-align: center;
}
@media (hover: none) and (pointer: coarse) { .keys { display: none; } }
.opt {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-height: 48px;
  background: transparent; border: 1px solid transparent; border-radius: 10px; color: var(--text-soft); text-align: left;
}
.opt .txt { display: flex; flex-direction: column; min-width: 0; }
.opt strong { font-size: 15px; }
.opt small { font-size: 13px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opt.focus { background: var(--line-2); border-color: var(--line-strong); }
.row { position: relative; display: flex; align-items: center; }
.row .opt { flex: 1; min-width: 0; }
.row:has(.switch) .opt { padding-right: 104px; }
/* Desktop: pill "Trocar" com rótulo visível à direita da linha ativa; tooltip dá o detalhe */
.switch {
  position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
  height: 40px; padding: 0 12px; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft);
  transition: border-color .15s, color .15s;
}
.switch:hover, .switch:focus-visible, .switch.focus { color: var(--text-strong); border-color: var(--line-strong); background: var(--line-2); }
.switch.focus { outline: 2px solid var(--accent-line); outline-offset: 2px; }
.switch-txt::before { content: 'Trocar'; }
.switch::after {
  content: attr(data-tip); position: absolute; right: 0; bottom: calc(100% + 8px); white-space: nowrap;
  padding: 6px 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); box-shadow: 0 8px 20px rgb(0 0 0 / 0.35);
  color: var(--text-soft); font-size: var(--fs-label); font-weight: 500; pointer-events: none;
  opacity: 0; transform: translateY(4px); transition: opacity .15s, transform .15s; z-index: 2;
}
.switch:hover::after, .switch:focus-visible::after, .switch.focus::after { opacity: 1; transform: translateY(0); }
.opt.active, .opt.active svg { color: var(--accent-ink); }
@media (max-width: 640px) {
  .picker {
    position: fixed; left: 0; right: 0; bottom: 0; top: var(--picker-top, 0px); z-index: 2;
    width: auto; min-width: 0; border: 0; border-radius: 0; box-shadow: none; overflow-y: auto; background: var(--bg, #080816);
    padding: 12px 12px calc(12px + env(safe-area-inset-bottom));
  }
  .picker-backdrop { z-index: 1; top: var(--picker-top, 0px); background: var(--bg, #080816); }
  .sheet-title {
    display: block; margin: 8px 4px 12px; font-family: 'Space Grotesk', sans-serif;
    font-size: 22px; font-weight: 700; color: var(--text-strong);
  }
  /* Mobile: lista em linhas largas; "Trocar trilha" vira pill dentro da linha ativa */
  .row { gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  .row:last-child { border-bottom: 0; }
  .opt { flex: 1; min-width: 0; min-height: 60px; padding: 10px 12px; font-size: 16px; }
  .opt small { font-size: 13px; }
  .opt.focus { background: transparent; border-color: transparent; }
  .row:has(.switch) .opt { padding-right: 12px; }
  .switch {
    position: static; transform: none; flex: none; width: auto; height: 40px; padding: 0 14px; gap: 8px;
    border-radius: 999px;
  }
  .switch-txt { display: inline; font-weight: 600; white-space: nowrap; }
  .switch-txt::before { content: 'Trocar trilha'; }
  .switch::after { display: none; }
}
/* Janela estreita com mouse: a opção marcada pelo teclado continua visível */
@media (max-width: 640px) and (hover: hover) { .opt.focus { background: var(--line-2); border-color: var(--line-strong); } }
</style>

<style>
/* Mobile: com o seletor aberto, a barra do player (Praticar) some */
@media (max-width: 640px) {
  html.instrument-picker-open .mobile-bar { display: none !important; }
}
</style>
