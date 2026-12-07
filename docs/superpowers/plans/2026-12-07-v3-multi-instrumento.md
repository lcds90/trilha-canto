# v3.0.0 Multi-instrumento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar a Trilha de Prática de Canto em "Trilha de Aprendizado Musical": várias trilhas por instrumento (Canto/Violão/Teoria), ofensiva global, criação manual e por IA, treino de intervalos e afinador de violão.

**Architecture:** Trilhas viram documentos em `users/{uid}/trails/{id}`. Um store `trails` é dono da lista, da trilha ativa e da migração. O `routine` store passa a ser uma "visão" da trilha ativa (mesma API para Player/Stage), e persiste via `trails`. Lógica pura (templates, clonagem, migração, chaves de histórico, intervalos, normalização da IA) fica em `src/lib/*` testável com Vitest.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Pinia, TypeScript ~6.0, Firebase (Auth, Firestore, AI Logic com `gemini-3.5-flash-lite`), Tone.js, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-v3-multi-instrumento-design.md` (leia junto; layout em https://claude.ai/artifact/2NBbDq8KTF956aKvtPB8Kr, sem a tela Comunidade e sem a opção "Pública").

## Global Constraints

- Nome completo "Trilha de Aprendizado Musical"; nome curto "Trilha Musical".
- Instrumentos: `'canto' | 'violao' | 'teoria'`. Rótulos: "Canto", "Violão", "Teoria musical".
- Trilhas padrão: `defaultKey` `'canto-essencial'` ("Canto Essencial"), `'violao-essencial'` ("Violão Essencial"), `'teoria-musical'` ("Teoria Musical"). Não podem ser excluídas, só ocultadas; "Restaurar padrão" sobrescreve `nodes` com o template (confirmação + `UndoToast`). Sem auto-update de template.
- Sem comunidade: nenhuma UI de "Pública"/"Comunidade".
- IA: Spark 1500 req/dia, 10 req/min (`aiUsage`). Ação de IA bloqueada com ≥90% do dia ou minuto cheio, com hint de motivo e quando volta. Cota visível sempre ao lado de ações de IA. Caller verifica `canCall` e chama `recordCall()` antes de cada chamada (contrato de `src/lib/ai.ts`).
- Necessidade enviada à IA: máximo 500 caracteres.
- Intervalos: rodada de 10 perguntas; concluído com ≥70% de acerto; começa com 2ªM, 3ªM, 5ªJ, 8ªJ ascendentes.
- Afinador violão: E2 A2 D3 G3 B3 E4.
- Atalho `I` abre o seletor de instrumento.
- `minAppVersion` = `3.0.0`; `version` = `3.0.0` (BREAKING, commit `feat!:`).
- UI 100% HTML/CSS/SVG nativo, paleta de `context/18-design-system.md` (amarelo ativo `#ffe500`, verde `#22c55e`, roxo IA `#8b5cf6`). Sem libs de UI.
- Áudio: `dispose()`/`stopAllAudio()`, `track.stop()`, `cancelAnimationFrame` em `onUnmounted`.
- Não remover comentários existentes não relacionados.
- A migração nunca apaga o campo `routine` antigo de `users/{uid}`.

## Review Focus

