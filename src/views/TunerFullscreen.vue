<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { loadTunerPrefs, saveTunerPrefs, type TunerMode } from '@/lib/tunerPrefs'
import FreeTuner from '@/components/tuner/FreeTuner.vue'
import VocalizePitchModule from '@/components/VocalizePitchModule.vue'

const router = useRouter()

// Livre (naipes, teclado, MIDI, piano) ou o mesmo exercício guiado do card de Vocalizes.
// Só um fica montado: trocar desmonta o outro e libera microfone e áudio.
const mode = ref<TunerMode>(loadTunerPrefs().mode)
watch(mode, m => saveTunerPrefs({ ...loadTunerPrefs(), mode: m }))

const MODES: { id: TunerMode; label: string; hint: string }[] = [
  { id: 'livre', label: 'Livre', hint: 'Teclado, MIDI e piano' },
  { id: 'vocalizes', label: 'Vocalizes', hint: 'Exercício guiado' },
]
</script>

<template>
  <main class="tuner-fs">
    <header class="top">
      <button type="button" class="back" aria-label="Voltar às lições" @click="router.push('/')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <h1>Afinador</h1>
      <div class="modes" role="tablist" aria-label="Modo do afinador">
        <button
          v-for="m in MODES"
          :key="m.id"
          type="button"
          role="tab"
          :aria-selected="mode === m.id"
          :class="{ on: mode === m.id }"
          :title="m.hint"
          @click="mode = m.id"
        >
          {{ m.label }}
        </button>
      </div>
    </header>

    <FreeTuner v-if="mode === 'livre'" key="livre" class="mode-view" />
    <section v-else key="vocalizes" class="mode-view vocalizes" aria-label="Vocalizes guiados">
      <VocalizePitchModule />
    </section>
  </main>
</template>

<style scoped>
/* Entrada da tela: chega com desaceleração, sem esperar coreografia */
.tuner-fs {
  display: flex; flex-direction: column; gap: 14px; padding: 12px 14px 24px; max-width: 960px; width: 100%; margin: 0 auto; min-height: 0; overflow-y: auto;
  animation: view-in .32s cubic-bezier(.16, 1, .3, 1);
}
@keyframes view-in { from { opacity: 0; transform: translateY(8px); } }

.top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.top h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-title-lg); font-weight: 700; color: var(--text-strong); }
.back { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--surface-1); color: var(--text); display: grid; place-items: center; cursor: pointer; transition: background .15s, transform .1s; }
.back:hover { background: var(--surface-2); }

/* Abas Livre | Vocalizes: estado neutro (o amarelo fica dentro de cada modo) */
.modes { display: inline-flex; margin-left: auto; padding: 3px; gap: 2px; border: 1px solid var(--line-2); border-radius: 999px; background: var(--surface-1); }
.modes button { min-height: 40px; padding: 0 16px; border-radius: 999px; background: transparent; border: 0; color: var(--text-muted); font: inherit; font-weight: 600; cursor: pointer; transition: background .2s, color .2s, transform .1s; }
.modes button:hover { color: var(--text); }
.modes button.on { background: var(--surface-2); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--line-strong); }

/* Troca de modo só com entrada (sem fase de saída) */
.mode-view { animation: mode-in .2s cubic-bezier(.16, 1, .3, 1); }
@keyframes mode-in { from { opacity: .3; transform: translateY(4px); } }

/* O módulo do card foi feito para a coluna estreita: na tela cheia ganha largura de leitura */
.vocalizes { width: 100%; max-width: 640px; margin: 0 auto; }

.back:active, .modes button:active { transform: scale(.98); }

@media (min-width: 720px) {
  .tuner-fs { padding: 20px 24px 32px; gap: 18px; }
}

@media (prefers-reduced-motion: reduce) {
  .tuner-fs { animation-name: view-fade; }
  .mode-view { animation-name: view-fade; }
  @keyframes view-fade { from { opacity: 0; } }
  .back:active, .modes button:active { transform: none; }
}
</style>
