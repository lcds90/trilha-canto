<script setup lang="ts">
import FullPage from '@/components/FullPage.vue'
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoutineStore } from '@/stores/routine'
import {
  deleteChannel, isAdmin, saveChannel, saveSettings, watchSettings, setSuggestionStatus, submitSuggestion, watchChannels, watchPendingSuggestions,
  type Channel, type ChannelSuggestion,
} from '@/lib/ytCuration'
import { hasYouTubeKey, resolveChannel } from '@/lib/youtube'
import { quotaUsed } from '@/lib/ytQuota'
import { MAX_PER_STAGE, MIN_PER_STAGE, QUOTA_CAP, clampPerStage } from '@/lib/ytPure'
import { ensureDaily } from '@/lib/ytDaily'
import { useVideoLibrary } from '@/composables/useVideoLibrary'
import { backfillFromDaily, moderateVideo } from '@/lib/ytLibrary'
import { existingVideoIds } from '@/lib/playlistImport'
import { formatTime } from '@/lib/media'
import { useTrailsStore } from '@/stores/trails'
import { pickActiveTrail } from '@/lib/trails'
import { INSTRUMENTS } from '@/types'
import type { Instrument } from '@/types'
import { INSTRUMENT_ICONS } from '@/lib/instrumentIcons'

/**
 * Curadoria de canais do YouTube que alimentam as sugestões diárias.
 * Admin: CRUD dos canais, moderação das sugestões, cota do dia e regerar sugestões.
 * Demais usuários: leitura dos canais por etapa + sugerir canal novo.
 */

const emit = defineEmits<{ (e: 'close'): void }>()
const routineStore = useRoutineStore()
const admin = isAdmin()

const trailsStore = useTrailsStore()
// Tipo (instrumento) em classificação: as etapas vêm da trilha ativa daquele instrumento
const kind = ref<Instrument>(trailsStore.activeInstrument)
const stages = computed(() => {
  const t = pickActiveTrail(trailsStore.trails, kind.value, trailsStore.lastTrailByInstrument)
  return (t?.nodes ?? []).map(n => ({ id: n.id, title: n.title }))
})
// Canais do tipo escolhido (para pôr um canal existente em outro tipo, use "Adicionar canal")
const kindIds = computed(() => new Set(stages.value.map(s => s.id)))
const kindChannels = computed(() => channels.value.filter(c => c.sections.some(s => kindIds.value.has(s))))
const kindLabel = computed(() => INSTRUMENTS.find(i => i.id === kind.value)?.label ?? '')
/** Quantas etapas do instrumento o canal alimenta (badge nas abas). */
const kindCount = (i: Instrument) => {
  const t = pickActiveTrail(trailsStore.trails, i, trailsStore.lastTrailByInstrument)
  const ids = new Set((t?.nodes ?? []).map(n => n.id))
  return channels.value.filter(c => c.sections.some(s => ids.has(s))).length
}

const channels = ref<Channel[]>([])
const suggestions = ref<ChannelSuggestion[]>([])
const tab = ref<'channels' | 'suggestions' | 'videos'>('channels')
const library = useVideoLibrary()
const pendingVideos = computed(() => Object.values(library.lib.value).filter(v => v.status === 'pending').sort((a, b) => a.createdAt - b.createdAt))
function moderate(id: string, status: 'approved' | 'rejected', stages?: string[]) {
  return run(async () => { await moderateVideo(id, status, stages); await library.sync() }, status === 'approved' ? 'Vídeo aprovado na biblioteca.' : 'Vídeo rejeitado.')
}
function toggleVideoStage(id: string, current: string[], stage: string) {
  const next = current.includes(stage) ? current.filter(x => x !== stage) : [...current, stage]
  if (!next.length) return
  return run(async () => { await moderateVideo(id, 'pending', next); await library.sync() }, 'Etapas atualizadas.')
}
function importHistory() {
  return run(async () => {
    const n = await backfillFromDaily(library.lib.value)
    await library.sync()
    info.value = `${n} vídeos do histórico importados para a biblioteca.`
  }, '')
}
const error = ref('')
const info = ref('')
const busy = ref(false)
const quota = ref<number | null>(null)