1. **Usuário com rotina antiga que loga pela primeira vez na 3.0.0 em dois aparelhos ao mesmo tempo** → só uma "Canto Essencial" existe (id determinístico `canto-essencial`, `setDoc` idempotente). Teste na Task 2.
2. **Histórico antigo (`cards` com chaves sem `/`)** → calendário mostra os cards sob "Canto Essencial" e `currentStreak`/`longestStreak` iguais aos de antes. Teste na Task 4.
3. **IA devolve JSON inválido, vazio ou com campos extras/etapas demais** → prévia mostra erro amigável e não salva nada; normalizador corta em 12 etapas × 8 cards. Teste na Task 7.
4. **Cota esgota durante a prévia (usuário clica "Gerar de novo" no limite)** → botão desabilitado com hint; nenhuma chamada feita. Teste na Task 7.
5. **Usuário oculta todas as trilhas do instrumento ativo** → seletor leva a "Minhas trilhas" e o Player não quebra com trilha `null`. Teste na Task 2.

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/types/index.ts` (mod) | `Instrument`, `Trail`, `TrailOrigin`, `DefaultTrailKey`, `CardKind` ganha `'intervals'`, `Exercise.intervals?`, `DayRecord.instruments?` |
| `src/data/trailTemplates.ts` (novo) | `DEFAULT_NODES` do canto movido para cá + templates de violão e teoria |
| `src/lib/trails.ts` (novo, puro) | criar/clonar/migrar trilhas, escolher ativa |
| `src/stores/trails.ts` (novo) | lista, ativa, persistência local+Firestore, CRUD, migração |
| `src/stores/routine.ts` (mod) | `nodes` = nós da trilha ativa; salva via `trails` |
| `src/lib/historyKeys.ts` (novo, puro) | chave `trailId/nodeId`, leitura de legado, agrupamento por trilha |
| `src/stores/streak.ts` (mod) | grava `instruments`, `earStats` |
| `src/components/stage/InstrumentPicker.vue` (novo) | seletor no header |
| `src/components/TrailsPage.vue` (novo) | "Minhas trilhas" (FullPage) com filtros e menu ⋯ |
| `src/components/TrailCreatePage.vue` (novo) | criar do zero (nome+instrumento → modo edição) |
| `src/lib/trailAi.ts` (novo) | prompt, schema, `normalizeGeneratedTrail`, `fillVideos` |
| `src/components/TrailAiPage.vue` (novo) | tela "Criar com IA" + prévia |
| `src/components/AiQuotaHint.vue` (novo) | cota visível + motivo do bloqueio |
| `src/lib/intervals.ts` (novo, puro) | catálogo de intervalos, sorteio, desbloqueio, pontuação |
| `src/components/IntervalTrainerModule.vue` (novo) | card de treino de intervalos |
| `src/lib/guitarTuning.ts` (novo, puro) | cordas e corda mais próxima |
| `src/components/tuner/FreeTuner.vue`, `src/lib/tunerPrefs.ts` (mod) | modos violão/cromático |
| `src/composables/useInstrument.ts` → `useSoundInstrument.ts` (rename) | evitar colisão de nome |
| `firestore.rules`, `vite.config.ts`, `index.html` (mod) | regras, nome, minAppVersion |

---

### Task 1: Tipos, templates e lógica pura de trilhas

**Files:**
- Modify: `src/types/index.ts`
- Create: `src/data/trailTemplates.ts` (mover `DEFAULT_NODES` de `src/stores/routine.ts:78`; `routine.ts` passa a importar de lá)
- Create: `src/lib/trails.ts`
- Test: `src/lib/trails.spec.ts`

**Interfaces:**
- Produces (types):
  ```ts
  export type Instrument = 'canto' | 'violao' | 'teoria'
  export type TrailOrigin = 'default' | 'manual' | 'ai'
  export type DefaultTrailKey = 'canto-essencial' | 'violao-essencial' | 'teoria-musical'
  export interface Trail {
    id: string; name: string; instrument: Instrument; origin: TrailOrigin
    defaultKey?: DefaultTrailKey; hidden: boolean; nodes: RoadmapNode[]
    createdAt: number; updatedAt: number; aiPrompt?: string
  }
  export const INSTRUMENTS: readonly { id: Instrument; label: string }[]
  ```
- Produces (`src/data/trailTemplates.ts`): `CANTO_NODES: RoadmapNode[]`, `VIOLAO_NODES`, `TEORIA_NODES`, `TRAIL_TEMPLATES: Record<DefaultTrailKey, { name: string; instrument: Instrument; nodes: RoadmapNode[] }>`.
- Produces (`src/lib/trails.ts`):
  - `createDefaultTrail(key: DefaultTrailKey, now?: number): Trail` — `id === key`, `origin 'default'`, nodes clonados.
  - `createTrail(input: { name: string; instrument: Instrument; origin: 'manual'|'ai'; nodes?: RoadmapNode[]; aiPrompt?: string }, now?: number): Trail` — id `trail-${now}-${rand}`.
  - `cloneTrail(t: Trail, now?: number): Trail` — novo id, `origin 'manual'`, sem `defaultKey`, nome `"<nome> (cópia)"`, **todos os ids de nó/exercício/mídia/timestamp regenerados**, `completed=false`.
  - `restoreDefault(t: Trail): Trail` — exige `defaultKey`, troca `nodes` pelo template.
  - `migrateLegacy(legacyRoutine: RoadmapNode[] | null, existing: Trail[], now?: number): Trail[]` — retorna as trilhas **a criar**: `canto-essencial` (com `legacyRoutine` se houver, senão template), `violao-essencial`, `teoria-musical`, pulando ids já em `existing`.
  - `pickActiveTrail(trails: Trail[], instrument: Instrument, lastByInstrument: Partial<Record<Instrument,string>>): Trail | null` — a última usada visível, senão a primeira visível do instrumento, senão `null`.

Templates de violão (4 etapas: "Aquecimento de dedos", "Acordes", "Ritmo e batida", "Repertório") e teoria (4 etapas: "Fundamentos", "Intervalos de ouvido" com 1 card `kind:'intervals'`, "Acordes e campo harmônico", "Aplicar no instrumento"), com cards só com nome e instrução (vídeos curados depois). Cor `'#ffe500'`, `time: '+/- 10 min'`.

- [ ] **Step 1: Testes que falham** em `src/lib/trails.spec.ts`:
  - `createDefaultTrail('violao-essencial')` → `id 'violao-essencial'`, `instrument 'violao'`, `origin 'default'`, nodes deep-different do template (mutar não altera `TRAIL_TEMPLATES`).
  - `cloneTrail` → nenhum id de nó/exercício igual ao original; `defaultKey` undefined; todos `completed === false`.
  - `migrateLegacy(routine, [])` → 3 trilhas; a `canto-essencial` tem `nodes` deep-equal a `routine`.
  - `migrateLegacy(null, [cantoExistente])` → só violão e teoria.
  - `migrateLegacy(routine, todasAs3)` → `[]` (idempotente).
  - `pickActiveTrail` com a última usada oculta → primeira visível; tudo oculto → `null`.
  - `restoreDefault` em trilha sem `defaultKey` → lança erro.
- [ ] **Step 2:** `npx vitest run src/lib/trails.spec.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar tipos, templates e `src/lib/trails.ts`. Adicionar `'intervals'` a `CardKind` e `intervals?: { direction: 'asc'|'desc'|'harmonic'|'mixed' }` a `Exercise` agora (Task 8 usa).
- [ ] **Step 4:** `npx vitest run src/lib/trails.spec.ts src/stores/routine.spec.ts` → PASS; `npm run type-check` → sem erros.
- [ ] **Step 5:** Commit `feat(trilhas): tipos, templates e lógica pura de trilhas`.

