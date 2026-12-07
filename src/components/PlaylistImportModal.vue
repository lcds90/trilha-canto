<script setup lang="ts">
import FullPage from '@/components/FullPage.vue'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import { useAIUsageStore } from '@/stores/aiUsage'
import { classifyPlaylist } from '@/lib/ai'
import { useTrailsStore } from '@/stores/trails'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'
import { fetchPlaylist, hasYouTubeKey } from '@/lib/youtube'
import {
  MAX_VIDEOS,
  buildExercises,
  existingVideoIds,
  fallbackGroups,
  normalizeGroups,
  parsePlaylistId,
  loadPlaylistHistory,
  rememberPlaylist,
  savePlaylistHistory,
  type ImportGroup,
  type PlaylistVideo,
} from '@/lib/playlistImport'
import { formatTime } from '@/lib/media'

/**
 * Importar playlist do YouTube: lê a playlist (Data API v3), classifica os vídeos
 * nas etapas com Gemini e deixa o usuário revisar antes de adicionar à rotina.
 */
const emit = defineEmits<{ close: []; done: [count: number] }>()

const routineStore = useRoutineStore()
const aiUsageStore = useAIUsageStore()

const url = ref('')
const optGroup = ref(true)
const optRename = ref(true)
const status = ref<'idle' | 'loading' | 'review'>('idle')
const loadingMsg = ref('')
const error = ref('')
const notice = ref('')
const videos = ref<PlaylistVideo[]>([])
const groups = ref<ImportGroup[]>([])

// Destino: a trilha ativa do instrumento escolhido (Canto, Violão ou Teoria)
const trailsStore = useTrailsStore()
const hasTrail = (i: Instrument) => trailsStore.visibleByInstrument(i).length > 0
function chooseTarget(i: Instrument) {
  if (status.value !== 'idle' || !hasTrail(i)) return
  trailsStore.setInstrument(i)
}
const stages = computed(() => routineStore.nodes.map(n => ({ id: n.id, title: n.title })))
const byId = computed(() => new Map(videos.value.map(v => [v.videoId, v])))
// ============ STATUS INICIAL (verificado ao abrir, sem gastar cota) ============
const online = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
const now = ref(Date.now())
const onOnline = () => { online.value = true }
const onOffline = () => { online.value = false }
let clock: ReturnType<typeof setInterval> | null = null

type Level = 'ok' | 'warn' | 'off'
/** Segundos até liberar o limite de 10 chamadas por minuto (0 = livre). */
const minuteWait = computed(() => {
  const recent = aiUsageStore.minuteTimestamps.filter(t => now.value - t < 60000)
  if (recent.length < aiUsageStore.PER_MINUTE_LIMIT) return 0
  return Math.max(1, Math.ceil((Math.min(...recent) + 60000 - now.value) / 1000))
})
const aiStatus = computed<{ level: Level; text: string }>(() => {
  if (!online.value) return { level: 'off', text: 'Indisponível sem internet' }
  if (aiUsageStore.isBlocked) return { level: 'off', text: `Cota diária esgotada (${aiUsageStore.DAILY_LIMIT}/dia). Volta amanhã` }
  if (minuteWait.value) return { level: 'warn', text: `Limite por minuto atingido. Libera em ${minuteWait.value}s` }
  return { level: 'ok', text: `Disponível · ${aiUsageStore.remainingToday} consultas restantes hoje` }
})
const ytStatus = computed<{ level: Level; text: string }>(() => {
  if (!hasYouTubeKey) return { level: 'off', text: 'Não configurado (falta YOUTUBE_API_KEY)' }
  if (!online.value) return { level: 'off', text: 'Indisponível sem internet' }
  return { level: 'ok', text: 'Pronto para ler playlists públicas e não listadas' }
})
const aiReady = computed(() => aiStatus.value.level === 'ok')
const canRead = computed(() => ytStatus.value.level === 'ok')

const selectedCount = computed(() => buildExercises(groups.value, videos.value).length)

// Playlists já importadas: "Atualizar" traz só os vídeos que ainda não estão na rotina
const history = ref(loadPlaylistHistory())
const onlyNew = ref(false)
function refresh(id: string) {
  url.value = `https://www.youtube.com/playlist?list=${id}`
  onlyNew.value = true
  read()
}

