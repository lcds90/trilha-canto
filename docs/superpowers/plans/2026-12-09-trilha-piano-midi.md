# Trilha Piano Essencial + MIDI + Vitrine animada no login — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar a 4ª trilha padrão `piano-essencial` (instrumento `piano`), com cards de teclado conferidos por MIDI, e transformar o login numa vitrine animada com todas as trilhas padrão. Lançar como v4.0.0.

**Architecture:** O instrumento e a trilha novos entram nos tipos e no `TRAIL_TEMPLATES`, como as outras trilhas. O card MIDI é um novo `CardKind` (`'midi'`) com uma conferência pura em `src/lib/midiExercise.ts`, renderizada por `MidiPracticeModule.vue`. Esse componente reaproveita `useMidiInput`, `useSoundInstrument` e o `usePitchTracker`, que já existem. O login lê só o `TRAIL_TEMPLATES`, sem Firestore, e anima com GSAP.

**Tech Stack:** Vue 3 + Pinia, TypeScript, Vitest, Playwright, GSAP, Tone.js, Web MIDI API.

**Spec:** decisões Q1–Q18 do grilling desta sessão, resumidas em "Global Constraints".

## Global Constraints

- `Instrument` ganha `'piano'` (rótulo "Piano"); `DefaultTrailKey` ganha `'piano-essencial'` (nome "Piano Essencial").
- Piano **não** é criado automaticamente para usuários existentes: `migrateLegacy` continua semeando só canto, violão e teoria. Piano aparece para adicionar na TrailsPage com o selo "Novo".
- Modos MIDI nesta versão: `sequence`, `chord` e `free`. Sequência com tempo (Cadência) e gravação com timing ficam **fora** do escopo (fase 2).
- Sem Web MIDI (Safari/iOS): fallback para o piano na tela (toque) e para o microfone (pitchfinder), com o aviso "Seu navegador não suporta teclado MIDI; use o piano na tela ou o microfone."
- Notas em notação científica com sustenido (`C4` = MIDI 60), comparadas pelo número MIDI.
- Repertório (etapa 5): só embed do YouTube e modo `free`, sem transcrever notas.
- Login: só templates estáticos, nenhuma leitura no Firestore antes de autenticar. Escolher uma trilha antes do login a pré-seleciona depois (`sessionStorage`, chave `trilha-canto:pending-trail`).
- Animação do login com GSAP: cards em cascata, partículas e notas flutuando, teclado decorativo "tocando", pulso de metrônomo e tilt no hover. Som **mudo por padrão**, com o botão 🔊 (Tone.js só depois de um gesto do usuário).
- Com `prefers-reduced-motion: reduce`, ficam só fades e nada de partículas ou teclado animado. Com `document.hidden`, as timelines pausam.
- Mobile-first: estilos base para mobile, escalando com `min-width`.
- `package.json`: `version` e `minAppVersion` ficam em `"4.0.0"`. Entrada `4.0.0` em `src/data/releaseNotes.ts` com itens tipados `feat`.

## Review Focus

1. **Um usuário existente sincroniza da nuvem**: piano não pode aparecer sem ter sido adicionado, nem ser recriado depois de excluído. Teste em `src/lib/trails.spec.ts` (Task 1).
2. **Acorde tocado nota a nota, ou com uma nota extra**: o acorde só conta quando todas as notas esperadas estão pressionadas ao mesmo tempo; uma nota extra não invalida. Teste em `midiExercise.spec.ts` (Task 2).
3. **Teclado MIDI conectado no meio do exercício ou permissão negada**: o status muda e o piano na tela continua funcionando. Coberto pelo hot-plug do `useMidiInput`; teste do fallback em `midiPractice.spec.ts` (Task 3).
4. **Login com uma trilha pré-selecionada que não existe mais (chave inválida no `sessionStorage`)**: ignora sem erro. Teste em `pendingTrail.spec.ts` (Task 5).
5. **`prefers-reduced-motion`**: nenhuma timeline infinita é criada. Teste em `loginMotion.spec.ts` (Task 6).

---

### Task 1: Instrumento e trilha `piano-essencial`

**Files:**
- Modify: `src/types/index.ts` (Instrument, DefaultTrailKey, INSTRUMENTS, `CardKind += 'midi'`, `MidiMode`, `MidiExerciseConfig`, `Exercise.midi`) — **já feito, sem commit**
- Modify: `src/lib/instrumentIcons.ts`, `src/lib/tunerPrefs.ts`, `src/lib/trailAi.ts`, `src/components/TrailAiPage.vue` (mapas por instrumento) — **já feito, sem commit**
- Modify: `src/data/trailTemplates.ts` (`PIANO_NODES` + entrada em `TRAIL_TEMPLATES`)
- Modify: `src/lib/trails.ts` (`DEFAULT_KEYS` sem piano; exportar `SEEDED_KEYS`)
- Modify: `src/components/TrailsPage.vue` (oferecer "Piano Essencial" com o selo "Novo" quando o usuário não tiver a trilha; botão "Adicionar" → `trails.add(createDefaultTrail('piano-essencial'))`)
- Test: `src/lib/trails.spec.ts`