---

### Task 2: Store `trails`, persistência e migração; `routine` como visão da trilha ativa

**Files:**
- Create: `src/stores/trails.ts`, `src/stores/trails.spec.ts`
- Modify: `src/stores/routine.ts`, `src/stores/auth.ts` (orquestrar `trails.syncFromCloud()` antes de `routine`), `firestore.rules`

**Interfaces:**
- Consumes: Task 1.
- Produces (`useTrailsStore`):
  - state: `trails: Ref<Trail[]>`, `activeInstrument: Ref<Instrument>`, `lastTrailByInstrument: Ref<Partial<Record<Instrument,string>>>`
  - getters: `activeTrail: ComputedRef<Trail | null>`, `visibleByInstrument(i: Instrument): Trail[]`
  - actions: `setInstrument(i: Instrument): void`, `activate(trailId: string): void`, `add(t: Trail): void`, `rename(id, name)`, `duplicate(id): Trail`, `hide(id, hidden: boolean)`, `remove(id): Trail` (lança se `origin==='default'`), `restore(id): RoadmapNode[]` (retorna os nós anteriores para o desfazer), `updateNodes(id, nodes: RoadmapNode[]): void`, `syncFromCloud(): Promise<void>`, `migrateLocal(): void`.
- Persistência local: `localStorage['trilha-musical-trails:v1']` (trilhas) e `['trilha-musical-active:v1']` (`{activeInstrument,lastTrailByInstrument}`). Nuvem: cada trilha em `users/{uid}/trails/{id}` (`setDoc` com debounce via `useDebouncedSave` por trilha); `activeInstrument`/`lastTrailByInstrument` com `merge` em `users/{uid}`.
- `syncFromCloud`: lê subcoleção; se vazia, `migrateLegacy(userDoc.routine ?? localTrail(canto)?.nodes ?? null, [])` e grava cada uma com `setDoc(doc(..., t.id), t)` (id determinístico → idempotente entre aparelhos). Firestore vence o local quando há dado remoto (regra atual). Reset diário (`lastActiveDate`) aplica-se a todas as trilhas.
- `routine` store: `nodes` passa a ser `computed` get/set sobre `trails.activeTrail?.nodes ?? []`; `saveToStorage()` chama `trails.updateNodes(activeId, nodes)`; remove `routine` de `setDoc` em `users/{uid}` (para de escrever o campo antigo, sem apagá-lo). `resetSectionToDefault` usa o template da trilha ativa (`TRAIL_TEMPLATES[defaultKey]`), no-op se não for padrão. API pública inalterada.
- Regras: `match /users/{uid}/trails/{trailId} { allow read, write: if request.auth.uid == uid; }`.