const unsubs: (() => void)[] = []
// Esc, foco inicial e trava de scroll ficam com a casca FullPage
onMounted(async () => {
  unsubs.push(watchChannels(l => (channels.value = l)))
  if (admin) {
    unsubs.push(watchSettings(st => { perStage.value = st.perStage; savedPerStage.value = st.perStage }))
    unsubs.push(watchPendingSuggestions(l => (suggestions.value = l)))
    quota.value = await quotaUsed().catch(() => null)
  }
})
onUnmounted(() => {
  unsubs.forEach(u => u())
})

const byStage = computed(() =>
  stages.value.map(s => ({ ...s, channels: channels.value.filter(c => c.active && c.sections.includes(s.id)) })))

// ============ ADMIN: CANAIS ============
const form = reactive({ input: '', sections: [] as string[] })

async function run(fn: () => Promise<void>, ok?: string) {
  error.value = ''
  info.value = ''
  busy.value = true
  try {
    await fn()
    if (ok) info.value = ok
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.'
  } finally {
    busy.value = false
  }
}

// ===== Combobox: sugere canais já cadastrados enquanto digita (↓/↑ navega, → ou Enter escolhe) =====
const comboOpen = ref(false)
const comboIndex = ref(-1)
const picked = ref<Channel | null>(null)
const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const comboMatches = computed(() => {
  const q = fold(form.input.trim().replace(/^@/, ''))
  if (picked.value) return []
  return channels.value.filter(c => !c.sections.some(id => kindIds.value.has(id))).filter(c => !q || fold(c.title).includes(q) || c.channelId.toLowerCase().includes(q)).slice(0, 8)
})
function pickExisting(c: Channel | null) {
  picked.value = c
  comboOpen.value = false
  comboIndex.value = -1
  if (!c) return
  form.input = c.title
  form.sections = []
}
function onComboInput() {
  if (picked.value) { picked.value = null; form.sections = [] }
  comboOpen.value = true
  comboIndex.value = -1
}
function onComboKey(e: KeyboardEvent) {
  const list = comboMatches.value
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!list.length) return
    e.preventDefault()
    comboOpen.value = true
    const d = e.key === 'ArrowDown' ? 1 : -1
    comboIndex.value = (comboIndex.value + d + list.length) % list.length
  } else if ((e.key === 'ArrowRight' || e.key === 'Enter') && comboOpen.value && comboIndex.value >= 0 && list[comboIndex.value]) {
    e.preventDefault()
    pickExisting(list[comboIndex.value]!)
  } else if (e.key === 'Escape' && comboOpen.value) {
    e.preventDefault()
    e.stopPropagation()
    comboOpen.value = false
  }
}
function addChannel(input = form.input, sections = form.sections) {
  return run(async () => {
    if (!sections.length) throw new Error('Escolha pelo menos uma etapa para o canal.')
    const c = picked.value && input === form.input ? picked.value : await resolveChannel(input)
    const prev = channels.value.find(x => x.channelId === c.channelId)
    // Canal escolhido na lista: as etapas deste tipo são substituídas; as de outros tipos ficam
    const keep = picked.value && prev ? prev.sections.filter(id => !kindIds.value.has(id)) : (prev?.sections ?? [])
    await saveChannel({ ...c, sections: [...new Set([...keep, ...sections])], active: true, addedAt: prev?.addedAt ?? Date.now() })
    const updated = !!prev
    form.input = ''
    form.sections = []
    picked.value = null
    if (updated) info.value = 'Etapas do canal atualizadas.'
  }, 'Canal adicionado.')
}

function toggleSection(c: Channel, id: string) {
  const sections = c.sections.includes(id) ? c.sections.filter(s => s !== id) : [...c.sections, id]
  return run(() => saveChannel({ ...c, sections }))
}
function toggleActive(c: Channel) {
  return run(() => saveChannel({ ...c, active: !c.active }))
}
function removeChannel(c: Channel) {
  if (!confirm(`Remover o canal "${c.title}" da curadoria?`)) return
  return run(() => deleteChannel(c.channelId), 'Canal removido.')
}

