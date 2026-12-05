# Modos Tela Cheia (Afinador e Metrônomo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar rotas `/afinador` e `/metronomo` em tela cheia, acessadas por ícones no header, com afinador multi-naipe, teclado na tela, entrada MIDI e som de piano (samples Salamander).

**Architecture:** Lógica pura em `src/lib/` (notas/naipes, parser MIDI, preferências) com testes Vitest; composables finos para Web MIDI e instrumento (Tone.PolySynth ou Tone.Sampler); duas views novas montadas por `App.vue` conforme `route.name`. O afinador do card (`VocalizePitchModule` + `useAudioSynthesizer`) **não é tocado** — os modos novos usam um composable de instrumento próprio, eliminando o risco de regressão no card (refina a decisão "generalizar áudio" do design; mesmo resultado visível, menos risco).

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Pinia, vue-router 5, Tone.js 15, pitchfinder (via `usePitchTracker`), Web MIDI API, vite-plugin-pwa/Workbox, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-modos-tela-cheia-design.md`

## Global Constraints

- UI 100% HTML/CSS/SVG nativo; tema escuro `#080816`, amarelo `#ffe500` ativo, verde `#22c55e` afinado. Sem frameworks de UI.
- Mobile-first: estilos base para mobile, crescer com `@media (min-width: …)`.
- Limpeza obrigatória em `onUnmounted`: parar `MediaStreamTrack`, cancelar rAF, `dispose()` dos synths/sampler próprios. **Nunca** fechar o contexto global do Tone.
- Card de lição sem mudança visível (barítono G2–E4, sem teclado/MIDI).
- Naipes e faixas: baixo E2–E4, barítono G2–E4, tenor C3–C5, contralto F3–F5, mezzo A3–A5, soprano C4–C6.
- Piano: samples em `public/audio/piano/`, cache em runtime (CacheFirst), fora do precache.
- MIDI/teclado: sustenta enquanto pressionado; polifônico; última note-on vira alvo; notas fora da faixa tocam e viram alvo.
- Microfone continua medindo enquanto a nota soa; dica "Use fone de ouvido" visível no afinador.
- Pré-commit (CLAUDE.md): atualizar `context/` e `GEMINI.md`; `feat:` → bump minor via `npm version minor --no-git-tag-version` + entrada no topo de `src/data/releaseNotes.ts` (feito uma vez, na Task 7).
- Comentários em português, como no resto do código.

## Review Focus

1. Sem Web MIDI (Safari/Firefox) ou permissão MIDI negada → aviso discreto, resto do afinador funciona. (Task 2 testa `isMidiSupported()` falso; Task 5 mostra aviso.)
2. Dispositivo MIDI que manda note-on com velocity 0 como note-off → deve soltar a nota, não tocar. (Task 2.)
3. Trocar de rota com nota segurada / microfone ligado → silêncio e mic desligado. (Task 3 testa `releaseAll`; Task 5 chama no unmount.)
4. Piano escolhido offline antes do primeiro download → não trava; volta para Sintetizador com aviso. (Task 3 `load()` rejeita → Task 5 faz fallback.)
5. Valor inválido em `localStorage` (naipe/instrumento/modo) → cai nos padrões (barítono, synth, grade). (Task 4.)

---

### Task 1: Tabela de notas e naipes

**Files:**
- Create: `src/lib/notes.ts`
- Test: `src/lib/notes.spec.ts`

**Interfaces:**
- Produces:
  - `type NoteName = string` (notação científica com sustenido, ex. `'C#3'`)
  - `type VoicePart = 'baixo' | 'baritono' | 'tenor' | 'contralto' | 'mezzo' | 'soprano'`
  - `VOICE_PARTS: readonly { id: VoicePart; label: string; low: NoteName; high: NoteName }[]` (labels: Baixo, Barítono, Tenor, Contralto, Mezzo, Soprano)
  - `noteToMidi(note: NoteName): number`, `midiToNote(midi: number): NoteName`
  - `noteFrequency(note: NoteName): number` (A4=440, 2 casas)
  - `isBlackKey(note: NoteName): boolean`
  - `voiceRange(part: VoicePart, margin = 0): NoteName[]` — cromático de `low - margin` a `high + margin` semitons