- [ ] **Step 1: Testes que falham** (`src/stores/trails.spec.ts`, mock de firebase no padrão de `routine.spec.ts`):
  - `migrateLocal()` com `localStorage` antigo da rotina → 3 trilhas, ativa = `canto-essencial`, `nodes` iguais à rotina antiga.
  - `syncFromCloud()` com subcoleção vazia e `users/{uid}.routine` presente → 3 `setDoc` com ids `canto-essencial`, `violao-essencial`, `teoria-musical`; segunda chamada com subcoleção já populada → 0 `setDoc` (Review Focus 1).
  - `setInstrument('violao')` → `activeTrail.id === 'violao-essencial'`; depois `activate(minhaViolao)` + `setInstrument('canto')` + `setInstrument('violao')` → volta `minhaViolao`.
  - `hide` de todas as trilhas de violão + `setInstrument('violao')` → `activeTrail === null`, e `useRoutineStore().nodes` é `[]` sem lançar (Review Focus 5).
  - `remove('canto-essencial')` → lança; `remove` de trilha manual → some da lista e retorna a trilha (para desfazer).
  - `restore` → `nodes` iguais ao template e retorna os anteriores.
- [ ] **Step 2:** `npx vitest run src/stores/trails.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar store, adaptar `routine.ts` e `auth.ts`, regras.
- [ ] **Step 4:** `npx vitest run` (toda a suíte) → PASS; `npm run type-check` → OK.
- [ ] **Step 5:** Commit `feat(trilhas): store de trilhas com migração da rotina`.

---

### Task 3: Renomear app, versão mínima e `useSoundInstrument`

**Files:**
- Modify: `vite.config.ts` (manifest `name`/`short_name`, `minAppVersion: '3.0.0'`), `index.html` (`<title>`, `apple-mobile-web-app-title`), `AppLogo.vue`, `LoginScreen.vue`, `AppSplash.vue` (textos visíveis), `StageMap.vue` (rótulo "SUA TRILHA" → `trails.activeTrail?.name`)
- Rename: `src/composables/useInstrument.ts` → `useSoundInstrument.ts` e `.spec.ts`, atualizando imports.

- [ ] **Step 1:** Ajustar `src/lib/version.spec.ts`/teste existente que lê o manifest, se houver, para esperar os novos nomes; rodar → FAIL.
- [ ] **Step 2:** Aplicar as mudanças; `grep -rn "Trilha Canto\|Prática de Canto" src index.html vite.config.ts` → só ocorrências históricas (`releaseNotes.ts`).
- [ ] **Step 3:** `npm run type-check && npx vitest run` → PASS.
- [ ] **Step 4:** Commit `feat!: renomeia para Trilha de Aprendizado Musical`.

---

### Task 4: Histórico por trilha e ofensiva global

**Files:**
- Create: `src/lib/historyKeys.ts`, `src/lib/historyKeys.spec.ts`
- Modify: `src/types/index.ts` (`DayRecord.instruments?: Instrument[]`), `src/stores/streak.ts` (`recordPractice`/`syncToday` aceitam `instruments`, mescla união no dia), `src/App.vue` (chamada de `syncToday` passa a montar cards de **todas** as trilhas com algo concluído hoje e os instrumentos)

**Interfaces:**
- `cardKey(trailId: string, nodeId: string): string` → `"${trailId}/${nodeId}"`
- `parseCardKey(key: string): { trailId: string; nodeId: string }` — chave sem `/` → `{ trailId: 'canto-essencial', nodeId: key }`.
- `groupCardsByTrail(cards: DayCards): Record<string, Record<string, string[]>>`
- `buildTodayCards(trails: Trail[]): { cards: DayCards; instruments: Instrument[]; completedNodes: string[] }` — `completedNodes` também em `trailId/nodeId`.
- Fórmula de `currentStreak`/`longestStreak` **não muda** (dias presentes no histórico).

- [ ] **Step 1: Testes que falham:**
  - `parseCardKey('respiracao')` → `{trailId:'canto-essencial', nodeId:'respiracao'}`.
  - `groupCardsByTrail({respiracao:['A'], 'violao-essencial/acordes':['B']})` → `{ 'canto-essencial': {respiracao:['A']}, 'violao-essencial': {acordes:['B']} }`.
  - `buildTodayCards` com 1 card concluído no violão e 0 no canto → `instruments ['violao']`.
  - Em `streak.spec.ts`: histórico legado fixo → `currentStreak`/`longestStreak` iguais aos valores antes da mudança; `syncToday` duas vezes no mesmo dia com instrumentos diferentes → `instruments` é a união (Review Focus 2).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run src/lib/historyKeys.spec.ts src/stores/streak.spec.ts` → PASS.
