<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { AgendaEvent, Instrument, Trail } from '@/types'
import { INSTRUMENTS } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { usePlayerStore } from '@/stores/player'
import { useStartScreen } from '@/composables/useStartScreen'
import { addSong, guessInstrument, isLinked, repertoireStage, songsFor, toggleSong } from '@/lib/repertoire'

/** Músicas da aula: os cards da etapa "Repertório" do instrumento, marcados para este evento. */
const props = defineProps<{ event: AgendaEvent }>()
const emit = defineEmits<{ (e: 'leave'): void }>()
const trails = useTrailsStore()
const player = usePlayerStore()
const router = useRouter()

/** Trilha de cada instrumento que tem a etapa: a do evento, a ativa ou a primeira. */
function trailOf(i: Instrument): Trail | null {
  const list = trails.visibleByInstrument(i).filter((t) => repertoireStage(t))
  return list.find((t) => t.id === props.event.trailId) ?? list.find((t) => t.id === trails.activeTrail?.id) ?? list[0] ?? null
}
const options = computed(() => INSTRUMENTS.filter((i) => trailOf(i.id)))
const linkedIn = (i: Instrument) => trailOf(i) && repertoireStage(trailOf(i)!)!.exercises.some((c) => isLinked(c, props.event))
// Recolhida: o detalhe mostra primeiro o treino
const open = ref(false)
const picked = ref<Instrument | null>(null)
const instrument = computed<Instrument | null>(() => {
  const own = trails.trails.find((t) => t.id === props.event.trailId)?.instrument
  const want = picked.value ?? own ?? guessInstrument(props.event.title) ?? options.value.find((i) => linkedIn(i.id))?.id
  return options.value.find((i) => i.id === want)?.id ?? options.value[0]?.id ?? null
})
const trail = computed(() => (instrument.value ? trailOf(instrument.value) : null))
const stage = computed(() => (trail.value ? repertoireStage(trail.value) : null))
const songs = computed(() => (stage.value ? songsFor(stage.value) : []))

// Guardadas na biblioteca mas ligadas a esta aula: continuam à vista
const kept = computed(() => (trail.value
  ? trails.library.filter((i) => i.instrument === trail.value!.instrument && isLinked({ ...i, id: i.itemId, completed: false }, props.event))
  : []))

const marked = computed(() => songs.value.filter((c) => isLinked(c, props.event)).length)
const summary = computed(() => {
  if (!songs.value.length && !kept.value.length) return ''
  const n = marked.value + kept.value.length
  return n ? `${n} ${n === 1 ? 'música' : 'músicas'} nesta aula.` : 'Nenhuma música marcada para esta aula.'
})
const label = computed(() => INSTRUMENTS.find((i) => i.id === instrument.value)?.label ?? '')

// Um campo só: filtra a lista e, se a música não existe, adiciona
const query = ref('')
const link = ref('')
const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
const shown = computed(() => songs.value.filter((c) => plain(c.name).includes(plain(query.value))))
const exact = computed(() => songs.value.find((c) => plain(c.name) === plain(query.value)) ?? null)
const isNew = computed(() => !!query.value.trim() && !exact.value)
function submit() {
  if (!trail.value || !stage.value || !query.value.trim()) return
  if (exact.value) {
    if (!isLinked(exact.value, props.event)) toggle(exact.value.id)
  } else trails.updateNodes(trail.value.id, addSong(trail.value.nodes, stage.value.id, { name: query.value, link: link.value }, props.event))
  query.value = link.value = ''
}
function toggle(cardId: string) {
  if (trail.value && stage.value) trails.updateNodes(trail.value.id, toggleSong(trail.value.nodes, stage.value.id, cardId, props.event))
}
/** Vai ao Foco na etapa Repertório: no card pedido ou no começo da lista. */
async function openSong(cardId?: string) {
  const t = trail.value, st = stage.value
  if (!t || !st) return
  trails.activate(t.id)
  useStartScreen().markStarted() // vai direto ao card, sem a escolha de trilha
  const node = t.nodes.findIndex((n) => n.id === st.id)
  const card = st.exercises.findIndex((c) => (!cardId || c.id === cardId))
  emit('leave')
  await router.push('/foco')
  player.goTo(node, card)
}
</script>