async function read() {
  error.value = ''
  notice.value = ''
  const playlistId = parsePlaylistId(url.value)
  if (!playlistId) {
    error.value = 'Cole o link de uma playlist do YouTube (com "list=" no endereço).'
    return
  }
  status.value = 'loading'
  loadingMsg.value = 'Lendo a playlist…'
  try {
    const res = await fetchPlaylist(playlistId)
    if (!res.videos.length) throw new Error('Essa playlist não tem vídeos disponíveis.')
    history.value = rememberPlaylist(history.value, {
      id: playlistId,
      title: history.value.find(p => p.id === playlistId)?.title || res.videos[0]?.channel || playlistId,
      importedAt: Date.now(),
    })
    savePlaylistHistory(history.value)
    if (onlyNew.value) {
      const have = existingVideoIds(routineStore.nodes)
      res.videos = res.videos.filter(v => !have.has(v.videoId))
      onlyNew.value = false
      if (!res.videos.length) throw new Error('Nenhum vídeo novo nesta playlist: a rotina já tem todos.')
    }
    videos.value = res.videos
    const notes: string[] = []
    if (res.total > MAX_VIDEOS) notes.push(`Mostrando ${MAX_VIDEOS} de ${res.total} vídeos.`)

    const existing = existingVideoIds(routineStore.nodes)
    if (!aiReady.value || !aiUsageStore.canCall) {
      groups.value = fallbackGroups(res.videos, existing)
      notes.push('IA indisponível: todos os vídeos foram para "Aplicação na Música". Distribua à mão.')
    } else {
      loadingMsg.value = `Classificando ${res.videos.length} vídeos com IA…`
      aiUsageStore.recordCall()
      try {
        const raw = await classifyPlaylist(
          res.videos,
          routineStore.nodes.map(n => ({ id: n.id, title: n.title, examples: n.exercises.slice(0, 4).map(e => e.name) })),
          { group: optGroup.value, rename: optRename.value },
        )
        groups.value = normalizeGroups(raw, res.videos, existing, { rename: optRename.value })
      } catch (err) {
        console.error('Falha ao classificar playlist', err)
        groups.value = fallbackGroups(res.videos, existing)
        notes.push('A IA não respondeu: todos os vídeos foram para "Aplicação na Música". Distribua à mão.')
      }
    }
    notice.value = notes.join(' ')
    status.value = 'review'
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Não foi possível ler a playlist.'
    status.value = 'idle'
  }
}

function add() {
  const exercises = buildExercises(groups.value, videos.value)
  for (const ex of exercises) routineStore.addExercise(ex.stageId, ex.name, ex.media, '')
  emit('done', exercises.length)
}

function stageTitle(id: string) {
  return stages.value.find(s => s.id === id)?.title ?? id
}

// Teclado (Esc, atalhos globais bloqueados) e trava de scroll ficam com a casca FullPage
const inputEl = ref<HTMLInputElement | null>(null)
onMounted(async () => {
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  aiUsageStore.checkDayReset()
  clock = setInterval(() => { now.value = Date.now() }, 1000)
  await nextTick()
  inputEl.value?.focus()
})
onUnmounted(() => {
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  if (clock) clearInterval(clock)
})
</script>