**Interfaces:**
- Produces: `PIANO_NODES: RoadmapNode[]`, `TRAIL_TEMPLATES['piano-essencial']` (`{ name: 'Piano Essencial', instrument: 'piano', nodes }`) e `availableDefaultTrails(existing: Trail[]): DefaultTrailKey[]` em `src/lib/trails.ts` (chaves padrão ainda não presentes).

`PIANO_NODES`, com ids `pia-*` e um `media: [{ id, type: 'video', url: 'https://www.youtube.com/watch?v=<id>' }]` por card:

| Etapa (id / título) | Cards (vídeo → modo MIDI, passos) |
|---|---|
| `pia-aquecimento` / Aquecimento e rotina | BRO9aBbpi8I → sequence `C4 D4 E4 F4 G4 F4 E4 D4 C4`; e-NaDz913bs → free; wwm2RI8fBeQ → free |
| `pia-leitura` / Leitura de partitura | ftoXQsJtKPs → sequence `C4 G4 E4 A4 D4 F4 B4 C5` |
| `pia-tecnica` / Técnica diária | CiWU-6ACuS8 → free; ZLN6Zjyhku4 → sequence `C4 E4 G4 C5 G4 E4 C4`; JEzi8gX4eOg → sequence `C4 D4 E4 F4 G4 A4 B4 C5 B4 A4 G4 F4 E4 D4 C4`; NEKr4yNv_Cg → free |
| `pia-harmonia` / Harmonia e ouvido | H9e_1DTm-VQ → chord `[C4 E4 G4] [G3 B3 D4] [A3 C4 E4] [F3 A3 C4]` (I-V-vi-IV); djyz9Ga1e8w → chord, campo harmônico de Dó (`C E G`, `D F A`, `E G B`, `F A C`, `G B D`, `A C E`, `B D F` na oitava 4); fvwtclFZ7Uc → free |
| `pia-repertorio` / Repertório | jKasM3jYBa4, l9akXEh6hWE, SrWOUHqQ8Ws → free |

- [ ] Testes: `TRAIL_TEMPLATES['piano-essencial']` tem 5 etapas e 14 cards, todos `kind: 'midi'`; `migrateLegacy(null, [])` **não** inclui `piano-essencial`; `availableDefaultTrails([...3 padrão])` retorna `['piano-essencial']`; com piano presente, retorna `[]`.
- [ ] `npx vitest run src/lib/trails.spec.ts` → FAIL, implementar, depois PASS.
- [ ] `npx vue-tsc --build` sem erros.
- [ ] Commit `feat(piano): instrumento piano e trilha Piano Essencial`.

### Task 2: Conferência pura do exercício MIDI

**Files:**
- Create: `src/lib/midiExercise.ts`, `src/lib/midiExercise.spec.ts`

**Interfaces:**
- Produces:
  - `interface MidiProgress { step: number; done: boolean; last: 'hit' | 'miss' | null }`
  - `startMidi(cfg: MidiExerciseConfig): MidiProgress`
  - `pressMidi(cfg, p: MidiProgress, held: ReadonlySet<number>, note: number): MidiProgress` (`held` em números MIDI, já incluindo `note`)
  - `expectedNotes(cfg, p): number[]` (para acender no piano na tela)

- [ ] Testes:
  - sequence: a nota certa avança e marca `last: 'hit'`; a errada mantém o passo e marca `'miss'`; a última nota leva a `done: true`.
  - chord: tocar `C4` e depois `E4` sem `G4` não avança; com `C4 E4 G4` pressionadas juntas, avança; `C4 E4 G4 C5` também avança.
  - free: nunca chega a `done` e `last` fica `null`.
  - A comparação é feita por número MIDI, então `noteToMidi('C4') === 60`.
- [ ] Rodar → FAIL, implementar, depois PASS. Commit `feat(midi): conferência de sequência e acordes`.

### Task 3: `MidiPracticeModule.vue` e integração no card

**Files:**
- Create: `src/components/MidiPracticeModule.vue`, `src/components/PianoKeyboard.vue` (de C3 a C6; props `held: number[]`, `expected: number[]`; emite `press(midi)` e `release(midi)`; touch e mouse)
- Create: `src/lib/midiPractice.ts` + `.spec.ts` (`inputMode(supported: boolean, status: MidiStatus): 'midi' | 'screen'` e `FALLBACK_MSG`)
- Modify: `src/components/stage/CardDetail.vue` (`isMidi`; renderizar `<MidiPracticeModule>` junto com o vídeo, ao lado do `IntervalTrainerModule`)
- Modify: `src/components/stage/CardForm.vue` (opção "Teclado (MIDI)" no seletor de tipo; os passos não são editáveis, conforme Q11)

