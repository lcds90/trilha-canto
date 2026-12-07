# Contexto 24 — Módulos Interativos de Respiração e Afinação

Este documento detalha os dois módulos didáticos interativos adicionados à sidebar do player (`PlayerControls.vue`) para as seções de **Respiração e Suporte** e **Vocalizes**.

> **Nota Arquitetural Importante (`Objetivo.md` vs. Implementação Real):**
> O documento inicial `Objetivo.md` citou componentes do Quasar (`QStepper` e `QCircularProgress`) como referência conceitual de UI. Entretanto, o projeto **não utiliza Quasar** e mantém 100% da interface em **HTML/CSS/SVG nativos** seguindo o Design System dark/glassmorphism (`context/18-design-system.md`). Não adicione dependências de frameworks de UI externos.

---

## 1. Módulo 1: Respiração e Apoio (`src/components/BreathingStepperModule.vue`)

### Condição de Renderização
- Renderizado em `src/components/PlayerControls.vue` quando `activeNode?.id === 'respiracao'`.

### Arquitetura e Funcionalidades
- **Stepper Didático em 4 Fases (`DEFAULT_STEPS`):**
  1. `inhale` — *Inspiração Costodiafragmática* (padrão 5s)
  2. `hold` — *Isometria e Sustentação* (padrão 4s)
  3. `staccato` — *Expiração em Staccato* com seleção de consoante (`'s'`, `'f'`, `'x'`) e pulso visual em BPM (`staccatoBpm: 90`) (padrão 8s)
  4. `exhale` — *Expiração Contínua e Controle* (padrão 10s)
- **Anel Circular de Progresso (SVG Nativo):**
  - Progresso animado via `requestAnimationFrame` (`CIRCLE_RADIUS = 56`, `stroke-dasharray` / `stroke-dashoffset`), exibindo contagem regressiva `MM:SS`, percentual e cores por fase (`#3b82f6` inspiração, `#eab308` isometria, `#8b5cf6` staccato, `#22c55e` expiração).
- **Controles e Ciclos:**
  - Navegação entre passos, ajuste fino de duração por passo (`2s` a `60s`), controle de ciclos (`cycleCount` / `totalTargetCycles`, padrão 3) e avanço automático entre passos/ciclos (`autoAdvanceSteps`).
  - Sincronização inicial automática com o exercício ativo em `playerStore.activeExercise?.id` (`resp-1`, `resp-2`, `resp-3`, `resp-4`).
  - Integração com `useVoiceCoach()` (`Iniciando` / `Finalizado`) e conclusão automática do exercício via `routineStore.toggleExercise(...)` ao completar os ciclos.
- **Vídeos de Referência Incorporados:**
  - Extrai URLs do YouTube do exercício ativo (`ex.media`, `ex.videos` ou `ex.videoUrl`) e renderiza `YouTubePlayer.vue` inline quando ativado.
- **Limpeza de Recursos:**
  - Cancela `requestAnimationFrame` em `onUnmounted` via `pauseStepTimer()`.

---

## 2. Módulo 2: Vocalizes e Acompanhador de Afinação

### Componente Principal (`src/components/VocalizePitchModule.vue`)
- Renderizado em `src/components/PlayerControls.vue` quando `activeNode?.id === 'vocalizes'`.
- Integra o sintetizador de referência (`useAudioSynthesizer`) com o rastreador de afinação (`usePitchTracker`) em um painel interativo.
- Exibe medidor linear de cents (`-50c` a `+50c`) com zona verde de tolerância (`±15 cents`), comparativo numérico entre nota alvo (Hz) e voz detectada (Hz), indicador direcional (`SUBIR`, `DESCER`, `AFINADO`) e barra de nível RMS / Noise Gate.
- Garante limpeza obrigatória no `onUnmounted` chamando `stopListening()` e `stopAllAudio()`.

### Composable 1: `src/composables/useAudioSynthesizer.ts`
- **Dependência:** `tone` (`Tone.js`).
- **Tessitura de Barítono (`BARITONE_NOTES`):**
  - Cobre 22 semitons de `G2` (98.00 Hz, MIDI 43) a `E4` (329.63 Hz, MIDI 64), classificados em:
    - `Grave (Peito)` (`G2`–`B2`)
    - `Médio (Misto/Conforto)` (`C3`–`A3`)
    - `Agudo / Passaggio (Barítono)` (`A#3`–`E4`)
- **Recursos de Áudio:**
  - `playReferenceNote(note, duration)` via `Tone.PolySynth` (`triangle8`).
  - `playBaritoneArpeggio(rootNote, noteDurationMs)` executando tríade maior `1 - 3 - 5 - 3 - 1` limitada ao teto `E4`.
  - `toggleSustainedDrone(note)` via `Tone.Synth` (`sine`) para nota pedal sustentada.
  - `stepTargetNote(semitones)` e `setTargetNote(note)` com atualização dinâmica do drone se ativo.
  - `stopAllAudio()` e `dispose()` automáticos em `onUnmounted`.