- [ ] **Step 1: Testes que falham**

```ts
expect(noteToMidi('C4')).toBe(60); expect(noteToMidi('G2')).toBe(43)
expect(midiToNote(61)).toBe('C#4'); expect(midiToNote(noteToMidi('A#2'))).toBe('A#2')
expect(noteFrequency('A4')).toBe(440); expect(noteFrequency('C3')).toBe(130.81)
expect(isBlackKey('F#3')).toBe(true); expect(isBlackKey('E3')).toBe(false)
const bar = voiceRange('baritono'); expect(bar[0]).toBe('G2'); expect(bar.at(-1)).toBe('E4'); expect(bar).toHaveLength(22)
expect(voiceRange('soprano')[0]).toBe('C4'); expect(voiceRange('soprano').at(-1)).toBe('C6')
expect(voiceRange('tenor', 2)[0]).toBe('A#2')
expect(VOICE_PARTS.map(v => v.id)).toEqual(['baixo','baritono','tenor','contralto','mezzo','soprano'])
```

- [ ] **Step 2:** `npx vitest run src/lib/notes.spec.ts` → FAIL (módulo inexistente)
- [ ] **Step 3:** Implementar em `src/lib/notes.ts` (cálculo puro, sem Tone).
- [ ] **Step 4:** Rodar de novo → PASS
- [ ] **Step 5:** `git commit -m "feat(afinador): tabela cromática e faixas por naipe"`

---

### Task 2: Entrada MIDI

**Files:**
- Create: `src/lib/midi.ts`, `src/composables/useMidiInput.ts`
- Test: `src/lib/midi.spec.ts`

**Interfaces:**
- Consumes: `midiToNote` (Task 1)
- Produces:
  - `type MidiEvent = { type: 'on' | 'off'; note: NoteName; velocity: number }`
  - `parseMidiMessage(data: Uint8Array): MidiEvent | null` — status `0x9n` vel>0 → on; `0x9n` vel 0 ou `0x8n` → off; resto → null (qualquer canal)
  - `isMidiSupported(nav?: Navigator): boolean`
  - `useMidiInput(handlers: { onNoteOn(note: NoteName): void; onNoteOff(note: NoteName): void }): { supported: boolean; status: Ref<'idle'|'connected'|'no-devices'|'denied'|'unsupported'>; deviceNames: Ref<string[]>; connect(): Promise<void>; disconnect(): void }` — `requestMIDIAccess({ sysex:false })`, escuta todos os inputs e `onstatechange` (hot-plug); `disconnect` em `onUnmounted`.

- [ ] **Step 1: Testes que falham**

```ts
expect(parseMidiMessage(new Uint8Array([0x90, 60, 100]))).toEqual({ type: 'on', note: 'C4', velocity: 100 })
expect(parseMidiMessage(new Uint8Array([0x93, 43, 80]))?.note).toBe('G2') // canal 4
expect(parseMidiMessage(new Uint8Array([0x90, 60, 0]))).toEqual({ type: 'off', note: 'C4', velocity: 0 })
expect(parseMidiMessage(new Uint8Array([0x80, 60, 64]))?.type).toBe('off')
expect(parseMidiMessage(new Uint8Array([0xB0, 64, 127]))).toBeNull() // CC sustain ignorado
expect(parseMidiMessage(new Uint8Array([0xF8]))).toBeNull() // clock
expect(isMidiSupported({} as Navigator)).toBe(false)
```

- [ ] **Step 2:** `npx vitest run src/lib/midi.spec.ts` → FAIL
- [ ] **Step 3:** Implementar `midi.ts` e `useMidiInput.ts`.
- [ ] **Step 4:** → PASS; `npm run type-check` limpo
- [ ] **Step 5:** `git commit -m "feat(afinador): entrada MIDI via Web MIDI API"`