<template>
  <FullPage
    title="Importar playlist"
    title-id="import-title"
    back-label="Voltar sem importar"
    subtitle="Do YouTube para a sua rotina, com ajuda da IA."
    @close="emit('close')"
  >
    <div class="layout">
      <!-- Coluna fixa: link, opções e status sempre à mão -->
      <aside class="side">
        <form id="import-form" class="import-form" @submit.prevent="read">
          <div v-if="history.length && status === 'idle'" class="history">
            <span class="field-label">Atualizar playlist importada (só vídeos novos)</span>
            <div class="history-list">
              <button v-for="p in history" :key="p.id" type="button" class="btn-ghost" :disabled="!canRead" @click="refresh(p.id)">↻ {{ p.title }}</button>
            </div>
          </div>
          <label class="field-label" for="playlist-url">Link da playlist</label>
          <div class="url-row">
            <input
              id="playlist-url"
              ref="inputEl"
              v-model="url"
              type="url"
              inputmode="url"
              placeholder="https://www.youtube.com/playlist?list=…"
              :disabled="status === 'loading'"
            />
          </div>
          <div class="target" role="radiogroup" aria-label="Importar para">
            <span class="field-label">Importar para</span>
            <div class="target-row">
              <button
                v-for="i in INSTRUMENTS" :key="i.id" type="button" role="radio" class="target-opt"
                :aria-checked="trailsStore.activeInstrument === i.id"
                :disabled="status !== 'idle' || !hasTrail(i.id)"
                :title="hasTrail(i.id) ? (trailsStore.activeInstrument === i.id ? trailsStore.activeTrail?.name : '') : 'Sem trilha visível deste tipo'"
                @click="chooseTarget(i.id)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[i.id]" /></svg>
                {{ i.label }}
              </button>
            </div>
            <small v-if="trailsStore.activeTrail" class="target-trail">Trilha: {{ trailsStore.activeTrail.name }}</small>
          </div>
          <div class="opts">
            <label><input v-model="optGroup" type="checkbox" /> Agrupar karaokê + original</label>
            <label><input v-model="optRename" type="checkbox" /> Renomear com IA</label>
          </div>
        </form>
        <!-- Status verificado ao abrir: o usuário sabe antes de importar se a IA vai ajudar -->
        <section class="status" aria-label="Status da importação" aria-live="polite">
          <div class="status-row" :class="ytStatus.level">
            <span class="dot" aria-hidden="true" />
            <strong>YouTube</strong>
            <span>{{ ytStatus.text }}</span>
          </div>
          <div class="status-row" :class="aiStatus.level">
            <span class="dot" aria-hidden="true" />
            <strong>IA</strong>
            <span>{{ aiStatus.text }}</span>
          </div>
          <p v-if="canRead && !aiReady" class="status-note">
            Sem IA agora, a importação ainda funciona: todos os vídeos irão para <b>Aplicação na Música</b> e você
            distribui nas etapas durante a revisão.<template v-if="aiStatus.level === 'warn'"> Ou aguarde alguns segundos para usar a IA.</template>
          </p>
        </section>
      </aside>

      <section class="main" aria-label="Revisão da importação">
        <p v-if="error" class="msg error" role="alert">{{ error }}</p>
        <p v-if="status === 'loading'" class="msg ai" aria-live="polite"><span class="spinner" aria-hidden="true" />{{ loadingMsg }}</p>
        <template v-if="status === 'review'">
          <p class="summary">{{ videos.length }} vídeos · {{ groups.length }} exercícios sugeridos</p>
          <p v-if="notice" class="msg warn">{{ notice }}</p>
  
          <ul class="groups">
            <li v-for="(g, gi) in groups" :key="gi" class="group">
              <div class="group-head">
                <input v-model="g.name" class="name-input" type="text" :aria-label="`Nome do exercício ${gi + 1}`" />
                <select v-model="g.stageId" :aria-label="`Etapa de ${g.name}`">
                  <option v-for="s in stages" :key="s.id" :value="s.id">{{ s.title }}</option>
                </select>
              </div>
              <ul class="items">
                <li v-for="it in g.items" :key="it.videoId" :class="{ off: !it.selected }">
                  <label>
                    <input v-model="it.selected" type="checkbox" />
                    <span class="vtitle">{{ byId.get(it.videoId)?.title }}</span>
                  </label>
                  <span class="meta">
                    <span v-if="it.existing" class="badge">já na rotina</span>
                    <span v-if="g.items.length > 1" class="badge role">{{ it.role === 'video' ? 'vídeo' : 'referência' }}</span>
                    <span v-if="byId.get(it.videoId)?.duration">{{ formatTime(byId.get(it.videoId)!.duration) }}</span>
                  </span>
                </li>
              </ul>
            </li>
          </ul>
        </template>
        <!-- Como funciona: o que acontece em cada etapa e os limites -->
        <details class="guide" :open="status !== 'review'">
          <summary>Como funciona</summary>
          <ol class="steps">
            <li :class="{ on: status === 'idle' || status === 'loading' }">
              <strong>1. Cole o link da playlist</strong>
              <p>
                Abra a playlist no YouTube, copie o endereço e cole abaixo. Também vale o link de um vídeo
                aberto dentro da playlist (o que tem <code>list=</code>). A playlist precisa ser
                <b>pública</b> ou <b>não listada</b>; playlists privadas não podem ser lidas.
              </p>
            </li>
            <li :class="{ on: status === 'loading' }">
              <strong>2. Leitura e classificação com IA</strong>
              <p>
                O app busca título, canal e duração de cada vídeo e pede à IA que coloque cada um na etapa
                mais adequada da sua rotina (Respiração, Aquecimento Corporal, Aquecimento Vocal, Vocalizes
                ou Aplicação na Música).
              </p>
              <ul>
                <li><b>Agrupar karaokê + original:</b> versões da mesma música viram um único exercício — o karaokê como vídeo principal e as demais como referência.</li>
                <li><b>Renomear com IA:</b> a IA sugere um nome curto para cada exercício. Desmarcado, o nome é o título do vídeo.</li>
              </ul>
            </li>
            <li :class="{ on: status === 'review' }">
              <strong>3. Revise antes de adicionar</strong>
              <p>
                Nada é salvo até você tocar em <b>Adicionar</b>. Desmarque o que não quiser, troque a etapa e
                edite os nomes. Vídeos que já estão na sua rotina vêm desmarcados para não duplicar. Os
                exercícios novos entram no fim de cada etapa; os atuais não são alterados.
              </p>
            </li>
          </ol>
          <div class="limits">
            <strong>Limites</strong>
            <ul>
              <li>Até <b>{{ MAX_VIDEOS }} vídeos</b> por importação (os primeiros da playlist).</li>
              <li>Cada importação usa <b>1 consulta de IA</b> da sua cota ({{ aiUsageStore.remainingToday }} restantes hoje, máx. 10 por minuto).</li>
              <li>Sem IA disponível (sem internet ou cota esgotada), os vídeos vão todos para "Aplicação na Música" e você distribui à mão. O status acima mostra isso antes de importar.</li>
              <li>Vídeos privados ou removidos da playlist são ignorados.</li>
            </ul>
          </div>
        </details>
      </section>
    </div>

    <template #footer>
        <div class="actions">
        <button type="button" class="btn-ghost" @click="emit('close')">Cancelar</button>
        <button
          v-if="hasYouTubeKey"
          type="submit"
          form="import-form"
          :class="status === 'review' ? 'btn-ghost' : 'btn-primary'"
          :disabled="status === 'loading' || !url.trim() || !canRead"
        >
          {{ status === 'review' ? 'Ler de novo' : 'Ler' }}
        </button>
        <button
          v-if="status === 'review'"
          type="button"
          class="btn-primary"
          :disabled="!selectedCount"
          v-tooltip="`Adicionar em ${[...new Set(buildExercises(groups, videos).map(e => stageTitle(e.stageId)))].join(', ')}`"
          @click="add"
        >
          Adicionar {{ selectedCount }}
        </button>
      </div>
    </template>
  </FullPage>