### Composable 2: `src/composables/usePitchTracker.ts`
- **Dependências:** Web Audio API nativo + `pitchfinder` (`YIN`).
- **Parâmetros e Tolerâncias:**
  - `IN_TUNE_TOLERANCE_CENTS = 15` (verde `#22c55e`)
  - `NEAR_TOLERANCE_CENTS = 35` (amarelo `#eab308`)
  - Fora de `±35 cents` (vermelho `#ef4444`)
  - Filtro de faixa vocal humana: `MIN_VOCAL_HZ = 65` (~C2) até `MAX_VOCAL_HZ = 660` (~E5).
- **Pipeline em Tempo Real:**
  - Captura via `navigator.mediaDevices.getUserMedia` (com `echoCancellation: false`, `autoGainControl: false`, `noiseSuppression: false`) conectado a `AnalyserNode` (`fftSize = 2048` padrão).
  - Loop `requestAnimationFrame` (`processAudioFrame`) calcula RMS do buffer e aplica **Noise Gate** (`volumeThreshold`, padrão `0.015`, ajustável entre `0.002` e `0.15`).
  - Executa detector `YIN` (`threshold: 0.15`, `probabilityThreshold: 0.1`), aplica suavização exponencial leve (`0.65 / 0.35`) e calcula `centsOff` via `1200 * Math.log2(sungHz / targetHz)`.
- **Limpeza Estrita:**
  - `stopListening()` (também acionado em `onUnmounted`) cancela `requestAnimationFrame`, desconecta nós Web Audio, executa `track.stop()` em todas as `MediaStreamTrack` e fecha `AudioContext`.

---

## 3. Tipos Associados (`src/types/index.ts`)
- **Respiração:** `BreathingPhaseType`, `BreathingStepConfig`.
- **Afinação & Tessitura:** `BaritoneNoteName`, `BaritoneNoteInfo`, `PitchAccuracyStatus`, `PitchDirectionHint`, `PitchTrackerSnapshot`.

## Responsividade do afinador
Mobile-first: base para celular (alvos de 44px, select com 16px, comparativo em 2 colunas com a direção embaixo); `@media (min-width: 640px)` restaura o layout em linha de 3 colunas.

## Afinador guiado e arpejos (v1.25.0)

- **Layout (`VocalizePitchModule.vue`):** topo com `<details class="tuner-help">` ("Como funciona e ajustes": microfone, explicação, filtro de ruído) e botão rápido `mic-quick` (liga/desliga). Sem microfone, `.guided-body` fica `inert` (sem clique/foco).
- **Painel "Configure o exercício":** "Som de referência" (`soundMode`: `note` | `drone` | `arpeggio`); em nota/contínua, "Tempo para encher a barra" (1–30 s, `trilha-canto:tuner-hold-seconds`); em arpejo, seletor "Padrão" (`src/lib/arpeggios.ts`: `ARPEGGIO_PATTERNS`, `buildArpeggio` desce a tônica para caber em E4) ou "Personalizado" (até `CUSTOM_MAX_NOTES` = 8, `trilha-canto:arp-custom`; padrão em `trilha-canto:arp-pattern`).
- **Notas:** escolha por oitava (`octave`, setas + tooltip), só notas naturais da tessitura; `selectedNote` é a tônica do usuário (o arpejo muda `targetNote` a cada passo, ela não).
- **Leitura:** três cards iguais (Referência com região da voz · estado/cents/tolerância "grave/agudo · meta ±15c" · Sua voz); cores do design (`--ok` afinado, `--info` fora).
- **Barra de progresso:** tempo segurando (`usePitchTracker` agora conta por tempo real via `holdSeconds`) ou notas certas do arpejo (nota vale após 350 ms nela). A 100% comemora com emojis e reinicia. Play do som fica ao lado da barra.
- **Estatística:** acertos/erros por nota vão para `streakStore.addTunerStats` (ver `context/08-store-streak.md`).
- `playBaritoneArpeggio(root, ms, sequence?)` aceita sequência pronta.

## Afinador em tela cheia (v2.0.0)

Modo livre em `/afinador` (`src/views/TunerFullscreen.vue`), separado do card; o `VocalizePitchModule` do card não mudou (barítono G2–E4, `useAudioSynthesizer`).