- [ ] **Step 5:** Commit `feat(ofensiva): histórico por trilha e instrumentos do dia`.

---

### Task 5: Seletor de instrumento no header + atalho `I`

**Files:**
- Create: `src/components/stage/InstrumentPicker.vue`
- Modify: `src/components/stage/AppHeader.vue` (botão com ícone do instrumento ativo colado ao avatar; contador "x/y" = trilha ativa), `src/App.vue` (atalho global `I`, respeitando `useKeyboardCapture` como os atalhos atuais)
- Test: `e2e/vue.spec.ts`

**Interfaces:** Consumes `useTrailsStore().setInstrument`, `activeInstrument`, `visibleByInstrument`, `INSTRUMENTS`.

Comportamento: popover (desktop) / bottom sheet (mobile) seguindo o artboard "Seletor de instrumento". Cada opção mostra o nome da trilha que será ativada. Setas navegam, Enter escolhe, Esc fecha. Instrumento sem trilha visível → fecha e abre `TrailsPage` filtrada por ele. Ícones SVG inline (microfone, violão, nota musical).

- [ ] **Step 1:** Teste e2e que falha: pressionar `i`, `ArrowDown`, `Enter` → header mostra "Violão" e o título do mapa é "Violão Essencial".
- [ ] **Step 2:** `npm run test:e2e -- -g "instrumento"` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(header): seletor de instrumento`.

---

### Task 6: "Minhas trilhas" e "Criar do zero"

**Files:**
- Create: `src/components/TrailsPage.vue`, `src/components/TrailCreatePage.vue`
- Modify: `src/components/stage/AppHeader.vue` ou o menu do avatar (entrada "Minhas trilhas"), `src/router/index.ts` se as FullPages forem rotas (seguir o padrão do `CuratorPanel`)
- Test: `e2e/vue.spec.ts`

Seguir os artboards "Minhas trilhas" e "Criar do zero", **sem** a aba Comunidade e sem badge "Pública". Filtros por instrumento (chips), selo "Padrão"/"Criada com IA"/"Criada por você", progresso do dia, "Ativar". Menu ⋯: Renomear, Duplicar, Ocultar/Mostrar (padrão), Restaurar padrão (padrão; confirmação + `UndoToast` com `restore()` retorno), Excluir (próprias; `UndoToast` reinsere via `add`). Toggle "Mostrar ocultas". "Criar do zero": nome + instrumento → `createTrail({origin:'manual', nodes: [1 nó vazio]})` → ativa e abre o modo de edição atual.

- [ ] **Step 1:** Testes e2e que falham: criar trilha "Repertório MPB" de violão → aparece ativa no mapa; excluir → "Desfazer" a restaura; Canto Essencial não oferece "Excluir".
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar → PASS; `npm run lint` limpo.
- [ ] **Step 5:** Commit `feat(trilhas): página Minhas trilhas e criar do zero`.

---

### Task 7: Criar trilha com IA + cota visível

**Files:**
- Create: `src/lib/trailAi.ts`, `src/lib/trailAi.spec.ts`, `src/components/TrailAiPage.vue`, `src/components/AiQuotaHint.vue`
- Modify: `src/stores/aiUsage.ts` (+ `isNearLimit`, `blockReason`, `resetsInMs`), `src/stores/aiUsage` spec se existir (criar `aiUsage.spec.ts`), `src/components/ExerciseModal.vue` (usar `AiQuotaHint` no botão de análise existente)

**Interfaces:**
- `aiUsage`: `NEAR_LIMIT_PERCENT = 90`; `isNearLimit: ComputedRef<boolean>` (`usagePercent >= 90` ou minuto cheio); `blockReason: ComputedRef<null | 'daily' | 'minute'>`; `resetsInMs: ComputedRef<number>` (até meia-noite local ou até o timestamp mais antigo do minuto sair). Ações de IA usam `!isNearLimit` (não só `canCall`).
- `AiQuotaHint.vue`: props `{ cost?: number }` (default 1). Mostra "N de 1500 hoje"; quando bloqueado, texto: diário → "Limite diário de IA quase no fim para evitar cobrança. Volta amanhã."; minuto → "Muitas chamadas seguidas. Tente em Xs.". Expõe slot/estado `disabled` para o botão pai e `title`/tooltip.
- `trailAi.ts`:
  - `MAX_NEED_CHARS = 500`, `MAX_STAGES = 12`, `MAX_CARDS = 8`.
  - `buildTrailPrompt(input: { focus: Instrument; need: string; level: 'iniciante'|'intermediario'|'avancado'; minutesPerDay: 10|20|30 }): string` (em pt-BR, pede JSON).
  - `TRAIL_RESPONSE_SCHEMA` (Schema do Firebase AI Logic, `responseMimeType: 'application/json'`): `{ name, stages: [{ title, minutes, cards: [{ name, instruction, videoQuery?, kind: 'video'|'intervals' }] }] }`.
  - `normalizeGeneratedTrail(raw: unknown): { name: string; nodes: RoadmapNode[] } | null` — `null` para inválido/vazio; corta excessos; ids novos; `cadence` ausente.
  - `generateTrail(input): Promise<unknown>` — chama `model.generateContent` (caller já fez `recordCall`).
  - `fillVideos(nodes: RoadmapNode[], search: (q: string) => Promise<MediaItem | null>): Promise<RoadmapNode[]>` — para cards `video` com `videoQuery`, usa a busca da biblioteca existente (`librarySearch`/`useVideoLibrary`); sem resultado → card sem mídia.
- `TrailAiPage.vue`: segue artboard "Criar com IA" com foco (instrumento ativo | Teoria), necessidade (contador `x/500`), chips de sugestão, nível, minutos, botão "Gerar trilha" (roxo), prévia com "Gerar de novo" e "Ajustar etapas manualmente", **sem** seção "Quem pode ver"; "Salvar e ativar" → `createTrail({origin:'ai', aiPrompt: need, ...})`.

- [ ] **Step 1: Testes que falham:**
  - `normalizeGeneratedTrail('lixo')`, `({})`, `({stages:[]})` → `null`.
  - 20 etapas × 15 cards → 12 × 8; ids únicos.
  - `buildTrailPrompt` com need de 800 chars → contém só os primeiros 500.
  - `fillVideos` com busca mockada retornando `null` → card sem `media`, sem lançar.
  - `aiUsage`: 1350/1500 → `isNearLimit true`, `blockReason 'daily'`; 10 chamadas no minuto → `blockReason 'minute'` (Review Focus 4: no componente, botão `disabled` e `generateTrail` mock não chamado).
- [ ] **Step 2:** `npx vitest run src/lib/trailAi.spec.ts src/stores/aiUsage.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar; ligar entrada "Criar com IA" na `TrailsPage`.
- [ ] **Step 4:** Rodar → PASS; `npm run type-check` OK.
- [ ] **Step 5:** Commit `feat(ia): criar trilha com IA e cota sempre visível`.

