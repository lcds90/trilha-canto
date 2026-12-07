# Contexto 01 — Visão Geral e Arquitetura

> Documento de referência. Não gera código diretamente — serve como contexto para todos os outros módulos.

## Objetivo do App
App de rotina de prática de canto com roadmap visual 2D/3D animado (GSAP + SVG/DOM). O usuário navega entre 5 seções (nós do roadmap), marca exercícios como concluídos, adiciona novos com links de vídeo/notas rich text, pratica com módulos interativos de respiração e afinação em tempo real, recebe análise de IA (Gemini), e rastreia ofensiva (streak) de dias consecutivos.

## Stack

| Camada | Tecnologia | Versão |
|--------|-----------|--------|
| Framework | Vue 3 (Composition API + `<script setup>`) | ^3.5 |
| Linguagem | TypeScript | ~6.0 |
| Build | Vite | ^8.2 |
| Animações e Cena | GSAP + SVG Bezier / DOM nativo | ^3.15 |
| UI | Native HTML/CSS + Tiptap Rich Text (`@tiptap/vue-3`) | — |
| Estado | Pinia (Composition API) | ^4.0 |
| Áudio e Afinação | Web Audio API + Tone.js (`^15.1`) + Pitchfinder (`^2.3` YIN) | — |
| Backend | Firebase (plano Spark) | ^12.19 |
| IA | Firebase AI Logic + Gemini 2.5 Flash | via firebase SDK |
| PWA | vite-plugin-pwa + Workbox | ^2.0 |
| Persistência | localStorage e Firestore | — |

## Árvore de Arquivos

```
src/
├── lib/
│   ├── firebase.ts                  # Inicialização Firebase (Auth, Firestore, AI) via env
│   ├── ai.ts                        # Firebase AI Logic + analyzeSection()
│   ├── celebrationSound.ts          # Síntese Web Audio API de celebração de treino
│   ├── dailyAdvice.ts               # Dicas/conselhos diários contextuais
│   └── date.ts                      # Helpers de formatação e cálculo de datas locais
├── types/
│   └── index.ts                     # Interfaces TypeScript
├── stores/
│   ├── routine.ts                   # Estado dos nós e exercícios (inclui celebração e reordenação)
│   ├── player.ts                    # Navegação e auto-advance
│   ├── streak.ts                    # Ofensiva e histórico
│   ├── aiUsage.ts                   # Rate limiting da IA
│   ├── auth.ts                      # Autenticação Google e sync Firestore
│   └── metronome.ts                 # Síntese Web Audio, metrônomo e temporizador de prática
├── composables/
│   ├── usePwa.ts                    # PWA install prompt, service worker e status
│   ├── useVoiceCoach.ts             # Síntese vocal Web Speech API (Iniciando / Finalizado)
│   ├── useAudioSynthesizer.ts       # Síntese Tone.js para referências e arpejos (Barítono G2–E4)
│   └── usePitchTracker.ts           # Captura Web Audio API + detecção de afinação Pitchfinder (YIN)
├── components/
│   ├── RoadmapScene.vue             # Cena interativa com GSAP, SVG Bezier e lista lateral
│   ├── ExerciseModal.vue            # Modal com exercícios + IA
│   ├── PlayerControls.vue           # Player da rotina, modo de edição e módulos por seção
│   ├── StreakPanel.vue              # Ofensiva + calendário 30 dias
│   ├── MetronomeWidget.vue          # Widget unificado de metrônomo + temporizador
│   ├── WorkoutCelebrationModal.vue  # Modal animado centralizado de treino concluído
│   ├── BreathingStepperModule.vue   # Stepper didático de respiração e apoio (seção respiracao)
│   ├── VocalizePitchModule.vue      # Afinador em tempo real e gerador de notas (seção vocalizes)
│   ├── DailyAdvice.vue              # Painel de conselho diário
│   ├── RichTextEditor.vue           # Editor Tiptap de notas dos exercícios
│   └── YouTubePlayer.vue            # Player YouTube 16:9 incorporado
├── App.vue                          # Layout principal e bottom sheet mobile
├── main.ts                          # Entry point (Pinia, PWA init)
└── router/index.ts                  # Vue Router
```

> **Nota histórica:** `src/composables/useThreeScene.ts` foi substituído pela implementação GSAP + SVG/DOM diretamente em `RoadmapScene.vue` (`context/10-composable-threejs.md` é mantido apenas como registro legado).

## Fluxo de Dados

```
[localStorage / Firestore] ←→ [Pinia Stores] ←→ [Vue Components]
                                    ↕
                           [Firebase AI Logic]
                                    ↕
                           [Gemini 2.5 Flash]

[RoadmapScene (GSAP)] ← observa → [Player Store (activeNodeIndex)] & [Metronome Store]
[BreathingStepper / VocalizePitch] ←→ [Tone.js / Web Audio API / Pitchfinder YIN]
```

## Seções do Roadmap

1. **Respiração e Suporte** — Tempo flexível
2. **Aquecimento Corporal** — +/- 15 min
3. **Aquecimento Vocal** — ~ 2 min
4. **Vocalizes** — +/- 20 min
5. **Aplicação na Música** — Restante do tempo

## Dependências entre Módulos

```
types/index.ts                      ← usado por TODOS os módulos
lib/firebase.ts                     ← lib/ai.ts, stores/auth.ts, stores/routine.ts, stores/streak.ts
lib/ai.ts                           ← ExerciseModal.vue
stores/routine.ts                   ← stores/player.ts, ExerciseModal, PlayerControls, RoadmapScene, BreathingStepperModule, VocalizePitchModule, App.vue
stores/player.ts                    ← PlayerControls, RoadmapScene, BreathingStepperModule, VocalizePitchModule, App.vue
stores/streak.ts                    ← StreakPanel, PlayerControls, WorkoutCelebrationModal
stores/aiUsage.ts                   ← ExerciseModal
stores/metronome.ts                 ← MetronomeWidget, RoadmapScene, PlayerControls
composables/useVoiceCoach.ts        ← MetronomeWidget, PlayerControls, BreathingStepperModule, WorkoutCelebrationModal
composables/useAudioSynthesizer.ts  ← VocalizePitchModule.vue
composables/usePitchTracker.ts      ← VocalizePitchModule.vue
```

## Ordem de Implementação

1. types → 2. firebase → 3. ai → 4. routine → 5. player → 6. streak → 7. aiUsage → 8. useThreeScene → 9. RoadmapScene → 10. ExerciseModal → 11. PlayerControls → 12. StreakPanel → 13. main.ts → 14. App.vue → 15. GEMINI.md

## v3.0.0 — multi-instrumento
Novos: `stores/trails.ts`, `lib/{trails,trailAi,intervals,guitarTuning,historyKeys,instrumentPicker,instrumentIcons,nodeMigrations}.ts`, `data/trailTemplates.ts`, `components/{TrailsPage,TrailCreatePage,TrailAiPage,AiQuotaHint,IntervalTrainerModule}.vue`, `components/stage/InstrumentPicker.vue`. `routine.ts` passa a delegar à trilha ativa. Ver contextos 26 e 27.
