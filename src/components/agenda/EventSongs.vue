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
const picked = ref<Instrument | null>(null)
const instrument = computed<Instrument | null>(() => {
  const own = trails.trails.find((t) => t.id === props.event.trailId)?.instrument
  const want = picked.value ?? own ?? guessInstrument(props.event.title) ?? options.value.find((i) => linkedIn(i.id))?.id
  return options.value.find((i) => i.id === want)?.id ?? options.value[0]?.id ?? null
})
const trail = computed(() => (instrument.value ? trailOf(instrument.value) : null))
const stage = computed(() => (trail.value ? repertoireStage(trail.value) : null))
const songs = computed(() => (stage.value ? songsFor(stage.value, props.event) : []))

const name = ref('')
const link = ref('')
function add() {
  if (!trail.value || !stage.value || !name.value.trim()) return
  trails.updateNodes(trail.value.id, addSong(trail.value.nodes, stage.value.id, { name: name.value, link: link.value }, props.event))
  name.value = link.value = ''
}
function toggle(cardId: string) {
  if (trail.value && stage.value) trails.updateNodes(trail.value.id, toggleSong(trail.value.nodes, stage.value.id, cardId, props.event))
}
async function openSong(cardId: string) {
  const t = trail.value, s = stage.value
  if (!t || !s) return
  trails.activate(t.id)
  useStartScreen().markStarted() // vai direto ao card, sem a escolha de trilha
  const node = t.nodes.findIndex((n) => n.id === s.id)
  const card = s.exercises.findIndex((c) => c.id === cardId)
  emit('leave')
  await router.push('/foco')
  player.goTo(node, card)
}
</script>

<template>
  <section v-if="instrument" class="es" aria-labelledby="es-t">
    <h4 id="es-t">Músicas</h4>
    <div v-if="options.length > 1" class="es-inst" role="group" aria-label="Instrumento">
      <button v-for="i in options" :key="i.id" type="button" :class="{ on: instrument === i.id }" :aria-pressed="instrument === i.id" @click="picked = i.id">{{ i.label }}</button>
    </div>
    <ul v-if="songs.length">
      <li v-for="c in songs" :key="c.id">
        <label><input type="checkbox" :checked="isLinked(c, event)" @change="toggle(c.id)" />{{ c.name }}<small v-if="c.archived">arquivada</small></label>
        <button v-if="!c.archived" type="button" class="es-open" :aria-label="`Abrir ${c.name}`" @click="openSong(c.id)">Abrir</button>
      </li>
    </ul>
    <form @submit.prevent="add">
      <input v-model="name" aria-label="Nova música" placeholder="Nova música" maxlength="120" />
      <input v-model="link" aria-label="Link da música" placeholder="Link (opcional)" type="url" />
      <button type="submit" :disabled="!name.trim()">Adicionar</button>
    </form>
    <p class="es-hint">Elas ficam na etapa Repertório, onde dá para arquivar.</p>
  </section>
</template>

<style scoped>
.es { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line-2); display: flex; flex-direction: column; gap: 10px; }
h4 { margin: 0; font-family: var(--font-display); font-size: var(--fs-body); font-weight: 600; color: var(--text-strong); }
.es-inst { display: flex; flex-wrap: wrap; gap: 6px; }
button { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text); font: inherit; font-size: var(--fs-label); font-weight: 600; cursor: pointer; }
.es-inst button.on { background: var(--surface-2); border-color: var(--text-muted); color: var(--text-strong); }
button:disabled { opacity: .5; cursor: not-allowed; }
ul { list-style: none; margin: 0; padding: 0; max-height: 220px; overflow-y: auto; }
li { display: flex; align-items: center; gap: 8px; border-bottom: 1px solid var(--line); }
label { flex: 1; min-width: 0; min-height: 44px; display: flex; align-items: center; gap: 10px; overflow-wrap: anywhere; cursor: pointer; }
label input { flex: none; width: 18px; height: 18px; accent-color: var(--text-strong); }
small { color: var(--text-muted); }
form { display: flex; flex-wrap: wrap; gap: 8px; }
form input { flex: 1 1 160px; min-width: 0; min-height: 40px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--text); font: inherit; font-size: 16px; }
.es-hint { margin: 0; color: var(--text-muted); font-size: var(--fs-caption); }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