---

### Task 8: Card de treino de intervalos

**Files:**
- Create: `src/lib/intervals.ts`, `src/lib/intervals.spec.ts`, `src/components/IntervalTrainerModule.vue`
- Modify: `src/components/stage/CardDetail.vue` e `CardForm.vue` (novo tipo "Treino de intervalos" disponível em qualquer trilha), `src/stores/streak.ts` (`earStats` em `users/{uid}`, mesmo padrão de flush/merge de `tunerStats`)

**Interfaces:**
- `INTERVALS: readonly { id: string; semitones: number; label: string; short: string }[]` — 2m,2M,3m,3M,4J,4A/5d,5J,6m,6M,7m,7M,8J.
- `STARTER_SET = ['2M','3M','5J','8J']`.
- `interface EarProgress { unlocked: string[]; directions: ('asc'|'desc'|'harmonic')[]; stats: Record<string,{h:number;m:number}> }`; `DEFAULT_EAR_PROGRESS` (starter set, `['asc']`).
- `makeQuestion(p: EarProgress, rng?: () => number, rootRange?: [string,string]): { root: string; target: string; intervalId: string; direction: 'asc'|'desc'|'harmonic'; options: string[] }` — options = intervalos desbloqueados (máx 6, incluindo o correto).
- `scoreRound(answers: boolean[]): { correct: number; percent: number; passed: boolean }` — `passed = percent >= 70`, rodada = 10.
- `nextProgress(p: EarProgress, roundResults: { intervalId: string; hit: boolean }[]): EarProgress` — após rodada ≥85%, desbloqueia o próximo intervalo de `INTERVALS` ainda bloqueado; após todos os ascendentes, adiciona `'desc'`, depois `'harmonic'`.
- Componente: toca via `useAudioSynthesizer` (timbre piano), botão "Ouvir de novo", botões de resposta com animação de acerto (verde) e erro (shake), barra de 10 passos, tela final com % e "Refazer". `passed` → `toggleExercise(nodeId, exId, true)`. Limpeza de áudio em `onUnmounted`.

