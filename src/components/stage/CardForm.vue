<script setup lang="ts">
import { fadeEnter } from '@/composables/listMotion'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import RichTextEditor from '@/components/RichTextEditor.vue'
import { MEDIA_LABEL, extraMedia, extractYouTubeId, formatTime, mainVideo, parseTime } from '@/lib/media'
import type { CardKind, Exercise, MediaItem, MediaKind } from '@/types'
import { CADENCE_TOOLTIP, clampCadence } from '@/lib/cadence'
import { getVideoMeta, type VideoMeta } from '@/lib/ytCache'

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
  url: video?.url ?? '',
  notes: src?.notes ?? '',
  referencePhotoUrl: src?.referencePhotoUrl ?? '',
  ts: (src?.timestamps ?? []).map(m => ({ id: m.id, t: formatTime(m.t), label: m.label })) as TsRow[],
  instruction: src?.instruction ?? '',
  cadenceOn: !!src?.cadence,
  intervalDir: (src?.intervals?.direction ?? 'mixed') as NonNullable<Exercise['intervals']>['direction'],
  cadence: {
    bpm: src?.cadence?.bpm ?? 60,
    beatsPerMeasure: src?.cadence?.beatsPerMeasure ?? 4,
    seconds: src?.cadence?.seconds ?? 60,
    repetitions: src?.cadence?.repetitions ?? 1,
    visualOnly: !!src?.cadence?.visualOnly,
  },
  media: extraMedia(src).map(m => ({ id: m.id, type: m.type, url: m.url, title: m.title ?? '' })) as MediaRow[],
})

// Ao colar o link: título, canal, duração e capítulos vêm do cache/API (fallback oEmbed)
const meta = ref<VideoMeta | null>(null)
const metaLoading = ref(false)
let lookupId = ''
async function lookupVideo() {
  const id = extractYouTubeId(form.url)
  if (!id || id === lookupId) return
  lookupId = id
  metaLoading.value = true
  const m = await getVideoMeta(id).catch(() => null)
  metaLoading.value = false
  if (lookupId !== id) return
  meta.value = m
  if (m?.title && !form.name.trim()) form.name = m.title
}
onMounted(() => { if (form.url) lookupVideo() })
function onPaste() { setTimeout(lookupVideo) }
const chaptersAvailable = computed(() =>
  form.ts.length === 0 && meta.value?.videoId === extractYouTubeId(form.url) ? (meta.value?.chapters.length ?? 0) : 0)
function importChapters() {
  form.ts = (meta.value?.chapters ?? []).map(c => ({ id: `ts-${Date.now()}-${c.t}`, t: formatTime(c.t), label: c.label }))
}

function addTs() {
  form.ts.push({ id: `ts-${Date.now()}`, t: '', label: '' })
}
function addMedia() {
  form.media.push({ id: `media-${Date.now()}`, type: 'image', url: '', title: '' })
}

function close() {
  playerStore.editingCardId = null
}

// Tela cheia: trava o scroll do fundo e leva o foco para o formulário
const sheet = ref<HTMLElement | null>(null)
let prevOverflow = ''
onMounted(async () => {
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  await nextTick()
  sheet.value?.querySelector<HTMLElement>('.seg button.on, input')?.focus({ preventScroll: true })
})
onUnmounted(() => {
  document.body.style.overflow = prevOverflow
})

