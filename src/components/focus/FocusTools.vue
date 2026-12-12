<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import gsap from 'gsap'
import { useKeyboardCapture } from '@/composables/useKeyboardCapture'
import { useTrailsStore } from '@/stores/trails'
import { usePlayerStore } from '@/stores/player'
import InstrumentPicker from '@/components/stage/InstrumentPicker.vue'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { shortcutBlocked } from '@/lib/shortcuts'
import { useStartScreen } from '@/composables/useStartScreen'

/** Ferramentas do Foco: instrumento e as três telas (Foco, Afinador, Metrônomo). */
const route = useRoute()
const router = useRouter()
const { captured: keysCaptured } = useKeyboardCapture()
const trailsStore = useTrailsStore()
const playerStore = usePlayerStore()
const { launcherOpen, closeLauncher, markStarted } = useStartScreen()

// Seletor de instrumento (atalho I); sem trilha visível → pede a página de trilhas
const pickerOpen = ref(false)
const instrumentBtn = ref<HTMLButtonElement | null>(null)
let returnFocus = true
watch(pickerOpen, (o) => {
  if (!o && returnFocus) nextTick(() => instrumentBtn.value?.focus())
  returnFocus = true
})
const instrumentLabel = computed(() => INSTRUMENTS.find(i => i.id === trailsStore.activeInstrument)?.label ?? '')

// Com foco (ou lista aberta) o botão vira split: mostra a trilha, e ↑ ↓ trocam sem abrir
const focused = ref(false)
const split = computed(() => focused.value || pickerOpen.value)
const trailRing = computed(() => INSTRUMENTS.flatMap(i => trailsStore.visibleByInstrument(i.id)))
const trailName = computed(() => trailsStore.activeTrail?.name ?? instrumentLabel.value)
const buttonText = computed(() => (split.value ? trailName.value : instrumentLabel.value))

