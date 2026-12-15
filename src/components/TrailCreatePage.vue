<script setup lang="ts">
import { ref, watch } from 'vue'
import FullPage from '@/components/FullPage.vue'
import { useTrailsStore } from '@/stores/trails'
import { usePlayerStore } from '@/stores/player'
import { createTrail } from '@/lib/trails'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import StageListEditor from '@/components/StageListEditor.vue'
import { applyDrafts, newDraft, type StageDraft } from '@/lib/stages'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'

/** "Criar do zero": nome + instrumento → trilha manual com as etapas definidas aqui, ativa e em modo de edição. */
const props = defineProps<{ initialInstrument?: Instrument }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'created'): void }>()

const trails = useTrailsStore()
const player = usePlayerStore()
const name = ref('')
const instrument = ref<Instrument>(props.initialInstrument ?? trails.activeInstrument)

const stages = ref<StageDraft[]>([newDraft()])
// Itens vinculados são do instrumento: trocar de instrumento os desmarca
watch(instrument, () => { stages.value = stages.value.map(d => ({ ...d, items: [] })) })

function submit() {
  const n = name.value.trim()
  if (!n) return
  const { nodes } = applyDrafts([], stages.value, trails.items)
  const t = createTrail({ name: n, instrument: instrument.value, origin: 'manual', nodes })
  trails.add(t)
  trails.activate(t.id)
  player.activeNodeIndex = 0
  player.editModeNodeId = nodes[0]!.id
  emit('created')
}
</script>

<template>
  <FullPage title="Criar do zero" subtitle="Dê um nome e escolha o instrumento. Defina as etapas; os cards você monta em seguida." back-label="Voltar" title-id="tc-title" width="read" autofocus="#tc-name" @close="emit('close')">
    <form class="tc-form" @submit.prevent="submit">
      <label class="tc-label" for="tc-name">Nome da trilha</label>
      <input id="tc-name" v-model="name" class="tc-input" type="text" maxlength="60" placeholder="Ex.: Repertório MPB" autocomplete="off" />
      <span class="tc-label" id="tc-inst">Instrumento</span>
      <div class="tc-inst" role="radiogroup" aria-labelledby="tc-inst">
        <button v-for="i in INSTRUMENTS" :key="i.id" type="button" role="radio" :aria-checked="instrument === i.id" class="tc-opt" :class="{ on: instrument === i.id }" @click="instrument = i.id">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[i.id]" /></svg>
          {{ i.label }}
        </button>
      </div>
      <span class="tc-label">Etapas</span>
      <StageListEditor v-model="stages" :instrument="instrument" />
      <button type="submit" class="tc-submit" :disabled="!name.trim()">Criar trilha</button>
    </form>
  </FullPage>
</template>

<style scoped>
.tc-form { display: grid; gap: 12px; max-width: 520px; }
.tc-label { color: var(--text-soft); font-weight: 600; }
.tc-input { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--line-strong); background: var(--surface-0); color: var(--text-strong); font: inherit; }
.tc-input:focus-visible, .tc-opt:focus-visible, .tc-submit:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.tc-inst { display: flex; flex-wrap: wrap; gap: 8px; }
.tc-opt { min-height: 44px; display: inline-flex; align-items: center; gap: 8px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; font-weight: 600; cursor: pointer; }
.tc-opt.on { background: var(--accent); border-color: var(--accent); color: #1a1500; }
.tc-submit { margin-top: 12px; min-height: 48px; border-radius: 999px; border: 0; background: var(--accent); color: #1a1500; font: inherit; font-weight: 700; cursor: pointer; }
.tc-submit:disabled { opacity: .5; cursor: not-allowed; }
</style>
