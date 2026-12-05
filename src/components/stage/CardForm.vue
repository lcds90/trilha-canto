<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import RichTextEditor from '@/components/RichTextEditor.vue'
import { MEDIA_LABEL, extraMedia, formatTime, mainVideo, parseTime } from '@/lib/media'
import type { CardKind, Exercise, MediaItem, MediaKind } from '@/types'
import { CADENCE_TOOLTIP, clampCadence } from '@/lib/cadence'

const routineStore = useRoutineStore()
const playerStore = usePlayerStore()

const node = computed(() => playerStore.activeNode)
const isNew = computed(() => playerStore.editingCardId === 'new')
const source = computed<Exercise | null>(() =>
  isNew.value ? null : node.value?.exercises.find(e => e.id === playerStore.editingCardId) ?? null,
)

type TsRow = { id: string; t: string; label: string }
type MediaRow = { id: string; type: MediaKind; url: string; title: string }

const src = source.value
const video = mainVideo(src)
const form = reactive({
  kind: (src?.kind ?? 'video') as CardKind,
  name: src?.name ?? '',
  durationLabel: src?.durationLabel ?? '',
  url: video?.url ?? '',
  notes: src?.notes ?? '',
  referencePhotoUrl: src?.referencePhotoUrl ?? '',
  ts: (src?.timestamps ?? []).map(m => ({ id: m.id, t: formatTime(m.t), label: m.label })) as TsRow[],
  instruction: src?.instruction ?? '',
  cadenceOn: !!src?.cadence,
  cadence: {
    bpm: src?.cadence?.bpm ?? 60,
    beatsPerMeasure: src?.cadence?.beatsPerMeasure ?? 4,
    seconds: src?.cadence?.seconds ?? 60,
    repetitions: src?.cadence?.repetitions ?? 1,
    visualOnly: !!src?.cadence?.visualOnly,
  },
  media: extraMedia(src).map(m => ({ id: m.id, type: m.type, url: m.url, title: m.title ?? '' })) as MediaRow[],
})

function addTs() {
  form.ts.push({ id: `ts-${Date.now()}`, t: '', label: '' })
}
function addMedia() {
  form.media.push({ id: `media-${Date.now()}`, type: 'image', url: '', title: '' })
}

function close() {
  playerStore.editingCardId = null
}

function save() {
  if (!node.value) return
  const media: MediaItem[] = []
  if (form.url.trim()) {
    media.push({ id: video?.id ?? `media-${Date.now()}-v`, type: 'video', url: form.url.trim(), duration: video?.url === form.url.trim() ? video?.duration : undefined })
  }
  for (const m of form.media) {
    if (m.url.trim()) media.push({ id: m.id, type: m.type, url: m.url.trim(), title: m.title.trim() || undefined })
  }
  const data: Partial<Exercise> = {
    kind: form.kind,
    name: form.name.trim() || 'Novo card',
    durationLabel: form.durationLabel.trim() || undefined,
    notes: form.notes,
    referencePhotoUrl: form.referencePhotoUrl.trim() || undefined,
    timestamps: form.ts
      .filter(r => r.t.trim() || r.label.trim())
      .map(r => ({ id: r.id, t: parseTime(r.t), label: r.label.trim() || 'Marcador' })),
    media,
    instruction: form.instruction.trim() || undefined,
    cadence: form.cadenceOn ? clampCadence(form.cadence) : undefined,
  }
  if (isNew.value) {
    const id = routineStore.createCard(node.value.id, data)
    const idx = node.value.exercises.findIndex(e => e.id === id)
    if (idx !== -1) playerStore.selectCard(idx)
  } else if (source.value) {
    routineStore.updateExercise(node.value.id, source.value.id, data)
  }
  close()
}

const KINDS: MediaKind[] = ['image', 'audio', 'pdf', 'reference']
</script>