// Troca animada: a largura acompanha o texto novo, que entra pelo lado da seta (↑ de cima, ↓ de baixo)
const labelEl = ref<HTMLElement | null>(null)
const clipEl = ref<HTMLElement | null>(null)
let direction = 0
watch([split, buttonText], async () => {
  const clip = clipEl.value
  const label = labelEl.value
  const dir = direction
  direction = 0
  if (!clip || !label || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = clip.offsetWidth
  gsap.killTweensOf([clip, label])
  gsap.set(clip, { clearProps: 'width' })
  await nextTick()
  gsap.fromTo(clip, { width: from }, { width: clip.offsetWidth, duration: .28, ease: 'expo.out', clearProps: 'width' })
  gsap.fromTo(label, { y: dir ? 12 * dir : 8, opacity: 0 }, { y: 0, opacity: 1, duration: .28, ease: 'expo.out', clearProps: 'transform,opacity' })
})

function chooseInstrument(i: Instrument) {
  pickerOpen.value = false
  if (trailsStore.visibleByInstrument(i).length === 0) { trailsStore.openTrailsPage(i); return }
  trailsStore.setInstrument(i)
  leaveLauncher()
}
/** Escolher pelo menu também vale como começar: o painel de trilhas sai da frente. */
function leaveLauncher() {
  if (!launcherOpen.value) return
  markStarted()
  closeLauncher()
}
// Telas navegáveis; RouterLink marca a atual com .is-current e aria-current="page". ← → percorrem nesta ordem, com o seletor de instrumento antes do Foco.
const MODE_LINKS = [
  { to: '/foco', label: 'Foco', tip: 'Foco', icon: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z' },
  { to: '/afinador', label: 'Afinador em tela cheia', tip: 'Afinador', icon: 'M9 2v8a3 3 0 0 0 6 0V2M12 13v9M9 22h6' },
  { to: '/metronomo', label: 'Metrônomo em tela cheia', tip: 'Metrônomo', icon: 'M9 3h6l4 18H5L9 3zM12 16l5-9M7 16h10' },
] as const
/**
 * ← →: uma fila só [botão de trilha, Foco, Afinador, Metrônomo], em anel.
 * No botão, quem troca de trilha é ↑ ↓.
 */
function step(delta: 1 | -1) {
  if (pickerOpen.value || document.activeElement === instrumentBtn.value) {
    if (pickerOpen.value) {
      returnFocus = false
      pickerOpen.value = false
    }
    instrumentBtn.value?.blur()
    const dest = delta > 0 ? '/foco' : '/metronomo'
    if (route.path !== dest) void router.push(dest)
    return
  }
  const at = MODE_LINKS.findIndex(m => m.to === route.path)
  if (at < 0) return
  const dest = MODE_LINKS[at + delta]?.to
  if (dest) void router.push(dest)
  else instrumentBtn.value?.focus()
}
/** ↑ ↓ com o botão em foco: trocam de trilha e param nas pontas (quem sai é ← → ou Esc). */
function cycleTrail(delta: 1 | -1) {
  const next = trailRing.value[trailRing.value.findIndex(t => t.id === trailsStore.activeTrail?.id) + delta]
  if (!next) return
  direction = delta
  trailsStore.activate(next.id)
}
function onKey(e: KeyboardEvent) {
  const arrow = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
  const vertical = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
  // Antes do bloqueio: até a tecla segurada precisa ser consumida, senão anda nos cards
  if (vertical && !pickerOpen.value && e.target === instrumentBtn.value && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    if (!e.repeat && !playerStore.routineEditing && !playerStore.editingCardId) cycleTrail(vertical)
    return
  }
  // Setas valem também no modo Teclado: as notas usam só letras
  if (e.defaultPrevented || shortcutBlocked(e, { captured: keysCaptured.value && !arrow, editing: playerStore.routineEditing || !!playerStore.editingCardId })) return
  // Com um diálogo aberto, a tela de trás não muda
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
  if (arrow) {
    e.preventDefault()
    step(arrow)
  } else if (e.key.toLowerCase() === 'i') pickerOpen.value = true
}
onMounted(() => document.addEventListener('keydown', onKey))
onUnmounted(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="focus-tools">
      <div class="instrument-wrap">
        <button
          ref="instrumentBtn"
          type="button"
          class="icon-btn instrument-btn"
          :class="{ split }"
          :aria-label="`Instrumento: ${instrumentLabel}, trilha ${trailName} (I). Setas ↑ ↓ trocam de trilha`"
          :aria-expanded="pickerOpen"
          aria-haspopup="listbox"
          v-tooltip="split ? `↑ ↓ trocam · Enter lista` : `Instrumento (I)`"
          @click="pickerOpen = !pickerOpen"
          @focus="focused = true"
          @blur="focused = false"
          @keydown.esc="instrumentBtn?.blur()"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[trailsStore.activeInstrument]" /></svg>
          <span ref="clipEl" class="lbl-clip"><span ref="labelEl" class="lbl">{{ buttonText }}</span></span>
          <svg v-show="split" class="updown hide-sm" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 9 5-5 5 5M7 15l5 5 5-5" /></svg>
          <span class="seg">
            <svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </button>
        <span class="sr-only" aria-live="polite">{{ split ? trailName : '' }}</span>
        <InstrumentPicker v-if="pickerOpen" @step="step" @close="pickerOpen = false" @select="chooseInstrument" @trails="i => { pickerOpen = false; trailsStore.openTrailsPage(i) }" />
      </div>
      <nav class="mode-nav" aria-label="Telas">
        <RouterLink
          v-for="m in MODE_LINKS"
          :key="m.to"
          :to="m.to"
          class="mode-btn"
          exact-active-class="is-current"
          :aria-label="m.label"
          aria-keyshortcuts="ArrowLeft ArrowRight"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="m.icon" /></svg>
          <span class="mode-tip" aria-hidden="true">{{ m.tip }} <kbd class="hide-sm">← →</kbd></span>
        </RouterLink>
      </nav>
  </div>
</template>

<style scoped>
.focus-tools { display: flex; align-items: center; gap: 8px; }
.icon-btn {
  height: 44px; min-width: 44px; padding: 0 14px; border-radius: 999px; display: flex; align-items: center; gap: 8px;
  background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text-soft); font-size: var(--fs-body);
}
.instrument-wrap { position: relative; }
.chev, .updown { flex: none; color: var(--text-muted); }
.lbl-clip { display: block; overflow: hidden; white-space: nowrap; }
.lbl { display: block; max-width: 22ch; overflow: hidden; text-overflow: ellipsis; }
.seg { display: grid; place-items: center; align-self: stretch; border-left: 1px solid transparent; }
.instrument-btn.split { border-color: var(--line-strong); color: var(--text-strong); }
.instrument-btn.split .seg { border-left-color: var(--line-strong); padding-left: 10px; }
.instrument-btn:focus-visible { outline: 2px solid var(--text-muted); outline-offset: 1px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* Grupo segmentado de telas: um contêiner, três alvos colados (cabe no celular) */
.mode-nav { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); }
.mode-btn {
  width: 40px; height: 40px; display: grid; place-items: center; border-radius: 999px; color: var(--text-soft);
  transition: background-color .15s ease-out, color .15s ease-out;
}
.mode-btn:hover { color: var(--text); background: var(--surface-1); }
.mode-btn:focus-visible { outline: 2px solid var(--text-muted); outline-offset: 1px; }
/* Rota ativa: superfície elevada + contorno + texto forte. Neutro de propósito:
   o amarelo fica com o "agora" dentro da tela (The One Light Rule). */
.mode-btn.is-current { color: var(--text-strong); background: var(--surface-1); box-shadow: inset 0 0 0 1px var(--line-strong); }
/* Tooltip próprio (não title): aparece no hover com atraso curto e no foco de teclado */
.mode-btn { position: relative; }
.mode-tip { position: absolute; top: calc(100% + 10px); left: 50%; z-index: 50; padding: 6px 10px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--line-2); box-shadow: 0 8px 20px rgb(0 0 0 / 0.35); color: var(--text-soft); font-size: var(--fs-label); font-weight: 500; white-space: nowrap; pointer-events: none; opacity: 0; transform: translate(-50%, -4px); transition: opacity .15s ease-out, transform .15s ease-out; }
@media (hover: hover) { .mode-btn:hover .mode-tip { opacity: 1; transform: translate(-50%, 0); transition-delay: .3s; } }
.mode-btn:focus-visible .mode-tip { opacity: 1; transform: translate(-50%, 0); }
@media (prefers-reduced-motion: reduce) { .mode-btn, .mode-tip { transition: none; } }
kbd {
  display: inline-block; min-width: 28px; padding: 3px 8px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--line-2);
  color: var(--accent-ink); font-family: var(--font-display); font-weight: 700; font-size: var(--fs-label); text-align: center;
}
@media (max-width: 640px) { .hide-sm { display: none; } .lbl { max-width: 12ch; } }
/* Telas estreitas: menos respiro, para o nome da trilha caber sem rolagem lateral */
@media (max-width: 380px) {
  .focus-tools { gap: 4px; }
  .instrument-btn { padding: 0 8px; gap: 6px; }
  .instrument-btn.split .seg { padding-left: 6px; }
}
</style>