**Interfaces:**
- Consumes: `useMidiInput`, `useSoundInstrument()` (toca as notas pressionadas e o botão "Ouvir exemplo"), Task 2.
- Microfone: botão "Usar microfone", que usa `usePitchTracker` para gerar `press` da nota detectada. Só em sequence/free.

- [ ] Testes de `inputMode`: sem suporte → `'screen'`; `denied` → `'screen'`; `connected` → `'midi'`.
- [ ] Concluir o exercício (`done`) chama `routine` para marcar o card como concluído, igual ao `IntervalTrainerModule`.
- [ ] Verificação manual: `npm run dev`, abrir um card de piano; os toques no piano da tela acendem as teclas, o erro pisca em vermelho e o acerto avança.
- [ ] Commit `feat(midi): card de teclado com MIDI, piano na tela e microfone`.

### Task 4: E2E do card de piano

**Files:** Create `e2e/piano-midi.spec.ts` (usa `fixtures.ts`)
- [ ] Adicionar a trilha Piano pela TrailsPage, abrir "Aquecimento", tocar `C4…C4` no piano da tela e conferir que o card fica concluído.
- [ ] `npx playwright test e2e/piano-midi.spec.ts` → PASS. Commit.

### Task 5: Vitrine de trilhas no login e pré-seleção

**Files:**
- Create: `src/lib/pendingTrail.ts` + `.spec.ts`: `setPendingTrail(key: DefaultTrailKey)`, `takePendingTrail(): DefaultTrailKey | null` (lê, valida contra `TRAIL_TEMPLATES` e apaga)
- Create: `src/components/login/TrailShowcaseCard.vue` (ícone, nome, instrumento, contagem de etapas e cards, as 3 primeiras etapas e o selo "Novo" no piano)
- Modify: `src/components/LoginScreen.vue` (troca a lista fixa `sections` pelos 4 templates; clicar num card → `setPendingTrail` + destaque visual; o CTA continua "Entrar com Google")
- Modify: `src/stores/trails.ts` (`syncFromCloud` no final: `takePendingTrail()`; se a trilha faltar, `add(createDefaultTrail(key))`; depois `setInstrument` e `activate`)

- [ ] Testes: chave válida é devolvida uma única vez; chave inválida → `null`, sem lançar erro.
- [ ] Commit `feat(login): vitrine com todas as trilhas e pré-seleção`.

### Task 6: Animação do login

**Files:**
- Create: `src/lib/loginMotion.ts` + `.spec.ts`: `motionLevel(reduced: boolean, hidden: boolean): 'full' | 'minimal' | 'paused'`
- Create: `src/components/login/LoginStage.vue` (fundo: partículas e notas em canvas ou SVG, teclado decorativo com loop C-E-G-C acendendo, anel de pulso a 72 BPM e botão 🔊 que liga o som do loop pelo `useSoundInstrument`)
- Modify: `LoginScreen.vue` (entrada com GSAP: título → lead → cards com `stagger: 0.08` e `y: 24`; tilt de até 6° no hover dos cards em desktop)

- [ ] Testes: `motionLevel(true, false) === 'minimal'`; `motionLevel(false, true) === 'paused'`.
- [ ] Limpar timelines e listeners no `onUnmounted`.
- [ ] Verificação manual: 375px e 1280px; ativar reduced-motion no DevTools; trocar de aba e voltar.
- [ ] Commit `feat(login): palco animado com teclado e partículas`.

### Task 7: v4.0.0

**Files:** `package.json` (`version` e `minAppVersion` em `4.0.0`), `src/data/releaseNotes.ts` (entrada `4.0.0` com a data do dia e itens `feat`: "Nova trilha Piano Essencial com 14 aulas", "Conecte seu teclado MIDI e receba correção nota a nota", "Nova tela de entrada com todas as trilhas")
- [ ] Documentação (regra pré-commit do CLAUDE.md): atualizar `context/26-trilhas-e-instrumentos.md` (piano, oferta "Novo"), `context/03-types.md` (`MidiExerciseConfig`), `context/19-recent-updates.md`, `GEMINI.md` (instrumentos, card MIDI, login) e o resumo do `CLAUDE.md` ("Canto, Violão, Teoria e Piano"). Criar `context/28-teclado-midi.md` e adicionar no roteador do `CLAUDE.md`.
- [ ] `npm run lint && npm run type-check && npm run test:unit && npm run build` → tudo verde.
- [ ] Commit `feat!: v4.0.0 trilha de piano com MIDI`.