---

### Task 3: Instrumento (sintetizador ou piano) + samples

**Files:**
- Create: `scripts/fetch-piano-samples.sh`, `public/audio/piano/*.mp3`, `public/audio/piano/LICENSE.txt`, `src/lib/pianoSamples.ts`, `src/composables/useInstrument.ts`
- Modify: `vite.config.ts` (workbox `runtimeCaching`)
- Test: `src/lib/pianoSamples.spec.ts`, `src/composables/useInstrument.spec.ts`

**Interfaces:**
- Consumes: `NoteName` (Task 1)
- Produces:
  - `type InstrumentKind = 'synth' | 'piano'`
  - `PIANO_SAMPLE_NOTES: NoteName[]` — C, D#, F#, A de A1 até C7
  - `pianoSampleUrls(): Record<NoteName, string>` — chave `'D#3'` → valor `'Ds3.mp3'` (convenção Salamander)
  - `PIANO_BASE_URL = '/audio/piano/'`
  - `useInstrument(): { kind: Ref<InstrumentKind>; loading: Ref<boolean>; held: Ref<Set<NoteName>>; setKind(k): Promise<void>; noteOn(n): Promise<void>; noteOff(n): void; playNote(n, seconds = 1.2): Promise<void>; releaseAll(): void; dispose(): void }`
    - synth: `Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle8' }, envelope: { attack: .04, decay: .2, sustain: .65, release: .6 } })` (mesmo timbre do card)
    - piano: `Tone.Sampler({ urls: pianoSampleUrls(), baseUrl: PIANO_BASE_URL, release: 1 })`, criado sob demanda; `setKind('piano')` rejeita se `Tone.loaded()` falhar (sem rede e sem cache) e mantém `kind = 'synth'`
    - `Tone.start()` na primeira interação; `dispose()` descarta só os próprios nós.

- [ ] **Step 1:** Script `scripts/fetch-piano-samples.sh` baixa de `https://tonejs.github.io/audio/salamander/` os arquivos de `PIANO_SAMPLE_NOTES` para `public/audio/piano/`; grava `LICENSE.txt` (Salamander Grand Piano, Alexander Holm, CC-BY 3.0). Rodar; conferir ~24 arquivos e `du -sh public/audio/piano` (esperado < 3 MB).
- [ ] **Step 2: Testes que falham**

```ts
// pianoSamples.spec.ts
expect(PIANO_SAMPLE_NOTES[0]).toBe('A1'); expect(PIANO_SAMPLE_NOTES.at(-1)).toBe('C7')
expect(pianoSampleUrls()['D#3']).toBe('Ds3.mp3'); expect(pianoSampleUrls()['F#4']).toBe('Fs4.mp3')
// useInstrument.spec.ts — vi.mock('tone') com PolySynth/Sampler falsos registrando triggerAttack/Release
await inst.noteOn('C4'); await inst.noteOn('E4'); expect(inst.held.value).toEqual(new Set(['C4','E4']))
inst.noteOff('C4'); expect(fakeSynth.triggerRelease).toHaveBeenCalledWith('C4')
inst.releaseAll(); expect(inst.held.value.size).toBe(0); expect(fakeSynth.releaseAll).toHaveBeenCalled()
// Tone.loaded rejeita → setKind('piano') rejeita e kind continua 'synth'
```

- [ ] **Step 3:** `npx vitest run src/lib/pianoSamples.spec.ts src/composables/useInstrument.spec.ts` → FAIL
- [ ] **Step 4:** Implementar. Em `vite.config.ts` adicionar regra `urlPattern: ({ url }) => url.pathname.startsWith('/audio/piano/')`, `handler: 'CacheFirst'`, `cacheName: 'piano-samples'`, `expiration: { maxEntries: 40 }`; `globPatterns` não inclui `mp3` (conferir).
- [ ] **Step 5:** Testes → PASS; `npm run build` ok e `dist/sw.js` não lista `.mp3` no precache.
- [ ] **Step 6:** `git commit -m "feat(afinador): instrumento synth/piano com samples Salamander"`