</template>

<style scoped>
/* Desktop: formulário numa coluna fixa à esquerda; guia ou revisão ocupam o resto */
.layout { display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: 20px 48px; align-items: start; }
.side { position: sticky; top: 92px; display: flex; flex-direction: column; gap: 16px; }
.main { min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.import-form { padding: 16px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); }
.main > .msg, .summary { margin: 0; }
.guide { border: 1px solid var(--line-2); border-radius: 12px; background: var(--surface-1); padding: 14px 18px; }
.guide summary { cursor: pointer; font-weight: 700; color: var(--text-strong); min-height: 28px; display: flex; align-items: center; }
.steps { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.steps > li { padding: 10px 12px; border: 1px solid transparent; border-radius: 10px; }
.steps > li.on { border-color: var(--line-2); background: var(--surface-2); }
.steps > li.on > strong { color: var(--accent-ink); }
.steps strong { color: var(--text-strong); font-size: var(--fs-body); }
.steps p, .steps ul, .limits ul { margin: 6px 0 0; font-size: var(--fs-label); color: var(--text-soft); line-height: 1.5; }
.steps ul, .limits ul { padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.limits { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--surface-2); }
.limits strong { color: #8b5cf6; font-size: var(--fs-label); }
code { font-size: .92em; padding: 1px 5px; border-radius: 5px; background: var(--surface-2); }

.status { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); }
.status-row { display: grid; grid-template-columns: 10px 64px 1fr; align-items: center; gap: 10px; font-size: var(--fs-label); color: var(--text-soft); min-height: 24px; }
.status-row strong { color: var(--text-strong); }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--text-muted); }
.status-row.ok .dot { background: #22c55e; }
.status-row.warn .dot { background: #ffe500; }
.status-row.off .dot { background: var(--danger); }
.status-note { margin: 4px 0 0; font-size: var(--fs-label); color: var(--text-soft); line-height: 1.5; }
.import-form { display: flex; flex-direction: column; gap: 10px; }
.history { display: flex; flex-direction: column; gap: 6px; }
.history-list { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
.history-list button { flex: none; max-width: 240px; min-height: 36px; padding: 0 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.actions { display: flex; justify-content: flex-end; gap: 10px; }
.btn-ghost:disabled { opacity: .5; cursor: not-allowed; }
.field-label { font-size: var(--fs-label); color: var(--text-muted); }
.url-row input, .name-input, select {
  min-width: 0; height: 44px; padding: 0 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-2);
  color: var(--text); font-size: var(--fs-body);
}
.url-row input { width: 100%; }
.target { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
.target-row { display: flex; flex-wrap: wrap; gap: 8px; }
.target-opt { min-height: 40px; padding: 0 16px 0 12px; border-radius: 999px; border: 1px solid var(--line-2); background: transparent; color: var(--text-soft); font-weight: 600; display: inline-flex; align-items: center; gap: 8px; transition: background-color .15s, border-color .15s, color .15s; }
.target-opt:not(:disabled):hover { border-color: var(--line-strong); color: var(--text-strong); }
.target-opt[aria-checked="true"] { background: var(--accent-tint); border-color: var(--accent-line); color: var(--accent-ink); }
.target-opt:disabled { opacity: .45; cursor: not-allowed; }
.target-trail { color: var(--text-muted); font-size: var(--fs-caption); }
.opts { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: var(--fs-label); color: var(--text-soft); }
.opts label, .items label { display: flex; align-items: center; gap: 8px; cursor: pointer; min-height: 32px; }
input[type='checkbox'] { width: 18px; height: 18px; accent-color: var(--accent); flex-shrink: 0; }
.msg { font-size: var(--fs-label); padding: 10px 12px; border-radius: 10px; background: var(--surface-2); }
.msg.error { color: var(--danger); }
.msg.warn { color: var(--text-soft); }
.msg.ai { color: #8b5cf6; display: flex; align-items: center; gap: 10px; }
.spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.summary { font-size: var(--fs-label); color: var(--text-muted); }
.groups { list-style: none; display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; }
.group { padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface-1); display: flex; flex-direction: column; gap: 8px; }
.group-head { display: grid; grid-template-columns: 1fr minmax(160px, 240px); gap: 8px; }
.group-head .name-input, .group-head select { height: 40px; }
.items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.items li { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: var(--fs-label); color: var(--text); }
.items li.off { opacity: .55; }
.vtitle { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.meta { display: flex; align-items: center; gap: 6px; color: var(--text-muted); flex-shrink: 0; font-variant-numeric: tabular-nums; }
.badge { padding: 2px 8px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line-2); font-size: var(--fs-caption); }
.badge.role { color: var(--text-soft); }
.btn-primary { height: 44px; padding: 0 20px; border-radius: 10px; background: var(--accent); border: 0; color: var(--on-accent); font-weight: 700; font-size: var(--fs-body); white-space: nowrap; }
.btn-primary:disabled { opacity: .5; cursor: not-allowed; }
.btn-ghost { height: 44px; padding: 0 16px; border-radius: 10px; background: transparent; border: 1px solid var(--line-strong); color: var(--text-soft); font-size: var(--fs-body); }
.btn-ghost:hover { color: var(--text); border-color: var(--text-muted); }

@media (max-width: 900px) {
  .layout { grid-template-columns: 1fr; }
  .side { position: static; }
}
@media (max-width: 640px) {
  .actions button { flex: 1; }
  .group-head { grid-template-columns: 1fr; }
  .items li { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
</style>