// ============ ADMIN: SUGESTÕES ============
const approveSections = reactive<Record<string, string[]>>({})
function toggleApprove(s: ChannelSuggestion, id: string) {
  const cur = approveSections[s.id] ?? s.sections
  approveSections[s.id] = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]
}
async function approve(s: ChannelSuggestion) {
  const sections = approveSections[s.id]?.length ? approveSections[s.id]! : s.sections
  await addChannel(s.input, sections)
  if (!error.value) await run(() => setSuggestionStatus(s.id, 'approved'), 'Sugestão aprovada e canal adicionado.')
}
function reject(s: ChannelSuggestion) {
  return run(() => setSuggestionStatus(s.id, 'rejected'), 'Sugestão rejeitada.')
}

function regenerate() {
  return run(async () => {
    const r = await ensureDaily(routineStore.nodes.map(n => ({ id: n.id, title: n.title })), channels.value, true, { lib: library.lib.value, inRoutine: existingVideoIds(routineStore.nodes) })
    quota.value = await quotaUsed().catch(() => quota.value)
    if (r !== 'built') throw new Error('Não foi possível gerar agora (sem cota, sem IA ou sem vídeos novos). As sugestões anteriores continuam.')
  }, 'Sugestões de hoje regeradas.')
}

// ============ ADMIN: QUANTIDADE POR ETAPA ============
const perStage = ref(3)
const savedPerStage = ref(3)
function savePerStage() {
  const n = clampPerStage(perStage.value)
  perStage.value = n
  if (n === savedPerStage.value) return
  // Salvar muda a assinatura da geração: as sugestões de hoje são refeitas com o novo número
  return run(() => saveSettings({ perStage: n }), `Agora são até ${n} sugestõ${n === 1 ? 'ão' : 'es'} por etapa. As de hoje serão refeitas.`)
}

// ============ USUÁRIO: SUGERIR ============
const sug = reactive({ input: '', note: '', sections: [] as string[] })
function sendSuggestion() {
  return run(async () => {
    if (!sug.input.trim()) throw new Error('Cole o link ou o @handle do canal.')
    await submitSuggestion(sug.input, sug.note, sug.sections)
    sug.input = ''
    sug.note = ''
    sug.sections = []
  }, 'Obrigado! Sua sugestão foi enviada para a curadoria.')
}
</script>

