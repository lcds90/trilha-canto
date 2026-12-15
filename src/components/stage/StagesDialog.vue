<script setup lang="ts">
import { onMounted, ref } from 'vue'
import FullPage from '@/components/FullPage.vue'
import StageListEditor from '@/components/StageListEditor.vue'
import { useTrailsStore } from '@/stores/trails'
import { useRoutineStore } from '@/stores/routine'
import { usePlayerStore } from '@/stores/player'
import { useUndo } from '@/composables/useUndo'
import { toDrafts } from '@/lib/stages'

/** Edição das etapas de uma trilha (sem `trailId`, a ativa): rascunho local, aplicado só em "Salvar". */
const props = defineProps<{ trailId?: string; full?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const trails = useTrailsStore()
const routine = useRoutineStore()
const player = usePlayerStore()
const { offerUndo } = useUndo()

const trail = trails.trails.find(t => t.id === props.trailId) ?? trails.activeTrail
const drafts = ref(toDrafts(trail?.nodes ?? []))
const dialog = ref<HTMLDialogElement | null>(null)
onMounted(() => dialog.value?.showModal?.())
const initial = JSON.stringify(drafts.value)
const canDiscard = () => JSON.stringify(drafts.value) === initial || window.confirm('Descartar as alterações nas etapas?')
function cancel() {
  if (canDiscard()) emit('close')
}
// Salvar também fecha a página: não perguntar nesse caminho
let saved = false
const SUBTITLE = 'Os cards de uma etapa excluída vão para a biblioteca.'

function save() {
  saved = true
  if (!trail) return emit('close')
  const trailId = trail.id
  const isActive = trails.activeTrail?.id === trailId
  const activeId = player.activeNode?.id
  const count = trail.nodes.filter(n => !drafts.value.some(d => d.id === n.id)).length
  const previous = routine.applyStages(drafts.value, trailId)
  // Na trilha ativa, continua na etapa em que estava; se ela saiu, vai para a primeira
  if (isActive) {
    player.activeNodeIndex = Math.max(0, routine.nodes.findIndex(n => n.id === activeId))
    player.activeExerciseIndex = 0
  }
  if (count && previous) {
    offerUndo(count === 1 ? 'Etapa excluída: os cards foram para a biblioteca' : `${count} etapas excluídas: os cards foram para a biblioteca`, () => trails.updateNodes(trailId, previous))
  }
  emit('close')
}
</script>

<template>
  <!-- Em Planos é página em tela cheia; na rotina, diálogo por cima da prática -->
  <FullPage v-if="full && trail" title="Editar etapas" :subtitle="`${trail.name} · ${SUBTITLE}`" back-label="Voltar" title-id="sd-title" width="read" :before-close="() => saved || canDiscard()" @close="emit('close')">
    <div class="sd-page">
      <StageListEditor v-model="drafts" :instrument="trail.instrument" />
      <div class="sd-actions">
        <button type="button" class="sd-btn primary" @click="save">Salvar etapas</button>
      </div>
    </div>
  </FullPage>
  <!-- keydown.stop: Esc aqui fecha o diálogo, sem sair do modo de edição -->
  <dialog v-else ref="dialog" class="sd" aria-labelledby="sd-title" @keydown.stop @cancel.prevent="cancel" @close="emit('close')">
    <h2 id="sd-title">Etapas da trilha</h2>
    <p class="sd-sub">{{ SUBTITLE }}</p>
    <StageListEditor v-if="trail" v-model="drafts" :instrument="trail.instrument" />
    <div class="sd-actions">
      <button type="button" class="sd-btn" @click="cancel">Cancelar</button>
      <button type="button" class="sd-btn primary" @click="save">Salvar etapas</button>
    </div>
  </dialog>
</template>

<style scoped>
.sd { width: min(560px, calc(100vw - 24px)); max-height: calc(100dvh - 48px); margin: auto; padding: 20px; border-radius: 16px; border: 1px solid var(--line-strong); background: var(--surface-0); color: var(--text-strong); overflow: auto; }
.sd-page { max-width: 640px; }
.sd::backdrop { background: var(--scrim); }
.sd h2 { margin: 0; font-size: var(--fs-title); }
.sd-sub { margin: 4px 0 12px; color: var(--text-muted); font-size: var(--fs-label); }
.sd-actions { position: sticky; bottom: -20px; display: flex; justify-content: flex-end; gap: 8px; margin: 16px 0 -20px; padding: 12px 0 20px; background: var(--surface-0); }
.sd-page .sd-actions { bottom: 0; margin-bottom: 0; }
.sd-btn { min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-soft); font: inherit; font-weight: 700; cursor: pointer; }
.sd-btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
</style>