<template>
  <section class="es" :class="{ open }" aria-labelledby="es-t">
    <header>
      <h4 id="es-t"><button type="button" class="es-toggle" :aria-expanded="open" @click="open = !open">Músicas <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="open ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'" /></svg></button></h4>
      <button v-if="open && instrument" type="button" class="es-all" @click="openSong()">Abrir repertório</button>
    </header>
    <p v-if="!open && summary" class="es-sum" role="status">{{ summary }}</p>
    <template v-if="open">
    <!-- sem trilha com a etapa Repertório não há onde guardar -->
    <p v-if="!instrument" class="es-none">Para escolher músicas, adicione uma trilha de Canto ou Violão em <RouterLink to="/planos" @click="emit('leave')">Planos</RouterLink>.</p>
    <template v-else>
    <p v-if="summary" class="es-sum" role="status">{{ summary }}</p>
    <div v-if="options.length > 1" class="es-inst" role="group" aria-label="Instrumento">
      <button v-for="i in options" :key="i.id" type="button" :class="{ on: instrument === i.id }" :aria-pressed="instrument === i.id" @click="picked = i.id">{{ i.label }}</button>
    </div>
    <form class="es-find" @submit.prevent="submit">
      <input v-model="query" aria-label="Buscar ou adicionar música" placeholder="Buscar ou adicionar música" maxlength="120" enterkeyhint="done" />
      <template v-if="isNew">
        <input v-model="link" aria-label="Link da música" placeholder="Link (opcional)" type="url" />
        <button type="submit" class="es-add">Adicionar “{{ query.trim() }}”</button>
      </template>
    </form>
    <!-- área de altura fixa: trocar de instrumento faz um fade, sem o diálogo mudar de tamanho -->
    <div class="es-list">
    <Transition name="es-fade" mode="out-in">
    <ul :key="instrument">
      <li v-for="c in shown" :key="c.id">
        <label><input type="checkbox" :checked="isLinked(c, event)" @change="toggle(c.id)" />{{ c.name }}</label>
        <button type="button" class="es-open" :aria-label="`Abrir ${c.name}`" @click="openSong(c.id)">Abrir</button>
      </li>
      <li v-for="i in kept" :key="i.itemId"><span>{{ i.name }} <small>na biblioteca</small></span></li>
      <li v-if="!songs.length && !kept.length" class="es-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
        <strong>Nenhuma música de {{ label }} ainda</strong>
        <span>Escreva o nome no campo acima e toque em Adicionar.</span>
      </li>
      <li v-else-if="songs.length && !shown.length" class="es-miss">Nenhuma música com esse nome.</li>
    </ul>
    </Transition>
    </div>
    <p class="es-hint">Elas ficam na etapa Repertório, onde dá para guardar na biblioteca.</p>
    </template>
    </template>
  </section>
</template>

<style scoped>
.es { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line-2); display: flex; flex-direction: column; gap: 10px; }
h4 { margin: 0; font-family: var(--font-display); font-size: var(--fs-body); font-weight: 600; color: var(--text-strong); }
.es-inst { display: flex; flex-wrap: wrap; gap: 6px; }
button { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text); font: inherit; font-size: var(--fs-label); font-weight: 600; cursor: pointer; }
.es-inst button.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
button:disabled { opacity: .5; cursor: not-allowed; }
.es-list { max-height: 220px; min-height: 0; overflow-y: auto; }
ul { list-style: none; margin: 0; padding: 0; height: 100%; overflow-y: auto; }
.es-empty { min-height: 140px; flex-direction: column; justify-content: center; gap: 6px; text-align: center; border: 0; color: var(--text-muted); font-size: var(--fs-label); }
.es-empty strong { color: var(--text); font-size: var(--fs-body); }
.es-sum, .es-none { margin: 0; color: var(--text-muted); font-size: var(--fs-label); }
.es-none a { color: var(--text-strong); }
.es-fade-enter-active, .es-fade-leave-active { transition: opacity .16s ease-out; }
.es-fade-enter-from, .es-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .es-fade-enter-active, .es-fade-leave-active { transition: none; } }
li { display: flex; align-items: center; gap: 8px; border-bottom: 1px solid var(--line); }
label { flex: 1; min-width: 0; min-height: 44px; display: flex; align-items: center; gap: 10px; overflow-wrap: anywhere; cursor: pointer; }
label input { flex: none; width: 18px; height: 18px; accent-color: var(--text-strong); }
small { color: var(--text-muted); }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.es-toggle { display: inline-flex; align-items: center; gap: 8px; padding: 0; border: 0; border-radius: 6px; font: inherit; color: inherit; }
.es-toggle svg { color: var(--text-muted); }
.es-find { display: flex; flex-wrap: wrap; gap: 8px; }
.es-find input { flex: 1 1 160px; min-width: 0; min-height: 40px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; font-size: 16px; }
.es-add { flex: 1 1 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: var(--surface-2); border-color: var(--text-muted); }
.es-miss { min-height: 44px; color: var(--text-muted); font-size: var(--fs-label); border: 0; }
.es-hint { margin: 0; color: var(--text-muted); font-size: var(--fs-caption); }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
