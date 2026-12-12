<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import gsap from 'gsap'
import type { AgendaEvent } from '@/types'
import { useTrailsStore } from '@/stores/trails'
import { useAppPrefs } from '@/composables/useAppPrefs'

/** Cartão "Seu horário agora": entrar, resolver conflito de trilha ou seguir como treino extra. */
const props = defineProps<{
  event: AgendaEvent
  conflict: boolean
  /** Ações assíncronas: o cartão espera por elas para mostrar ocupado/erro. */
  onEnter: (ev: AgendaEvent) => Promise<void>
  onEnterWithTrail: (ev: AgendaEvent, trailId: string) => Promise<void>
  onSwap: (ev: AgendaEvent) => Promise<void>
  onExtra: (ev: AgendaEvent) => Promise<void>
}>()

const trails = useTrailsStore()
const { autoEnterSlot, setAutoEnterSlot } = useAppPrefs()

const trail = computed(() => trails.trails.find((t) => t.id === props.event.trailId) ?? null)
const label = computed(() => trail.value?.name ?? 'Treino sem trilha')
const picked = ref('')
const options = computed(() => trails.trails.filter((t) => !t.hidden))
const busy = ref(false)
const error = ref('')

async function run(fn: () => Promise<void> | void) {
  busy.value = true
  error.value = ''
  try { await fn() } catch (e) { error.value = e instanceof Error ? e.message : 'Não foi possível concluir.' } finally { busy.value = false }
}
const doEnter = () => run(() => (props.event.trailId ? props.onEnter(props.event) : props.onEnterWithTrail(props.event, picked.value)))
const doSwap = () => run(() => props.onSwap(props.event))
const doExtra = () => run(() => props.onExtra(props.event))

const root = ref<HTMLElement | null>(null)
let tween: gsap.core.Tween | null = null
onMounted(() => {
  if (!root.value) return
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  tween = gsap.fromTo(root.value, reduced ? { opacity: 0 } : { opacity: 0, y: -12 }, { opacity: 1, y: 0, duration: reduced ? 0.15 : 0.35, ease: 'power2.out' })
})
onUnmounted(() => { tween?.kill() })
</script>

<template>
  <section ref="root" class="slot-card" aria-label="Seu horário agora">
    <div class="txt">
      <p class="eyebrow">Seu horário agora</p>
      <p class="name">{{ label }}</p>
      <p v-if="conflict" class="warn">Você está treinando outra trilha neste horário.</p>
    </div>

    <label v-if="!event.trailId && !conflict" class="pick">
      <span class="sr">Trilha do horário</span>
      <select v-model="picked">
        <option value="" disabled>Escolha a trilha</option>
        <option v-for="t in options" :key="t.id" :value="t.id">{{ t.name }}</option>
      </select>
    </label>

    <div class="actions">
      <template v-if="conflict">
        <button type="button" class="btn primary" :disabled="busy || !trails.activeTrail" @click="doSwap">Trocar a trilha deste horário</button>
        <button type="button" class="btn" :disabled="busy" @click="doExtra">Treino extra</button>
      </template>
      <button v-else type="button" class="btn primary" :disabled="busy || (!event.trailId && !picked)" @click="doEnter">Entrar</button>
    </div>

    <label v-if="!conflict" class="auto">
      <input type="checkbox" :checked="autoEnterSlot" @change="setAutoEnterSlot(($event.target as HTMLInputElement).checked)">
      Entrar sempre sozinho
    </label>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.slot-card {
  display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 12px 14px; border-radius: 14px;
  border: 1px solid var(--accent-line); background: color-mix(in srgb, var(--accent-tint) 85%, transparent);
}
.txt { flex: 1 1 160px; min-width: 0; }
.eyebrow { margin: 0; font-size: var(--fs-label); color: var(--text-muted); font-weight: 600; }
.name { margin: 2px 0 0; font-weight: 600; color: var(--text-strong); overflow-wrap: anywhere; }
.warn { margin: 2px 0 0; font-size: .8rem; color: var(--text-soft); }
.pick select { font: inherit; min-height: 40px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); max-width: 100%; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn { font: inherit; font-weight: 500; min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); cursor: pointer; }
.btn.primary { background: var(--accent); color: var(--on-accent); border-color: transparent; }
.btn:disabled { opacity: .5; cursor: not-allowed; }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.auto { flex-basis: 100%; display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: var(--fs-label); color: var(--text-soft); cursor: pointer; }
.auto input { accent-color: var(--accent); width: 18px; height: 18px; }
.err { flex-basis: 100%; margin: 0; font-size: .8rem; color: var(--danger, #e5484d); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