---

### Task 4: Preferências do afinador

**Files:**
- Create: `src/lib/tunerPrefs.ts`
- Test: `src/lib/tunerPrefs.spec.ts`

**Interfaces:**
- Produces: `type NotePickerMode = 'grade' | 'teclado'`; `interface TunerPrefs { voice: VoicePart; instrument: InstrumentKind; picker: NotePickerMode }`; `DEFAULT_TUNER_PREFS = { voice: 'baritono', instrument: 'synth', picker: 'grade' }`; `loadTunerPrefs(storage = localStorage): TunerPrefs`; `saveTunerPrefs(p: TunerPrefs, storage = localStorage): void`. Chave: `'trilha-canto:tuner-prefs'`.

- [ ] **Step 1: Testes que falham** — round-trip salvar/carregar; JSON inválido → defaults; `voice: 'xyz'` → só esse campo vira `'baritono'`; storage que lança → defaults sem exceção.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS
- [ ] **Step 5:** `git commit -m "feat(afinador): preferências de naipe, som e modo"`

---

### Task 5: Tela cheia do afinador

**Files:**
- Create: `src/views/TunerFullscreen.vue`, `src/components/tuner/PianoKeyboard.vue`, `src/components/tuner/VoicePartPicker.vue`, `src/composables/useTunerTarget.ts`
- Test: `src/composables/useTunerTarget.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–4; `usePitchTracker({ targetFrequency })` (existente; usar `startListening/stopListening`, `centsOff`, `accuracyStatus`, `detectedNoteName`, `inTuneStreakPercent`).
- Produces:
  - `useTunerTarget(initial: NoteName): { target: Ref<NoteName>; targetFrequency: ComputedRef<number>; press(n: NoteName): void }` — `press` define alvo (última note-on vence, sem filtrar por faixa).
  - `PianoKeyboard` props `{ notes: NoteName[]; target: NoteName; held: Set<NoteName> }`, emits `noteOn(n)`, `noteOff(n)`; teclas por pointer events (`pointerdown` → on, `pointerup/pointerleave/pointercancel` → off, `setPointerCapture`), pretas sobrepostas; rola horizontalmente e centraliza o alvo ao montar.
  - `VoicePartPicker` `v-model: VoicePart`.

- [ ] **Step 1: Testes que falham (`useTunerTarget`)** — `press('C4'); press('E4')` → `target === 'E4'`, `targetFrequency === 329.63`; `press('C7')` (fora de qualquer naipe) → aceito.
- [ ] **Step 2:** FAIL → **Step 3:** implementar `useTunerTarget`.
- [ ] **Step 4:** Montar `TunerFullscreen.vue`:
  - Topo: botão voltar (`router.push('/')`), título "Afinador", `VoicePartPicker`, alternância Grade/Teclado, alternância Sintetizador/Piano (mostra "Carregando piano…"; falha → volta a synth e mostra "Piano indisponível offline").
  - Seletor: grade = `voiceRange(voice)` em botões (toque curto → `instrument.playNote` + `press`); teclado = `PianoKeyboard` com `voiceRange(voice, 3)`, ligado a `instrument.noteOn/noteOff` + `press`.
  - MIDI: botão "Conectar MIDI" → `useMidiInput({ onNoteOn: n => { instrument.noteOn(n); press(n) }, onNoteOff: instrument.noteOff })`; mostra status/dispositivos; `unsupported` → "Seu navegador não suporta MIDI (use Chrome ou Edge)".
  - Medidor: reaproveitar o visual de referência/cents/voz do `VocalizePitchModule` (copiar marcação/estilos, não importar o módulo); dica fixa "Use fone de ouvido para o afinador ouvir só a sua voz".
  - Prefs: carregar com `loadTunerPrefs`, `watch` salvando.
  - `onUnmounted`: `instrument.releaseAll(); instrument.dispose(); stopListening(); midi.disconnect()`.
- [ ] **Step 5:** `npx vitest run` → PASS; `npm run type-check` e `npm run lint` limpos.
- [ ] **Step 6:** `git commit -m "feat(afinador): tela cheia com naipes, teclado, MIDI e piano"`

---

### Task 6: Rotas, header e metrônomo em tela cheia

**Files:**
- Modify: `src/router/index.ts`, `src/App.vue:85-89`, `src/components/stage/AppHeader.vue`
- Create: `src/views/MetronomeFullscreen.vue`
- Test: `e2e/modos-tela-cheia.spec.ts`

**Interfaces:**
- Consumes: `TunerFullscreen` (Task 5); `useMetronomeStore` (existente).
- Produces: rotas nomeadas `'afinador'` (`/afinador`) e `'metronomo'` (`/metronomo`) antes do catch-all `'home'`.

- [ ] **Step 1:** Router: adicionar as duas rotas (componente lazy das views). `App.vue`: dentro de `.app-layout`, manter `AppHeader`; trocar `.app-body` por `TunerFullscreen` / `MetronomeFullscreen` quando `route.name` for `'afinador'` / `'metronomo'`; senão o layout atual. Atalhos globais do `StageView` não ficam ativos nessas telas (ele não monta).
- [ ] **Step 2:** `AppHeader`: dois botões-ícone (SVG diapasão e metrônomo) antes de "Mudo", `aria-label` "Afinador em tela cheia" / "Metrônomo em tela cheia", `router.push`; estado ativo amarelo na rota correspondente.
- [ ] **Step 3:** `MetronomeFullscreen.vue`: voltar, BPM grande com −/+ e TAP, play/pause, compasso, som, volume e timer — tudo via `useMetronomeStore` (reaproveitar `MetronomeWidget` para os ajustes). Não parar o metrônomo no unmount.
- [ ] **Step 4: E2E** — seguir o padrão de login/mocks de `e2e/vue.spec.ts`: clicar "Afinador em tela cheia" → URL `/afinador` e título "Afinador" visível; voltar do navegador → lições visíveis; idem metrônomo; abrir `/afinador` direto carrega.
- [ ] **Step 5:** `npm run test:e2e -- modos-tela-cheia` → PASS; `npm run build` ok.
- [ ] **Step 6:** `git commit -m "feat: rotas e atalhos no header para afinador e metrônomo em tela cheia"`

---

### Task 7: Documentação, versão e release notes

**Files:**
- Modify: `context/24-modulos-respiracao-e-afinacao.md`, `context/22-store-metronome.md`, `context/15-app-vue.md`, `context/23-pwa-e-responsividade.md`, `context/19-recent-updates.md`, `GEMINI.md`, `package.json`, `package-lock.json`, `src/data/releaseNotes.ts`

- [ ] **Step 1:** Atualizar os `context/` e o `GEMINI.md` (rotas novas, `src/views/`, `lib/notes|midi|pianoSamples|tunerPrefs`, `useInstrument`, `useMidiInput`, cache `piano-samples`, crédito CC-BY dos samples).
- [ ] **Step 2:** `npm version minor --no-git-tag-version`; nova entrada no topo de `RELEASE_NOTES` com a mesma versão, data `2026-12-05`, itens: "Afinador em tela cheia, com escolha do seu naipe de voz", "Toque as notas num teclado de piano na tela ou num teclado MIDI conectado", "Novo som de piano, além do sintetizador", "Metrônomo em tela cheia".
- [ ] **Step 3:** `npm run test:unit && npm run lint && npm run build` → tudo verde.
- [ ] **Step 4:** `git commit -m "docs: modos tela cheia no contexto, versão e novidades"`