- **Naipes (`src/lib/notes.ts`):** `VOICE_PARTS` (baixo E2–E4, barítono G2–E4, tenor C3–C5, contralto F3–F5, mezzo A3–A5, soprano C4–C6), `voiceRange(part, margin)`, `noteToMidi`/`midiToNote`/`noteFrequency`. `VoicePartPicker.vue` escolhe.
- **Seleção de nota:** modo "Notas" (grade cromática da faixa, toque curto com `playNote`) ou "Teclado" (`components/tuner/PianoKeyboard.vue`, faixa ±3 semitons, Pointer Events com captura, sustenta enquanto pressionado). A última nota tocada vira o alvo (`useTunerTarget`), mesmo fora da faixa.
- **MIDI (`src/lib/midi.ts` + `useMidiInput.ts`):** Web MIDI nativa, todos os inputs e hot-plug (`onstatechange`); note-on com velocity 0 = note-off; CC/sistema ignorados. Sem suporte → aviso "use Chrome ou Edge".
- **Som (`useSoundInstrument.ts`):** `'synth'` (PolySynth triangle8, mesmo timbre do card) ou `'piano'` (`Tone.Sampler` com 22 samples Salamander em `public/audio/piano/`, A1–C7 a cada terça menor, CC-BY 3.0 — ver `LICENSE.txt`; script `scripts/fetch-piano-samples.sh`). Falha ao carregar o piano → volta ao synth com aviso. Contexto global do Tone nunca é fechado; só os próprios nós sofrem `dispose`.
- **Microfone:** continua medindo enquanto a nota soa (cantar junto); dica "Use fone de ouvido".
- **Preferências (`src/lib/tunerPrefs.ts`):** `trilha-canto:tuner-prefs` com `{ voice, instrument, picker }`; campo inválido volta ao padrão (barítono, synth, grade).
- **Teclado do computador (`lib/computerKeyboard.ts` + `useComputerKeyboardPiano.ts`):** no modo Teclado, `A W S E D F T G Y H U J K O L P ;` tocam 17 semitons a partir de `C{oitava base}` (primeiro Dó da faixa do naipe); `Z`/`X` mudam a oitava (1–6). Ignora repetição, modificadores e campos de texto; cada tecla solta a nota que iniciou; `blur` solta tudo. Letras aparecem nas teclas (`keyLabels`, só `pointer: fine`).
- **Captura de teclado (`useKeyboardCapture.ts`):** singleton `captured`; ativo no modo Teclado. `StageView` ignora atalhos globais quando ativo e o `AppHeader` mostra o botão de atalhos tracejado/riscado com "Notas", aviso no modal e lista esmaecida. Esc fecha o modal de atalhos nas rotas de tela cheia.

## Naipe no afinador do card (v2.0.0)
`VocalizePitchModule.vue` ganhou o select "Naipe" em "Configure o exercício". A faixa vem de `voiceNoteInfos(part)` (`lib/notes.ts`: rótulo em solfejo e região em terços — Grave (Peito), Médio (Misto), Agudo (Cabeça)) e é passada reativa para `useAudioSynthesizer(initialNote, noteList)`; padrão continua barítono. Oitavas, arpejos (`buildArpeggio(…, notes)`) e a sequência personalizada seguem a faixa. A escolha é compartilhada com o afinador em tela cheia (`trilha-canto:tuner-prefs`). `BaritoneNoteName` virou `string` e `registerZone` virou `string` (o nome do tipo é histórico).

## Abas Livre | Vocalizes na tela cheia (v2.0.0)
`TunerFullscreen.vue` virou casca (voltar, título, abas `Livre | Vocalizes` com `role="tablist"`); a aba fica em `tuner-prefs.mode` (`'livre'` | `'vocalizes'`). **Livre** = `components/tuner/FreeTuner.vue` (o afinador livre de antes). **Vocalizes** = o próprio `VocalizePitchModule.vue` (largura máx. 640px), com as mesmas estatísticas em `streakStore.addTunerStats`. Só uma aba fica montada, então trocar libera microfone e áudio. As gravações de preferências mesclam (`{ ...loadTunerPrefs(), … }`) para uma tela não sobrescrever o campo da outra.
- **Selo da Ofensiva (`components/tuner/StreakTrackedNote.vue`):** abaixo da barra de progresso do `VocalizePitchModule` (card e tela cheia): "Acertos e rodadas ficam registrados na sua Ofensiva". Só registra no detalhe do dia; a contagem de dias continua pelas etapas concluídas. O afinador Livre não registra.

### Escolha de microfone (v2.2.0)
`usePitchTracker` aceita `deviceId?: Ref<string | null>` (`null` = padrão do sistema). Com valor, pede `deviceId: { exact }`; se o mic sumiu (`OverconstrainedError`/`NotFoundError`), tenta uma vez sem ele. Mudar `deviceId` com a escuta ativa faz `stopListening()` + `startListening()` (mesma limpeza de tracks/`AudioContext`/rAF). `useMicDevices()` expõe `{ options, selectedId, refresh }`: lista via `enumerateDevices` (sem aliases `default`/`communications` e sem IDs vazios de antes da permissão), atualiza em `devicechange` e salva em `localStorage['mic-device-id']` (por aparelho, não vai ao Firestore). As telas chamam `refresh()` quando `isListening` vira `true` para obter os nomes reais. `tuner/MicSelect.vue` só renderiza com 2+ opções.

## v3.0.0
Módulos vocais só em trilhas de Canto. Afinador com modos Voz/Violão/Cromático por instrumento (`tunerPrefs.tuningByInstrument`, `lib/guitarTuning.ts`). Treino de intervalos: contexto 27.
