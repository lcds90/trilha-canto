<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { pickActiveTrail } from '@/lib/trails'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { pickerKeyAction } from '@/lib/instrumentPicker'

const emit = defineEmits<{ (e: 'close'): void; (e: 'select', i: Instrument): void; (e: 'trails', i: Instrument): void }>()
const trails = useTrailsStore()

const options = computed(() => INSTRUMENTS.map(i => ({
  ...i,
  trail: pickActiveTrail(trails.trails, i.id, trails.lastTrailByInstrument),
})))
const activeLabel = computed(() => INSTRUMENTS.find(i => i.id === trails.activeInstrument)?.label ?? '')
const switchTip = computed(() => `Trocar trilha de ${activeLabel.value} (${trails.visibleByInstrument(trails.activeInstrument).length})`)
const index = ref(Math.max(0, INSTRUMENTS.findIndex(i => i.id === trails.activeInstrument)))

// Foco visual na ação lateral "Trocar trilha" (→ entra, ← sai, Enter abre)
const side = ref(false)
function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const a = pickerKeyAction(e.key, index.value, options.value.length)
  if (!a) return
  e.preventDefault()
  e.stopPropagation()
  const hasSide = options.value[index.value]?.id === trails.activeInstrument
  if (a.type === 'move') { index.value = a.index; side.value = false }
  else if (a.type === 'side') side.value = a.on && hasSide
  else if (a.type === 'choose') {
    if (side.value && hasSide) emit('trails', trails.activeInstrument)
    else emit('select', options.value[a.index]!.id)
  }
  else emit('close')
}
// Captura: o seletor tem prioridade sobre os atalhos globais enquanto aberto
const listEl = ref<HTMLElement | null>(null)
const activeId = computed(() => side.value ? 'picker-switch' : `picker-opt-${options.value[index.value]?.id}`)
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
  <div ref="listEl" :style="{ '--picker-top': `${headerBottom}px` }" tabindex="-1" class="picker" role="listbox" aria-label="Instrumento (→ trocar trilha)" :aria-activedescendant="activeId">
    <p class="sheet-title" aria-hidden="true">Instrumento</p>
    <div v-for="(o, i) in options" :key="o.id" class="row">
      <button
        :id="`picker-opt-${o.id}`"
        type="button"
        role="option"
        class="opt"
        :class="{ focus: i === index, active: o.id === trails.activeInstrument }"
        :aria-selected="o.id === trails.activeInstrument"
        @mouseenter="index = i; side = false"
        @click="emit('select', o.id)"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[o.id]" /></svg>
        <span class="txt">
          <strong>{{ o.label }}</strong>
          <small>{{ o.trail ? o.trail.name : 'Sem trilha ativa · abrir trilhas' }}</small>
        </span>
      </button>
      <button
        v-if="o.id === trails.activeInstrument"
        type="button"
        id="picker-switch"
        class="switch"
        :class="{ focus: side && i === index }"
        :data-tip="switchTip"
        :aria-label="switchTip"
        @click="emit('trails', o.id)"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
        <span class="switch-txt"></span>
      </button>
    </div>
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
  height: 34px; padding: 0 12px; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft);
  transition: border-color .15s, color .15s;
}
.switch:hover, .switch:focus-visible, .switch.focus { color: var(--text-strong); border-color: var(--line-strong); background: var(--line-2); }
.switch.focus { outline: 2px solid var(--accent-line); outline-offset: 2px; }
.switch-txt::before { content: 'Trocar'; }
.switch::after {
  content: attr(data-tip); position: absolute; right: 0; bottom: calc(100% + 8px); white-space: nowrap;
  padding: 6px 10px; border-radius: 8px; background: var(--inverse-bg); border: 0;
  color: var(--inverse-fg); font-size: var(--fs-caption); font-weight: 600; pointer-events: none;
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
</style>

<style>
/* Mobile: com o seletor aberto, a barra do player (Praticar) some */
@media (max-width: 640px) {
  html.instrument-picker-open .mobile-bar { display: none !important; }
}
</style>
