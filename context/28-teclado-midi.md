# Contexto 28 — Teclado MIDI (cards de piano)

Card `kind: 'midi'` que corrige, nota a nota, o que o aluno toca no teclado.

- Componentes: `src/components/MidiPracticeModule.vue` e `PianoKeyboard.vue` (piano na tela); lógica pura em `src/lib/midiExercise.ts` e `src/lib/midiPractice.ts` (com testes). Entrada MIDI em `useMidiInput.ts`.
- Config: `MidiExerciseConfig { mode: MidiMode; steps: string[][] }`, cada passo uma nota ou acorde em notação científica (`C4`).
- Modos (`MidiMode`):
  - `sequence`: o passo é acertado ao tocar qualquer nota esperada dele; nota fora gera `miss`.
  - `chord`: acerta quando todas as notas do passo estão seguradas ao mesmo tempo (`held`).
  - `free`: sem correção, só toca e ouve; nunca conclui por passos.
- Progresso (`MidiProgress`: `step`, `done`, `last: 'hit' | 'miss' | null`); `startMidi`, `expectedNotes`, `pressMidi`.
- Acorde pendente: no modo `chord`, apertar uma nota que pertence ao acorde esperado mas ainda sem as demais é parcial, então `last` fica `null` (sem erro). Só nota fora do acorde dá `miss`.
- Fallback de entrada (`inputMode`): `midi` só com Web MIDI suportado e status `connected`; senão `screen` (piano na tela). Sem suporte (Safari/iOS) mostra `FALLBACK_MSG`, apontando piano na tela ou microfone.
- Microfone: também pode responder o exercício (Pitchfinder). Para não ouvir o próprio piano, `micAccepts(now, mutedUntil, playing)` rejeita notas enquanto o app toca o exemplo (`playing`) e por `MIC_MUTE_MS = 300` ms depois de cada nota tocada pelo app.
- Som: piano por samples (`useSoundInstrument.ts`); obrigatório liberar recursos no `onUnmounted`. Registra prática na ofensiva.
- Responsivo: `PianoKeyboard` aceita `low`/`high` (MIDI); `MidiPracticeModule` mostra só a extensão do exercício (toque livre: C3–C6). Largura de tecla fluida por container query, setas ‹ › para rolar e foco automático na nota esperada.
