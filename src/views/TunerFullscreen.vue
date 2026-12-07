<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTrailsStore } from '@/stores/trails'
import { loadTunerPrefs, saveTunerPrefs, type TunerMode } from '@/lib/tunerPrefs'
import FullscreenNav from '@/components/FullscreenNav.vue'
import FreeTuner from '@/components/tuner/FreeTuner.vue'
import VocalizePitchModule from '@/components/VocalizePitchModule.vue'

// Livre (naipes, teclado, MIDI, piano) ou o mesmo exercício guiado do card de Vocalizes.
// Só um fica montado: trocar desmonta o outro e libera microfone e áudio.
// Vocalizes guiados são só do Canto
const isCanto = computed(() => useTrailsStore().activeTrail?.instrument === 'canto')
const mode = ref<TunerMode>(isCanto.value ? loadTunerPrefs().mode : 'livre')
watch(mode, m => { if (isCanto.value) saveTunerPrefs({ ...loadTunerPrefs(), mode: m }) })

const MODES: { id: TunerMode; label: string; hint: string }[] = [
  { id: 'livre', label: 'Livre', hint: 'Teclado, MIDI e piano' },
  { id: 'vocalizes', label: 'Vocalizes', hint: 'Exercício guiado' },
]
</script>

<template>
  <main class="tuner-fs">
    <FullscreenNav title="Afinador">
      <div v-if="isCanto" class="modes" role="tablist" aria-label="Modo do afinador">
        <button
          v-for="m in MODES"
          :key="m.id"
          type="button"
          role="tab"
          :aria-selected="mode === m.id"
          :class="{ on: mode === m.id }"
          v-tooltip="m.hint"
          @click="mode = m.id"
        >
          {{ m.label }}
        </button>
      </div>
    </FullscreenNav>

    <FreeTuner v-if="mode === 'livre' || !isCanto" key="livre" class="mode-view" />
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


/* Abas Livre | Vocalizes: estado neutro (o amarelo fica dentro de cada modo) */
.modes { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--line-2); border-radius: 999px; background: var(--surface-1); }
.modes button { min-height: 40px; padding: 0 16px; border-radius: 999px; background: transparent; border: 0; color: var(--text-muted); font: inherit; font-weight: 600; cursor: pointer; transition: background .2s, color .2s, transform .1s; }
.modes button:hover { color: var(--text); }
.modes button.on { background: var(--surface-2); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--line-strong); }

/* Troca de modo só com entrada (sem fase de saída) */
.mode-view { animation: mode-in .2s cubic-bezier(.16, 1, .3, 1); }
@keyframes mode-in { from { opacity: .3; transform: translateY(4px); } }

/* O módulo do card foi feito para a coluna estreita: na tela cheia ganha largura de leitura */
.vocalizes { width: 100%; max-width: 640px; margin: 0 auto; }

.modes button:active { transform: scale(.98); }


@media (min-width: 720px) {
  .tuner-fs { padding: 20px 24px 32px; gap: 18px; }
}

@media (prefers-reduced-motion: reduce) {
  .tuner-fs { animation-name: view-fade; }
  .mode-view { animation-name: view-fade; }
  @keyframes view-fade { from { opacity: 0; } }
  .modes button:active { transform: none; }
}
/* Rodapé fixo (FullscreenNav) no mobile: o fim do conteúdo não fica escondido atrás dele */
@media (max-width: 900px) {
  .tuner-fs { padding-bottom: calc(72px + env(safe-area-inset-bottom)); }
  .modes { padding: 2px; }
  .modes button { min-height: 36px; padding: 0 12px; font-size: var(--fs-body); }
}
</style>