<template>
  <FullPage
    title="Curadoria de canais"
    bar-title="Curadoria"
    title-id="curator-title"
    subtitle="Canais do YouTube que alimentam as sugestões diárias de cada etapa."
    @close="emit('close')"
  >
    <template #aside>
      <dl class="totals">
        <div><dt>Canais</dt><dd><span class="num">{{ channels.length }}</span></dd></div>
        <div v-if="admin && hasYouTubeKey" :aria-busy="quota === null"><dt>Cota do YouTube hoje</dt><dd><span class="num" :class="{ pending: quota === null }">{{ quota ?? '—' }}</span> / {{ QUOTA_CAP }}</dd></div>
      </dl>
    </template>

    <div class="body" :class="admin ? 'admin' : 'reader'">
      <div class="kinds full" role="radiogroup" aria-label="Classificar por tipo">
        <button
          v-for="i in INSTRUMENTS" :key="i.id" type="button" role="radio" class="kind"
          :aria-checked="kind === i.id" @click="kind = i.id; pickExisting(null)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="INSTRUMENT_ICONS[i.id]" /></svg>
          {{ i.label }} <small>{{ kindCount(i.id) }}</small>
        </button>
        <span v-if="!stages.length" class="empty-inline">Nenhuma trilha visível deste tipo.</span>
      </div>
      <p v-if="error" class="msg err full" role="alert">{{ error }}</p>
      <p v-else-if="info" class="msg ok full" role="status">{{ info }}</p>

      <template v-if="admin">
        <aside class="side">
        <section class="box quota" aria-label="Cota do YouTube hoje">
          <div>
            <strong>Cota do YouTube hoje</strong>
            <span v-if="!hasYouTubeKey">Sem YOUTUBE_API_KEY: só o modo sem cota (oEmbed/player).</span>
            <span v-else>{{ quota ?? '…' }} / {{ QUOTA_CAP }} unidades</span>
          </div>
          <div v-if="hasYouTubeKey" class="bar" role="meter" aria-label="Uso da cota" :aria-valuenow="quota ?? 0" aria-valuemin="0" :aria-valuemax="QUOTA_CAP" :class="{ high: (quota ?? 0) >= QUOTA_CAP * 0.8 }"><i :style="{ width: `${Math.min(100, ((quota ?? 0) / QUOTA_CAP) * 100)}%` }" /></div>
          <button type="button" class="btn-ghost" :disabled="busy || !channels.length" @click="regenerate">Regerar sugestões de hoje</button>
        </section>

        <form class="box per-stage" @submit.prevent="savePerStage">
          <label for="per-stage"><strong>Sugestões por etapa</strong><span>Quantos vídeos cada etapa recebe por dia ({{ MIN_PER_STAGE }}–{{ MAX_PER_STAGE }})</span></label>
          <div class="stepper">
            <button type="button" aria-label="Menos uma" :disabled="busy || perStage <= MIN_PER_STAGE" @click="perStage--">−</button>
            <input id="per-stage" v-model.number="perStage" type="number" inputmode="numeric" :min="MIN_PER_STAGE" :max="MAX_PER_STAGE" :disabled="busy" />
            <button type="button" aria-label="Mais uma" :disabled="busy || perStage >= MAX_PER_STAGE" @click="perStage++">+</button>
          </div>
          <button type="submit" class="btn-primary" :disabled="busy || clampPerStage(perStage) === savedPerStage">Salvar</button>
        </form>

        <form class="box add" @submit.prevent="addChannel()">
          <h3>Adicionar canal</h3>
          <label class="field-label" for="ch-input">Link, @handle ou ID do canal</label>
          <div class="combo">
            <input
              id="ch-input" v-model="form.input" placeholder="https://youtube.com/@canal ou nome de um canal já adicionado" :disabled="busy"
              role="combobox" autocomplete="off" aria-autocomplete="list" aria-controls="ch-combo"
              :aria-expanded="comboOpen && comboMatches.length > 0"
              :aria-activedescendant="comboIndex >= 0 && comboOpen ? `ch-opt-${comboIndex}` : undefined"
              @input="onComboInput" @focus="comboOpen = true" @blur="comboOpen = false" @keydown="onComboKey"
            />
            <img v-if="picked?.thumb" class="combo-thumb" :src="picked.thumb" alt="" referrerpolicy="no-referrer" />
            <ul v-show="comboOpen && comboMatches.length" id="ch-combo" class="combo-list" role="listbox" aria-label="Canais já adicionados">
              <li
                v-for="(c, i) in comboMatches" :id="`ch-opt-${i}`" :key="c.channelId" role="option"
                :aria-selected="i === comboIndex" :class="{ focus: i === comboIndex }"
                @mousedown.prevent="pickExisting(c)" @mouseenter="comboIndex = i"
              >
                <img v-if="c.thumb" :src="c.thumb" alt="" referrerpolicy="no-referrer" />
                <span>{{ c.title }}</span>
              </li>
            </ul>
          </div>
          <small v-if="picked" class="combo-hint">Canal de outro tipo: será adicionado também às etapas marcadas abaixo.</small>
          <fieldset class="chips">
            <legend class="field-label">Etapas</legend>
            <label v-for="s in stages" :key="s.id" class="chip" :class="{ on: form.sections.includes(s.id) }">
              <input v-model="form.sections" type="checkbox" :value="s.id" />{{ s.title }}
            </label>
          </fieldset>
          <button type="submit" class="btn-primary" :disabled="busy || !form.input.trim() || !hasYouTubeKey">Adicionar</button>
        </form>
        </aside>

        <section class="main">

        <div class="tabs" role="tablist" aria-label="Seções da curadoria">
          <button type="button" role="tab" :aria-selected="tab === 'channels'" @click="tab = 'channels'">Canais · {{ kindChannels.length }}</button>
          <button type="button" role="tab" :aria-selected="tab === 'suggestions'" @click="tab = 'suggestions'">
            Sugestões<span v-if="suggestions.length" class="badge">{{ suggestions.length }}</span>
          </button>
          <button type="button" role="tab" :aria-selected="tab === 'videos'" @click="tab = 'videos'">
            Vídeos<span v-if="pendingVideos.length" class="badge">{{ pendingVideos.length }}</span>
          </button>
        </div>

        <template v-if="tab === 'channels'">
          <ul class="list">
            <li v-for="c in kindChannels" :key="c.channelId" class="item" :class="{ off: !c.active }">
              <img v-if="c.thumb" :src="c.thumb" alt="" referrerpolicy="no-referrer" />
              <div class="grow">
                <a :href="`https://www.youtube.com/channel/${c.channelId}`" target="_blank" rel="noopener">{{ c.title }}</a>
                <div class="chips">
                  <button
                    v-for="s in stages" :key="s.id" type="button" class="chip" :class="{ on: c.sections.includes(s.id) }"
                    :aria-pressed="c.sections.includes(s.id)" :disabled="busy" @click="toggleSection(c, s.id)"
                  >{{ s.title }}</button>
                </div>
              </div>
              <div class="row-actions">
                <button type="button" class="btn-ghost" :disabled="busy" @click="toggleActive(c)">{{ c.active ? 'Pausar' : 'Ativar' }}</button>
                <button type="button" class="btn-danger" :disabled="busy" @click="removeChannel(c)">Excluir</button>
              </div>
            </li>
            <li v-if="!channels.length" class="empty">Nenhum canal na curadoria ainda.</li>
            <li v-else-if="!kindChannels.length" class="empty">Nenhum canal de {{ kindLabel }} ainda.</li>
          </ul>
        </template>

        <ul v-else-if="tab === 'videos'" class="list">
          <li class="item">
            <div class="grow"><strong>Biblioteca</strong><small> · {{ Object.keys(library.lib.value).length }} vídeos</small></div>
            <button type="button" class="btn-ghost" :disabled="busy" @click="importHistory">Importar histórico</button>
          </li>
          <li v-for="v in pendingVideos" :key="v.videoId" class="item col">
            <div>
              <a :href="`https://www.youtube.com/watch?v=${v.videoId}`" target="_blank" rel="noopener">{{ v.title || v.videoId }}</a>
              <small> · {{ v.channel }}<template v-if="v.duration"> · {{ formatTime(v.duration) }}</template></small>
            </div>
            <div class="chips">
              <button
                v-for="st in stages" :key="st.id" type="button" class="chip" :class="{ on: v.stages.includes(st.id) }"
                :aria-pressed="v.stages.includes(st.id)" :disabled="busy" @click="toggleVideoStage(v.videoId, v.stages, st.id)"
              >{{ st.title }}</button>
            </div>
            <div class="row-actions">
              <button type="button" class="btn-primary" :disabled="busy" @click="moderate(v.videoId, 'approved')">Aprovar</button>
              <button type="button" class="btn-ghost" :disabled="busy" @click="moderate(v.videoId, 'rejected')">Rejeitar</button>
            </div>
          </li>
          <li v-if="!pendingVideos.length" class="empty">Nenhum vídeo da comunidade aguardando.</li>
        </ul>

        <ul v-else class="list">
          <li v-for="s in suggestions" :key="s.id" class="item col">
            <div>
              <strong>{{ s.input }}</strong>
              <small> · por {{ s.displayName || 'usuário' }} em {{ new Date(s.createdAt).toLocaleDateString('pt-BR') }}</small>
            </div>
            <p v-if="s.note" class="note">{{ s.note }}</p>
            <fieldset class="chips">
              <legend class="field-label">Etapas</legend>
              <label v-for="st in stages" :key="st.id" class="chip" :class="{ on: (approveSections[s.id] ?? s.sections).includes(st.id) }">
                <input type="checkbox" :checked="(approveSections[s.id] ?? s.sections).includes(st.id)" @change="toggleApprove(s, st.id)" />{{ st.title }}
              </label>
            </fieldset>
            <div class="row-actions">
              <button type="button" class="btn-primary" :disabled="busy" @click="approve(s)">Aprovar</button>
              <button type="button" class="btn-ghost" :disabled="busy" @click="reject(s)">Rejeitar</button>
            </div>
          </li>
          <li v-if="!suggestions.length" class="empty">Nenhuma sugestão pendente.</li>
        </ul>
        </section>
      </template>

      <template v-else>
        <div class="stage-grid">
        <section v-for="s in byStage" :key="s.id" class="box">
          <h3>{{ s.title }}</h3>
          <ul v-if="s.channels.length" class="mini">
            <li v-for="c in s.channels" :key="c.channelId">
              <img v-if="c.thumb" :src="c.thumb" alt="" referrerpolicy="no-referrer" />
              <a :href="`https://www.youtube.com/channel/${c.channelId}`" target="_blank" rel="noopener">{{ c.title }}</a>
            </li>
          </ul>
          <p v-else class="empty-inline">Nenhum canal nesta etapa ainda.</p>
        </section>
        </div>

        <form class="box add side" @submit.prevent="sendSuggestion">
          <h3>Sugerir um canal</h3>
          <label class="field-label" for="sug-input">Link ou @handle do canal</label>
          <input id="sug-input" v-model="sug.input" maxlength="300" placeholder="https://youtube.com/@canal" :disabled="busy" />
          <fieldset class="chips">
            <legend class="field-label">Para quais etapas? (opcional)</legend>
            <label v-for="s in stages" :key="s.id" class="chip" :class="{ on: sug.sections.includes(s.id) }">
              <input v-model="sug.sections" type="checkbox" :value="s.id" />{{ s.title }}
            </label>
          </fieldset>
          <label class="field-label" for="sug-note">Por que este canal? (opcional)</label>
          <textarea id="sug-note" v-model="sug.note" maxlength="500" rows="2" :disabled="busy" />
          <button type="submit" class="btn-primary" :disabled="busy || !sug.input.trim()">Enviar sugestão</button>
        </form>
      </template>
    </div>
  </FullPage>