- [ ] **Step 1: Testes que falham:** `scoreRound` com 7/10 → `passed true`, 6/10 → `false`; `makeQuestion` com rng fixo → intervalo ∈ unlocked e `options` contém o correto sem duplicatas; `nextProgress` após 9/10 desbloqueia `'4J'` (próximo não desbloqueado na ordem de `INTERVALS`); com tudo asc desbloqueado → `directions` inclui `'desc'`.
- [ ] **Step 2:** `npx vitest run src/lib/intervals.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar lib, componente e integração.
- [ ] **Step 4:** Rodar → PASS; teste e2e: abrir card de intervalos da Teoria Musical, responder 10 → tela final aparece.
- [ ] **Step 5:** Commit `feat(teoria): treino de intervalos de ouvido`.

---

### Task 9: Afinador violão/cromático e módulos vocais só no Canto

**Files:**
- Create: `src/lib/guitarTuning.ts`, `src/lib/guitarTuning.spec.ts`
- Modify: `src/lib/tunerPrefs.ts` (+ `tuning: 'voz' | 'violao' | 'cromatico'`, migração de prefs antigas → `'voz'`), `src/components/tuner/FreeTuner.vue`, `src/views/TunerFullscreen.vue`, `CardForm.vue` (respiração/vocalize só se `activeTrail.instrument === 'canto'`)

**Interfaces:**
- `GUITAR_STRINGS = ['E2','A2','D3','G3','B3','E4'] as const`
- `nearestString(freq: number): { note: string; cents: number }`
- `nearestChromatic(freq: number): { note: string; cents: number }`
- Padrão de `tuning` ao abrir: `'voz'` se instrumento ativo é canto, senão `'cromatico'`; escolha manual persiste em prefs.

- [ ] **Step 1: Testes que falham:** `nearestString(110)` → `A2`, cents≈0; `nearestString(84)` → `E2`; `nearestChromatic(440)` → `A4`; `loadTunerPrefs` com JSON antigo → `tuning 'voz'`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar (no modo violão, mostrar 6 cordas destacando a mais próxima; sem `VoicePartPicker`).
- [ ] **Step 4:** `npx vitest run src/lib/guitarTuning.spec.ts src/lib/tunerPrefs.spec.ts` → PASS.
- [ ] **Step 5:** Commit `feat(afinador): modos violão e cromático`.

---

### Task 10: Calendário da ofensiva com instrumentos

**Files:**
- Modify: `src/components/StreakHistoryModal.vue`, `src/data/streakPhrases.ts` (frases neutras de instrumento, ex. "praticar canto" → "praticar música")
- Test: `src/data/streakPhrases.spec.ts`, e2e

Comportamento: cada dia mostra até 3 ícones dos `instruments` (dias legados sem `instruments` mas com registro → ícone de canto). Detalhe do dia: cards agrupados por trilha via `groupCardsByTrail`, cabeçalho = nome atual da trilha (ou "Trilha removida").

- [ ] **Step 1:** Teste que falha: nenhuma frase em `streakPhrases` contém "canto" como atividade exclusiva (ajustar asserção ao formato do arquivo).
- [ ] **Step 2:** Rodar → FAIL; implementar; rodar → PASS.
- [ ] **Step 3:** Commit `feat(ofensiva): instrumentos no calendário`.

---

### Task 11: Release 3.0.0 e documentação

**Files:** `package.json`/`package-lock.json` (`npm version 3.0.0 --no-git-tag-version`), `src/data/releaseNotes.ts` (entrada `3.0.0`, data do release, itens em linguagem de usuário: novo nome, instrumentos, várias trilhas, criar com IA, treino de intervalos, afinador de violão, ofensiva vale para tudo), `GEMINI.md`, `context/01,03,06,11,13,14,18,19,22,24-*.md` afetados, novo `context/26-trilhas-e-instrumentos.md`, `context/27-treino-intervalos.md`, `CLAUDE.md` (roteamento dos novos contextos e atalho `I`).

- [ ] **Step 1:** `npx vitest run src/data/releaseNotes.spec.ts` → PASS.
- [ ] **Step 2:** `npm run build && npx vitest run && npm run test:e2e && npm run lint` → tudo verde.
- [ ] **Step 3:** Commit `feat!: v3.0.0 Trilha de Aprendizado Musical` com `BREAKING CHANGE: dados de rotina migram para users/{uid}/trails; minAppVersion 3.0.0`.