function save() {
  if (!node.value) return
  const media: MediaItem[] = []
  if (form.url.trim()) {
    const sameVideo = meta.value && meta.value.videoId === extractYouTubeId(form.url)
    const duration = video?.url === form.url.trim() ? video?.duration : undefined
    media.push({ id: video?.id ?? `media-${Date.now()}-v`, type: 'video', url: form.url.trim(), duration: duration ?? (sameVideo ? meta.value?.duration : undefined) })
  }
  for (const m of form.media) {
    if (m.url.trim()) media.push({ id: m.id, type: m.type, url: m.url.trim(), title: m.title.trim() || undefined })
  }
  const data: Partial<Exercise> = {
    kind: form.kind,
    name: form.name.trim() || 'Novo card',
    notes: form.notes,
    referencePhotoUrl: form.referencePhotoUrl.trim() || undefined,
    timestamps: form.ts
      .filter(r => r.t.trim() || r.label.trim())
      .map(r => ({ id: r.id, t: parseTime(r.t), label: r.label.trim() || 'Marcador' })),
    media,
    instruction: form.instruction.trim() || undefined,
    cadence: form.cadenceOn ? clampCadence(form.cadence) : undefined,
    intervals: form.kind === 'intervals' ? { direction: form.intervalDir } : undefined,
    // Passos do teclado não são editáveis: mantém os do card (ou livre, se novo)
    midi: form.kind === 'midi' ? (src?.midi ?? { mode: 'free', steps: [] }) : undefined,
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

// Cadência desligada: os campos seguem visíveis, desabilitados e com '-'
const CADENCE_FIELDS = [
  { key: 'bpm', label: 'BPM', min: 30, max: 260 },
  { key: 'beatsPerMeasure', label: 'Compasso', min: 1, max: 12 },
  { key: 'seconds', label: 'Duração (s)', min: 2, max: 600 },
  { key: 'repetitions', label: 'Repetições', min: 1, max: 50 },
] as const

const KINDS: MediaKind[] = ['image', 'audio', 'pdf', 'reference']

// O formulário surge em vez de substituir a prática de repente
const formEl = ref<HTMLElement | null>(null)
onMounted(() => { if (formEl.value) fadeEnter(formEl.value, () => {}) })
</script>

<template>
  <Teleport to="body">
  <div ref="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="card-form-title">
  <form ref="formEl" class="card-form" @submit.prevent="save" @keydown.esc="close">
    <header class="head">
      <button type="button" class="close" aria-label="Fechar sem salvar" @click="close">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
      </button>
      <div class="head-text">
        <h2 id="card-form-title">{{ isNew ? 'Novo card' : 'Editar card' }}</h2>
        <small v-if="node">{{ node.title }}</small>
      </div>
    </header>

    <div class="body">

    <div role="group" aria-label="Tipo de card" class="seg">
      <button type="button" :aria-pressed="form.kind === 'video'" :class="{ on: form.kind === 'video' }" @click="form.kind = 'video'">Vídeo do YouTube</button>
      <button type="button" :aria-pressed="form.kind === 'media'" :class="{ on: form.kind === 'media' }" @click="form.kind = 'media'">Sem vídeo · foto e mídias</button>
      <button type="button" :aria-pressed="form.kind === 'intervals'" :class="{ on: form.kind === 'intervals' }" @click="form.kind = 'intervals'">Treino de intervalos</button>
      <button type="button" :aria-pressed="form.kind === 'midi'" :class="{ on: form.kind === 'midi' }" @click="form.kind = 'midi'">Teclado (MIDI)</button>
    </div>

    <div v-if="form.kind === 'intervals'" class="group">
      <label>Direção dos intervalos
        <select v-model="form.intervalDir">
          <option value="mixed">Conforme o progresso (recomendado)</option>
          <option value="asc">Só subindo</option>
          <option value="desc">Só descendo</option>
          <option value="harmonic">Notas juntas</option>
        </select>
      </label>
    </div>

    <div v-if="form.kind === 'video' || form.kind === 'midi'" class="group">
      <label>Link do YouTube
        <input v-model="form.url" type="url" placeholder="https://youtube.com/watch?v=…" @change="lookupVideo" @blur="lookupVideo" @paste="onPaste" />
      </label>
      <p v-if="metaLoading" class="yt-meta muted" role="status">Buscando informações do vídeo…</p>
      <div v-else-if="meta && meta.videoId === extractYouTubeId(form.url)" class="yt-meta">
        <img :src="meta.thumb" alt="" referrerpolicy="no-referrer" />
        <div>
          <strong>{{ meta.title || 'Vídeo do YouTube' }}</strong>
          <small>{{ [meta.channel, meta.duration ? formatTime(meta.duration) : ''].filter(Boolean).join(' · ') }}</small>
          <small v-if="meta.status !== 'ok'" class="warn">Vídeo indisponível para reprodução</small>
        </div>
      </div>
      <button v-if="chaptersAvailable" type="button" class="dashed" @click="importChapters">Importar {{ chaptersAvailable }} marcadores dos capítulos</button>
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

    <label>Título
      <input v-model="form.name" required />
    </label>

    <label>Instrução
      <input v-model="form.instruction" placeholder="Ex.: ⚡ Staccato ('S')" />
    </label>

    <div class="group cadence">
      <label class="check">
        <input v-model="form.cadenceOn" type="checkbox" /> Cadência
        <span class="info" tabindex="0" aria-describedby="cadence-form-tip">ⓘ<span id="cadence-form-tip" role="tooltip" class="tip-pop">{{ CADENCE_TOOLTIP }}</span></span>
      </label>
      <fieldset class="cadence-row" :disabled="!form.cadenceOn">
        <label v-for="f in CADENCE_FIELDS" :key="f.key" class="num">{{ f.label }}
          <input v-if="form.cadenceOn" v-model.number="form.cadence[f.key]" type="number" :min="f.min" :max="f.max" />
          <input v-else type="text" value="-" />
        </label>
        <label class="check"><input v-model="form.cadence.visualOnly" type="checkbox" /> Só visual (sem som)</label>
      </fieldset>
    </div>

    <div class="field">
      <span class="lbl">Anotações</span>
      <div class="rte"><RichTextEditor v-model="form.notes" /></div>
    </div>

    </div>

    <div class="foot">
      <button type="button" class="ghost" @click="close">Cancelar</button>
      <button type="submit" class="primary">Salvar card</button>
    </div>
  </form>
  </div>
  </Teleport>
</template>

<style scoped>
.sheet { position: fixed; inset: 0; z-index: 200; background: var(--bg, #080816); display: flex; justify-content: center; animation: sheet-in .22s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes sheet-in { from { opacity: 0; transform: translateY(16px); } }
@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
.card-form { width: 100%; max-width: 760px; height: 100%; display: flex; flex-direction: column; }
.head { flex: none; display: flex; align-items: center; gap: 12px; padding: calc(14px + env(safe-area-inset-top)) 20px 14px; border-bottom: 1px solid var(--line-2); }
.head-text { min-width: 0; display: flex; flex-direction: column; }
.head-text small { font-size: var(--fs-label); color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.close { width: 44px; height: 44px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); }
.close:hover { color: var(--text); border-color: var(--text-muted); }
.body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 20px; display: flex; flex-direction: column; gap: 16px; }
.foot { flex: none; display: flex; justify-content: flex-end; gap: 10px; padding: 12px 20px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line-2); background: var(--surface-0); }
@media (max-width: 640px) { .foot button { flex: 1; } .body { padding: 16px; } .head { padding-left: 16px; padding-right: 16px; } }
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
.check { flex-direction: row; align-items: center; gap: 8px; color: var(--text); }
.check input { width: 18px; height: 18px; }
.cadence-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin: 0; padding: 0; border: 0; min-width: 0; }
/* Cadência desligada: valores seguem visíveis, mas sem edição */
.cadence-row:disabled { opacity: .45; }
.cadence-row:disabled input { cursor: not-allowed; }
.cadence-row .num { width: 110px; }
.info { position: relative; color: var(--accent-ink); cursor: help; }
.info .tip-pop { display: none; position: absolute; top: calc(100% + 6px); left: 0; z-index: 20; width: 260px; padding: 10px 12px; border-radius: 10px; background: var(--surface-1); backdrop-filter: blur(8px); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-label); line-height: 1.4; }
.info:hover .tip-pop, .info:focus .tip-pop { display: block; }
.ghost { height: 44px; padding: 0 16px; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font-size: var(--fs-body); }
.primary { height: 44px; padding: 0 20px; border-radius: 10px; background: var(--accent); border: 0; color: var(--on-accent); font-weight: 700; font-size: var(--fs-body); }
@media (max-width: 640px) {
  .media-row { flex-wrap: wrap; }
  .media-row .grow { flex-basis: 100%; order: 3; }
}

.yt-meta { display: flex; gap: 12px; align-items: center; padding: 10px; border-radius: 12px; background: var(--surface-1); font-size: var(--fs-small, .85rem); }
.yt-meta.muted { color: var(--text-soft); }
.yt-meta img { width: 96px; aspect-ratio: 16/9; object-fit: cover; border-radius: 8px; flex: none; }
.yt-meta div { display: grid; gap: 2px; min-width: 0; }
.yt-meta strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.yt-meta small { color: var(--text-soft); }
.yt-meta .warn { color: #f87171; }
</style>