</template>

<style scoped>
h3 { font-family: var(--font-display); font-size: 1.1rem; color: var(--text-strong); margin-bottom: 4px; }
.num { font-family: var(--font-display); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--text-strong); }
.totals { display: flex; gap: 40px; margin: 0; }
.totals div { display: flex; flex-direction: column; gap: 4px; }
.totals dt { font-size: var(--fs-caption); color: var(--text-muted); font-weight: 600; }
.totals div:last-child { min-width: 7.5em; }
.totals dd { margin: 0; color: var(--text-soft); font-size: var(--fs-body); }
.totals .num { font-size: 2rem; line-height: 1; }

/* Desktop: ajustes e formulário numa coluna fixa; listas ocupam o resto */
.body { display: grid; gap: 16px 40px; align-items: start; }
.body.admin { grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); }
.body.reader { grid-template-columns: minmax(0, 1fr) minmax(300px, 400px); }
.full { grid-column: 1 / -1; }
.side { position: sticky; top: 92px; display: flex; flex-direction: column; gap: 14px; }
.main { min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.stage-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.box { padding: 16px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); display: flex; flex-direction: column; gap: 8px; }
.quota { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px; }
.quota > div { display: flex; flex-direction: column; flex: 1; min-width: 180px; font-size: var(--fs-label); color: var(--text-soft); }
.quota strong { color: var(--text-strong); }
.bar { width: 100%; height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; order: 1; }
.bar i { display: block; height: 100%; min-width: 4px; border-radius: inherit; background: var(--ok); transition: width .4s ease; }
.bar.high i { background: var(--danger); }
.quota .btn-ghost { order: 2; }
.num.pending { color: var(--text-muted); }
.per-stage { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px; }
.per-stage label { flex: 1; min-width: 180px; display: flex; flex-direction: column; font-size: var(--fs-label); color: var(--text-soft); }
.per-stage label strong { color: var(--text-strong); }
.per-stage .btn-primary { align-self: center; }
.stepper { display: flex; align-items: center; gap: 4px; }
.stepper button { width: 40px; height: 40px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font-size: var(--fs-title); line-height: 1; }
.stepper input { width: 56px !important; min-height: 40px; text-align: center; padding: 0 4px; -moz-appearance: textfield; }
.stepper input::-webkit-inner-spin-button, .stepper input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.tabs { display: flex; gap: 6px; border-bottom: 1px solid var(--line-2); }
.tabs button { min-height: 44px; padding: 0 14px; background: transparent; border: 0; border-bottom: 2px solid transparent; color: var(--text-soft); font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
.tabs button[aria-selected="true"] { color: var(--accent-ink); border-bottom-color: var(--accent); }
.badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: #8b5cf6; color: #fff; font-size: var(--fs-caption); display: inline-grid; place-items: center; }
.field-label { font-size: var(--fs-label); color: var(--text-muted); }
input:not([type="checkbox"]), textarea { width: 100%; min-height: 44px; padding: 10px 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line-2); color: var(--text); font: inherit; }
fieldset { border: 0; padding: 0; margin: 0; }
.combo { position: relative; }
.combo input { width: 100%; }
.combo:has(.combo-thumb) input { padding-left: 40px; }
.combo-thumb { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border-radius: 50%; }
.combo-list { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 5; margin: 0; padding: 6px; list-style: none; background: var(--surface-2); border: 1px solid var(--line-2); border-radius: 12px; box-shadow: var(--shadow-pop); max-height: 280px; overflow-y: auto; }
.combo-list li { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 6px 12px; border-radius: 8px; cursor: pointer; color: var(--text-soft); }
.combo-list li img { width: 24px; height: 24px; border-radius: 50%; }
.combo-list li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.combo-list li small { color: var(--text-muted); font-size: var(--fs-caption); }
.combo-list li.focus { background: var(--line-2); color: var(--text-strong); }
.combo-hint { color: var(--text-muted); font-size: var(--fs-caption); }
.kinds { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-bottom: 4px; }
.kind { min-height: 40px; padding: 0 16px 0 12px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text-soft); font-weight: 600; display: inline-flex; align-items: center; gap: 8px; transition: background-color .15s, border-color .15s, color .15s; }
.kind:hover { border-color: var(--line-strong); color: var(--text-strong); }
.kind small { min-width: 20px; padding: 0 6px; border-radius: 999px; background: var(--surface-2); color: var(--text-muted); font-size: var(--fs-caption); line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
.kind[aria-checked="true"] { background: var(--accent-tint); border-color: var(--accent-line); color: var(--accent-ink); }
.kind[aria-checked="true"] small { background: var(--accent-line); color: var(--accent-ink); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips legend { margin-bottom: 6px; }
.chip { display: inline-flex; align-items: center; min-height: 32px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--line-2); background: transparent; color: var(--text-soft); font-size: var(--fs-label); cursor: pointer; }
.chip input { position: absolute; opacity: 0; pointer-events: none; }
.chip:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.chip.on { background: var(--accent-tint); border-color: color-mix(in oklab, var(--accent) 35%, transparent); color: var(--accent-ink); }
.btn-primary, .btn-ghost, .btn-danger { min-height: 40px; padding: 0 14px; border-radius: 10px; font-weight: 600; white-space: nowrap; }
.btn-primary { background: var(--accent); border: 1px solid var(--accent); color: var(--on-accent); align-self: flex-start; }
.btn-ghost { background: transparent; border: 1px solid var(--line-2); color: var(--text-soft); }
.btn-danger { background: var(--danger-tint); border: 1px solid var(--danger-line); color: var(--danger); }
button:disabled { opacity: .5; cursor: not-allowed; }
.btn-primary:disabled { opacity: 1; background: var(--surface-2); border-color: var(--line-2); color: var(--text-muted); }
.list { list-style: none; display: flex; flex-direction: column; gap: 8px; }
.item { display: flex; gap: 12px; align-items: center; padding: 12px; border-radius: 12px; border: 1px solid var(--line-3); background: var(--surface-1); }
.item.col { flex-direction: column; align-items: stretch; }
.item.off { opacity: .55; }
.item img, .mini img { width: 36px; height: 36px; border-radius: 50%; flex: none; }
.item a, .mini a { color: var(--text-strong); font-weight: 600; }
.item small { color: var(--text-muted); }
.grow { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.note { font-size: var(--fs-label); color: var(--text-soft); }
.mini { list-style: none; display: flex; flex-direction: column; gap: 6px; }
.mini li { display: flex; align-items: center; gap: 10px; }
.empty, .empty-inline { color: var(--text-muted); font-size: var(--fs-label); }
.empty { padding: 20px; text-align: center; border: 1px dashed var(--line-2); border-radius: 12px; }
.msg { padding: 10px 12px; border-radius: 10px; font-size: var(--fs-label); }
.msg.err { background: var(--danger-tint); color: var(--danger); }
.msg.ok { background: var(--ok-tint); color: var(--ok); }
@media (max-width: 900px) {
  .body.admin, .body.reader { grid-template-columns: 1fr; }
  .side { position: static; }
}
@media (max-width: 600px) { .item:not(.col) { flex-wrap: wrap; } .row-actions { width: 100%; } .totals { gap: 28px; } .totals .num { font-size: 1.6rem; } }
</style>