<template>
  <form class="card-form" @submit.prevent="save" @keydown.esc="close">
    <h2>{{ isNew ? 'Novo card' : 'Editar card' }}</h2>

    <div role="group" aria-label="Tipo de card" class="seg">
      <button type="button" :aria-pressed="form.kind === 'video'" :class="{ on: form.kind === 'video' }" @click="form.kind = 'video'">Vídeo do YouTube</button>
      <button type="button" :aria-pressed="form.kind === 'media'" :class="{ on: form.kind === 'media' }" @click="form.kind = 'media'">Sem vídeo · foto e mídias</button>
    </div>

    <div v-if="form.kind === 'video'" class="group">
      <label>Link do YouTube
        <input v-model="form.url" type="url" placeholder="https://youtube.com/watch?v=…" />
      </label>
      <div class="sub">Marcadores (timestamps)</div>
      <div v-for="(r, i) in form.ts" :key="r.id" class="ts-row">
        <input v-model="r.t" aria-label="Tempo" placeholder="0:45" class="t" />
        <input v-model="r.label" aria-label="Descrição do marcador" placeholder="O que acontece aqui" class="grow" />
        <button type="button" class="x" aria-label="Remover marcador" @click="form.ts.splice(i, 1)">×</button>
      </div>
      <button type="button" class="dashed" @click="addTs">+ Marcador</button>
    </div>

    <div v-else class="group">
      <label>Foto de referência (link da imagem)
        <input v-model="form.referencePhotoUrl" type="url" placeholder="https://…/postura.jpg" />
      </label>
      <img v-if="form.referencePhotoUrl" :src="form.referencePhotoUrl" alt="Prévia da foto de referência" class="preview" />
      <div class="sub">Mídias (imagem, áudio, PDF ou link)</div>
      <div v-for="(m, i) in form.media" :key="m.id" class="media-row">
        <select v-model="m.type" aria-label="Tipo de mídia">
          <option v-for="k in KINDS" :key="k" :value="k">{{ MEDIA_LABEL[k] }}</option>
        </select>
        <input v-model="m.title" aria-label="Nome da mídia" placeholder="Nome" class="name" />
        <input v-model="m.url" aria-label="Link da mídia" type="url" placeholder="https://…" class="grow" />
        <button type="button" class="x" aria-label="Remover mídia" @click="form.media.splice(i, 1)">×</button>
      </div>
      <button type="button" class="dashed" @click="addMedia">+ Adicionar mídia</button>
    </div>

    <div class="two">
      <label class="grow">Título
        <input v-model="form.name" required />
      </label>
      <label class="dur">Duração
        <input v-model="form.durationLabel" placeholder="3:00" />
      </label>
    </div>

    <label>Instrução
      <input v-model="form.instruction" placeholder="Ex.: ⚡ Staccato ('S')" />
    </label>

    <div class="group cadence">
      <label class="check">
        <input v-model="form.cadenceOn" type="checkbox" /> Cadência
        <span class="info" tabindex="0" aria-describedby="cadence-form-tip">ⓘ<span id="cadence-form-tip" role="tooltip" class="tip-pop">{{ CADENCE_TOOLTIP }}</span></span>
      </label>
      <div v-if="form.cadenceOn" class="cadence-row">
        <label class="num">BPM
          <input v-model.number="form.cadence.bpm" type="number" min="30" max="260" />
        </label>
        <label class="num">Compasso
          <input v-model.number="form.cadence.beatsPerMeasure" type="number" min="1" max="12" />
        </label>
        <label class="num">Duração (s)
          <input v-model.number="form.cadence.seconds" type="number" min="2" max="600" />
        </label>
        <label class="num">Repetições
          <input v-model.number="form.cadence.repetitions" type="number" min="1" max="50" />
        </label>
        <label class="check"><input v-model="form.cadence.visualOnly" type="checkbox" /> Só visual (sem som)</label>
      </div>
    </div>

    <div class="field">
      <span class="lbl">Anotações</span>
      <div class="rte"><RichTextEditor v-model="form.notes" /></div>
    </div>

    <div class="foot">
      <button type="button" class="ghost" @click="close">Cancelar</button>
      <button type="submit" class="primary">Salvar card</button>
    </div>
  </form>
</template>

<style scoped>
.card-form { padding: 22px; border-radius: 16px; background: var(--surface-1); border: 1px solid var(--accent); display: flex; flex-direction: column; gap: 14px; }
h2 { font-family: var(--font-display); font-size: var(--fs-title-lg); color: var(--text-strong); }
.seg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 4px; border-radius: 12px; background: var(--surface-0); border: 1px solid var(--line-2); }
.seg button { min-height: 40px; border-radius: 9px; font-size: var(--fs-body); font-weight: 600; border: 0; background: transparent; color: var(--text-soft); }
.seg button.on { background: var(--accent); color: var(--on-accent); }
.group { display: flex; flex-direction: column; gap: 10px; }
label, .field { display: flex; flex-direction: column; gap: 6px; font-size: var(--fs-label); color: var(--text-muted); }
.lbl { font-size: var(--fs-label); }
.sub { font-size: var(--fs-label); color: var(--text-muted); }
input, select {
  height: 44px; padding: 0 12px; border-radius: 10px; background: var(--surface-0); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-body); min-width: 0;
}
input:focus, select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.ts-row, .media-row { display: flex; gap: 8px; }
.ts-row .t { width: 80px; color: var(--accent-ink); font-family: var(--font-display); }
.media-row select { width: 100px; }
.media-row .name { width: 140px; }
.grow { flex: 1; min-width: 0; }
.x { width: 44px; height: 44px; flex: none; border-radius: 8px; background: transparent; border: 1px solid var(--line-strong); color: #FDA4AF; font-size: var(--fs-title); }
.dashed { align-self: flex-start; height: 36px; padding: 0 12px; border-radius: 8px; background: transparent; border: 1px dashed var(--line-strong); color: var(--text-soft); font-size: var(--fs-label); }
.preview { max-height: 160px; max-width: 100%; align-self: flex-start; border-radius: 10px; border: 1px solid var(--line-2); }
.two { display: flex; gap: 12px; }
.dur { width: 110px; }
.check { flex-direction: row; align-items: center; gap: 8px; color: var(--text); }
.check input { width: 18px; height: 18px; }
.cadence-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
.cadence-row .num { width: 110px; }
.info { position: relative; color: var(--accent-ink); cursor: help; }
.info .tip-pop { display: none; position: absolute; top: calc(100% + 6px); left: 0; z-index: 20; width: 260px; padding: 10px 12px; border-radius: 10px; background: var(--surface-1); backdrop-filter: blur(8px); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-label); line-height: 1.4; }
.info:hover .tip-pop, .info:focus .tip-pop { display: block; }
.foot { display: flex; justify-content: flex-end; gap: 8px; }
.ghost { height: 44px; padding: 0 16px; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font-size: var(--fs-body); }
.primary { height: 44px; padding: 0 20px; border-radius: 10px; background: var(--accent); border: 0; color: var(--on-accent); font-weight: 700; font-size: var(--fs-body); }
@media (max-width: 640px) {
  .media-row { flex-wrap: wrap; }
  .media-row .grow { flex-basis: 100%; order: 3; }
}
</style>
