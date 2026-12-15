# Treino iniciado pelo usuário — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O usuário inicia e encerra cada treino; o app registra o tempo real e o que foi feito, no detalhe do horário e no evento do Google Agenda, que também leva um link para abrir a trilha.

**Architecture:** Cada treino é um `SessionRecord` com id próprio e `eventId` apontando para o evento da agenda. Regras puras ficam em `src/lib/training.ts`; o envio ao Firestore e ao Google passa por uma fila local (`outbox`) para nada se perder sem rede ou sem token. Os cards entram no treino por um único ponto: `routine.toggleExercise` / `repeatExercise`.

**Tech Stack:** Vue 3 (`<script setup lang="ts">`), Pinia, Vitest (happy-dom), Playwright, Google Calendar REST, Firestore.

**Spec:** `docs/superpowers/specs/2026-12-14-treino-iniciado-pelo-usuario-design.md`

## Global Constraints

- UI 100% HTML/CSS/SVG nativos, tokens do tema (`--accent`, `--ok`, `--surface-*`, `--line-2`); sem framework de UI.
- Textos em português, exatamente: "Iniciar treino", "Encerrar treino", "Ver o que marquei (n)", "Agora não", "Repetir exercício", "Desmarcar", "Registrar treino", "Corrigir treino", "Ainda estou treinando", "Feito", "Perdido".
- `MIN_TRAINING_MS = 60_000`; `FORGOTTEN_MS = 3 * 3600_000`.
- Nenhum escopo OAuth novo: escrita só na agenda "Trilha Musical".
- Texto que o usuário já tenha na descrição do evento nunca é apagado.
- Não remover comentários não relacionados.
- As Tasks 3 a 6 trocam o formato do treino aberto: `npm run type-check` do projeto inteiro só volta a passar ao fim da Task 6. Até lá, valem os testes de cada task.
- Antes de começar: o trabalho não commitado de `feat/etapas-editaveis` precisa estar commitado; criar `feat/treino-manual` a partir dele.

## Review Focus

- Sessão em andamento salva pela versão anterior (`trilha-musical-active-session:v1`) ao atualizar o app: o treino continua com o mesmo início. (Task 3)
- Treino que atravessa a meia-noite: fica no dia do início; fim "00:20" para início "23:40" é aceito. (Tasks 1 e 8)
- Token do Google vencido ou sem rede ao encerrar: o treino aparece no app na hora e o evento é atualizado depois, sem duplicar. (Task 4)
- Trocar de conta com itens na fila: nada da conta anterior é enviado para a nova. (Task 4)
- Evento do horário apagado direto no Google antes do envio: o treino ganha um evento próprio em vez de falhar para sempre. (Task 4)
- Link aberto sem login, ou com a preferência de instrumento da nuvem chegando depois: a trilha do link prevalece. (Task 11)
- Link de trilha que não existe mais: abre o Foco na trilha atual, sem erro. (Task 11)
- Descrição editada no site do Google (vira HTML): o bloco do app é substituído, não duplicado. (Task 1)

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/training.ts` (novo) | Regras puras: cards do registro, texto da descrição, escolha do horário, validação |
| `src/lib/outbox.ts` (novo) | Fila local por conta |
| `src/lib/trailLink.ts` (novo) | Endereço do link e trilha pedida por link |
| `src/lib/trainingSync.ts` (novo) | Esvazia a fila: Firestore e depois Google |
| `src/stores/sessions.ts` | Treino aberto, marcados pendentes, encerrar, registrar, corrigir, excluir |
| `src/composables/useSessionTracker.ts` | Só relógio: horário atual, próximo e treino esquecido |
| `src/components/training/TrainingPrompt.vue` (novo) | Iniciar, trocar de trilha, esquecido |
| `src/components/training/TrainingForm.vue` (novo) | Registrar e corrigir treino |
| `src/components/focus/SlotSuggestion.vue` | Excluído |

---

### Task 1: Regras puras do treino

**Files:**
- Create: `src/lib/training.ts`
- Test: `src/lib/training.spec.ts`
- Modify: `src/types/index.ts` (`SessionRecord`)

**Interfaces:**
- Produces:
  - `interface LoggedCard { nodeId: string; cardId: string; name: string; stage: string; times: number }` em `@/types`
  - `SessionRecord` ganha `eventId?: string | null` e `cards?: LoggedCard[]`
  - `MIN_TRAINING_MS`, `FORGOTTEN_MS`
  - `addCard(list: LoggedCard[], card: Omit<LoggedCard,'times'>): LoggedCard[]` (imutável, soma 1)
  - `undoCard(list, cardId: string): LoggedCard[]` (subtrai 1, remove em 0)
  - `removeCard(list, cardId: string): LoggedCard[]`
  - `eventIdOf(r: SessionRecord): string | null` — `r.eventId === undefined ? r.id : r.eventId` (registros antigos)
  - `pickSlot(events: AgendaEvent[], records: SessionRecord[], trailId: string, start: Date): AgendaEvent | null`
  - `appBlock(input: { trailName: string; link: string; training?: { realStart: number; realEnd: number; minutes: number; cards?: LoggedCard[] } }): string`
  - `withAppBlock(description: string | undefined, block: string | null): string` — troca tudo entre `— Trilha Musical —` e `— fim —`
  - `validateTimes(start: Date, end: Date, now: Date): string | null`

- [ ] **Step 1: Escrever os testes**

```ts
const card = { nodeId: 'n1', cardId: 'c1', name: 'Escala de Dó', stage: 'Aquecimento e rotina' }

it('addCard soma vezes; undoCard desfaz uma; no zero sai da lista', () => {
  const two = addCard(addCard([], card), card)
  expect(two).toEqual([{ ...card, times: 2 }])
  expect(undoCard(two, 'c1')).toEqual([{ ...card, times: 1 }])
  expect(undoCard(undoCard(two, 'c1'), 'c1')).toEqual([])
})

it('pickSlot: mesma trilha, mesmo dia local, ainda livre, o início mais próximo', () => {
  // horários piano às 09:00 e 17:00, canto às 17:30, um extra às 17:20; início 17:28
  expect(pickSlot(events, [], 'piano', at(17, 28))!.id).toBe('p17')
  expect(pickSlot(events, [done({ eventId: 'p17' })], 'piano', at(17, 28))!.id).toBe('p09')
  expect(pickSlot(events, [missed({ id: 'p17' })], 'piano', at(17, 28))!.id).toBe('p17')
  expect(pickSlot(events, [], 'violao', at(17, 28))).toBeNull()
})

const link = 'https://app.test/?trilha=t1'

it('appBlock: link sempre; treino por etapa, com ×n', () => {
  expect(appBlock({ trailName: 'Piano Essencial', link })).toBe(`— Trilha Musical —\nAbrir Piano Essencial: ${link}\n— fim —`)
  expect(appBlock({ trailName: 'Piano Essencial', link, training: { realStart: +at(17, 28), realEnd: +at(18, 20), minutes: 52, cards: [
    { ...card, times: 1 }, { nodeId: 'n1', cardId: 'c2', name: 'Aquecimento dos dedos', stage: 'Aquecimento e rotina', times: 2 },
  ] } })).toBe(`— Trilha Musical —\nAbrir Piano Essencial: ${link}\n17:28 – 18:20 · 52 min treinados\nAquecimento e rotina\n✓ Escala de Dó\n✓ Aquecimento dos dedos ×2\n— fim —`)
})

it('withAppBlock preserva o texto do usuário e substitui só o bloco, mesmo em HTML', () => {
  const a = withAppBlock('Levar metrônomo', '— Trilha Musical —\nA\n— fim —')
  expect(a).toBe('Levar metrônomo\n\n— Trilha Musical —\nA\n— fim —')
  expect(withAppBlock(a, '— Trilha Musical —\nB\n— fim —')).toBe('Levar metrônomo\n\n— Trilha Musical —\nB\n— fim —')
  expect(withAppBlock('x<br><br>— Trilha Musical —<br><a href="u">u</a><br>— fim —', '— Trilha Musical —\nB\n— fim —').match(/Trilha Musical/g)).toHaveLength(1)
  expect(withAppBlock(a, null)).toBe('Levar metrônomo')
  expect(withAppBlock(undefined, null)).toBe('')
})

it('validateTimes', () => {
  expect(validateTimes(at(18, 0), at(17, 0), at(20, 0))).toBe('O fim precisa ser depois do início.')
  expect(validateTimes(at(18, 0), new Date(+at(18, 0) + 30_000), at(20, 0))).toBe('O treino precisa ter pelo menos 1 minuto.')
  expect(validateTimes(at(19, 0), at(21, 0), at(20, 0))).toBe('Não dá para registrar um treino no futuro.')
  expect(validateTimes(new Date(2026, 11, 13, 23, 40), new Date(2026, 11, 14, 0, 20), at(9, 0))).toBeNull()
})
```

`pickSlot` considera só eventos `editable && !extra`; "livre" = nenhum registro não perdido com `eventIdOf` igual ao id do evento.

- [ ] **Step 2:** `npx vitest run src/lib/training.spec.ts` — FAIL (módulo não existe)
- [ ] **Step 3:** Implementar `src/lib/training.ts` e os campos em `src/types/index.ts`
- [ ] **Step 4:** `npx vitest run src/lib/training.spec.ts && npm run type-check` — PASS
- [ ] **Step 5:** `git commit -m "feat(treino): regras puras do registro de treino"`

---

### Task 2: Agenda aceita descrição, id próprio e leitura de um evento

**Files:**
- Modify: `src/lib/calendarApi.ts`, `src/stores/calendar.ts`, `src/lib/fakeCalendar.ts`
- Test: `src/lib/calendarApi.spec.ts`

**Interfaces:**
- Produces:
  - `SlotInput` ganha `id?: string`, `description?: string`; `SlotPatch` ganha `description?: string`
  - API: `getEvent(calendarId: string, id: string): Promise<AgendaEvent | null>` (404, 410 ou `status: 'cancelled'` → `null`)
  - API: `createSlot` com `input.id` repetido (HTTP 409) devolve o evento existente
  - Store: `getTrailEvent(id: string): Promise<AgendaEvent | null>`; `editSlot` aceita `description` no patch

- [ ] **Step 1: Testes** (mesmo padrão de `fetchFn` falso do arquivo)
  - `toGoogleEvent` com `id` e `description` os coloca no corpo
  - `updateSlot(..., { description: 'x' }, 'one')` faz PATCH com `{ description: 'x' }`
  - `getEvent` devolve `null` para 404, 410 e `status: 'cancelled'`
  - `createSlot` com 409 faz GET do `id` e devolve o evento
- [ ] **Step 2:** `npx vitest run src/lib/calendarApi.spec.ts` — FAIL
- [ ] **Step 3:** Implementar nos três arquivos (o fake precisa guardar `description` e respeitar `id`)
- [ ] **Step 4:** `npx vitest run src/lib/calendarApi.spec.ts src/stores/calendar.spec.ts` — PASS
- [ ] **Step 5:** `git commit -m "feat(agenda): descrição e id próprio nos eventos de treino"`

---

### Task 3: Store — treino aberto e marcados pendentes

**Files:**
- Modify: `src/stores/sessions.ts`, `src/composables/useLogoState.ts`, `src/lib/logoState.ts` (só o tipo de entrada)
- Test: `src/stores/sessionStore.spec.ts` (reescrever os casos de `start`/`finish`)

**Interfaces:**
- Consumes: Task 1
- Produces:
  - `ACTIVE_KEY = 'trilha-musical-active-session:v2'`, `MARKS_KEY = 'trilha-musical-marks:v1'`
  - `interface ActiveTraining { id: string; trailId: string; realStart: number; cards: LoggedCard[]; lastActivity: number }`
  - `newTrainingId(): string` — `crypto.randomUUID().replaceAll('-', '')` (vale como id de evento do Google)
  - `start(trailId: string): void` — move os pendentes da trilha para o treino; lança se já há treino aberto
  - `logCard(trailId: string, card: Omit<LoggedCard,'times'>): void`
  - `undoLog(trailId: string, cardId: string): void`; `unlog(trailId: string, cardId: string): void`
  - `pendingCards(trailId: string): LoggedCard[]`
  - `prompt: Ref<{ kind: 'start' | 'switch'; trailId: string } | null>`; `declinePrompt(): void`
  - `logoState` recebe `{ eventId, trailId, plannedStart, plannedEnd }`; `useLogoState` monta isso de `active` (`plannedEnd = realStart + FORGOTTEN_MS`)

- [ ] **Step 1: Testes**

```ts
it('marcar sem treino guarda o pendente e pergunta; iniciar leva os pendentes', () => {
  const s = useSessionsStore()
  s.logCard('t1', card)
  expect(s.prompt).toEqual({ kind: 'start', trailId: 't1' })
  s.start('t1')
  expect(s.active!.cards).toEqual([{ ...card, times: 1 }])
  expect(s.pendingCards('t1')).toEqual([])
  expect(s.prompt).toBeNull()
})

it('"Agora não" cala a pergunta daquela trilha até o dia virar', () => {
  s.logCard('t1', card); s.declinePrompt(); s.logCard('t1', card2)
  expect(s.prompt).toBeNull()
  vi.setSystemTime(new Date(+NOW + 86_400_000))
  s.logCard('t1', card)
  expect(s.prompt).toEqual({ kind: 'start', trailId: 't1' })
  expect(s.pendingCards('t1')).toHaveLength(1) // pendentes de ontem somem
})

it('card de outra trilha com treino aberto pede a troca e fica fora do treino', () => {
  s.start('t1'); s.logCard('t2', card)
  expect(s.active!.cards).toEqual([])
  expect(s.prompt).toEqual({ kind: 'switch', trailId: 't2' })
})

it('migra a sessão v1 em andamento mantendo o início', () => {
  localStorage.setItem('trilha-musical-active-session:v1', JSON.stringify({ eventId: 'e1', trailId: 't1', plannedStart: 1, plannedEnd: 2, realStart: 12345, extra: false }))
  setActivePinia(createPinia())
  expect(useSessionsStore().active).toMatchObject({ trailId: 't1', realStart: 12345, cards: [] })
  expect(localStorage.getItem('trilha-musical-active-session:v1')).toBeNull()
})
```

Cobrir também: `unlog` remove do treino aberto e dos pendentes; `resetForLogout` apaga `MARKS_KEY`, o treino e a pergunta.

- [ ] **Step 2:** `npx vitest run src/stores/sessionStore.spec.ts` — FAIL
- [ ] **Step 3:** Implementar. `MARKS_KEY` guarda `{ date, byTrail, declined: string[] }`; data diferente de hoje descarta tudo. `lastActivity` atualiza a cada `logCard`.
- [ ] **Step 4:** `npx vitest run src/stores/sessionStore.spec.ts src/lib/logoState.spec.ts` — PASS
- [ ] **Step 5:** `git commit -m "feat(treino): treino aberto e marcados pendentes"`

---

### Task 4: Encerrar, fila de envio e sincronização com o Google

**Files:**
- Create: `src/lib/outbox.ts`, `src/lib/trainingSync.ts`
- Modify: `src/stores/sessions.ts`, `src/lib/sessions.ts`, `src/composables/useSessionsOnOpen.ts`
- Test: `src/lib/trainingSync.spec.ts`, `src/stores/sessionStore.spec.ts`, `src/lib/sessions.spec.ts`, `src/composables/useSessionsOnOpen.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–3
- Produces:
  - `type OutboxItem = { uid: string } & ({ op: 'write'; record: SessionRecord } | { op: 'event'; recordId: string; date: string } | { op: 'restore'; eventId: string; start: number; end: number } | { op: 'remove'; eventId: string })`
  - `outbox.ts`: `readOutbox(uid): OutboxItem[]`, `pushOutbox(item)`, `dropOutbox(item)` (chave `trilha-musical-training-outbox:v1`)
  - `trainingSync.ts`: `flushOutbox(deps: SyncDeps): Promise<void>` — em ordem, uma execução por vez, para no primeiro erro e mantém o item
  - Store: `finish(endMs?: number): Promise<SessionRecord | null>`, `switchTo(trailId: string): Promise<void>`, `flush(): Promise<void>`; `sessionsForRange` inclui os `write` ainda na fila
  - Saem: `startExtra`, `finishIfExpired`, `finishCompleted`, `classifySession`, `EXTRA_MAX_MS`

Passos de cada operação:
- `write`: grava com a `writeSession` atual (registro + totais, idempotente) e enfileira `event`.
- `event`: sem agenda conectada, fica na fila. Se o registro não tem `eventId`: `pickSlot` entre os eventos do dia; achando, apaga o "Perdido" daquele horário (ajustando `missed -1`), grava `eventId`, `plannedStart`, `plannedEnd` no registro; não achando, `eventId = record.id`. Depois: se `eventId === record.id`, cria o evento (`extra: true`, `id`, título = nome da trilha) ou faz patch; senão patch de `start`, `end`, `description = withAppBlock(atual, appBlock({ trailName, link, training: record }))` com escopo `'one'` (`link` vem de `deps.linkFor(trailId)`, ligado ao `trailLink` na Task 11). `getTrailEvent` devolvendo `null` troca para `eventId = record.id`.
- O `eventId` é gravado no registro **antes** de escrever no Google.

- [ ] **Step 1: Testes**

```ts
it('encerrar grava tempo real como "done", mesmo depois do horário marcado', async () => {
  s.logCard('t1', card); s.start('t1')
  vi.setSystemTime(new Date(+NOW + 52 * 60000))
  const r = await s.finish()
  expect(r).toMatchObject({ status: 'done', minutes: 52, cards: [{ ...card, times: 1 }], cardIds: ['c1'], cardCount: 1 })
  expect(s.active).toBeNull()
})

it('menos de 1 minuto é descartado', async () => {
  s.start('t1'); vi.setSystemTime(new Date(+NOW + 59_000))
  expect(await s.finish()).toBeNull()
  expect(fakeDb.list('users/u1/sessions')).toHaveLength(0)
})
```

E em `trainingSync.spec.ts`, um `it` para cada: (a) horário livre da trilha é movido para o real com o bloco na descrição, preservando o texto existente; (b) o "Perdido" daquele horário é apagado e `missed` volta 1; (c) sem horário, cria evento com `id === record.id`; (d) sem token, o registro é gravado e o `event` fica; ao conectar, um segundo `flush` envia uma única vez; (e) falha depois de criar o evento e novo `flush` não duplica; (f) evento apagado no Google vira evento próprio; (g) itens de outro `uid` não são enviados; (h) segundo treino do mesmo horário cria evento próprio.

Em `useSessionsOnOpen.spec.ts`: a abertura chama `flush` uma vez logada e de novo quando `tokenState` vira `connected`. Em `sessionStore.spec.ts`: o backfill ignora eventos `extra` e eventos referenciados por `eventId`.

- [ ] **Step 2:** `npx vitest run src/lib/trainingSync.spec.ts src/stores/sessionStore.spec.ts` — FAIL
- [ ] **Step 3:** Implementar. `finish` nunca rejeita por falha de rede (o item está na fila); sem conta mantém o erro "Entre na sua conta para salvar o treino". `pendingJournal` só depois da gravação.
- [ ] **Step 4:** `npm run test:unit -- --run` — PASS nos arquivos desta task (os de UI antiga serão ajustados na Task 6)
- [ ] **Step 5:** `git commit -m "feat(treino): encerrar registra tempo real e sincroniza com a agenda"`

---

### Task 5: Cards — registrar, repetir, desmarcar

**Files:**
- Modify: `src/stores/routine.ts` (`toggleExercise`), `src/components/stage/CardList.vue`, `src/components/stage/StageView.vue` (botão `mb-check` e tecla `C`), `src/components/stage/CardDetail.vue`
- Test: `src/stores/routine.spec.ts`, `src/components/stage/CardList.spec.ts` (criar)

**Interfaces:**
- Consumes: `logCard`, `undoLog`, `unlog` (Task 3)
- Produces: `routine.repeatExercise(nodeId: string, exerciseId: string): void`

- [ ] **Step 1: Testes**

```ts
it('toggleExercise registra só na passagem para feito e remove ao desmarcar', () => {
  store.toggleExercise('respiracao', 'resp-1', true)
  store.toggleExercise('respiracao', 'resp-1', true) // vídeo terminou de novo
  expect(sessions.pendingCards(trailId)).toEqual([expect.objectContaining({ cardId: 'resp-1', times: 1 })])
  store.toggleExercise('respiracao', 'resp-1', false)
  expect(sessions.pendingCards(trailId)).toEqual([])
})
it('repeatExercise soma uma vez sem mexer no ✓', () => { /* times: 2, completed continua true */ })
```

`CardList.spec.ts`: card feito mostra botão com `aria-label` "Repetir exercício {nome}" (clicar chama `repeatExercise` e não desmarca); card não feito mantém "Marcar {nome} como feito".

- [ ] **Step 2:** `npx vitest run src/stores/routine.spec.ts src/components/stage/CardList.spec.ts` — FAIL
- [ ] **Step 3:** Implementar:
  - Card feito: mesmo botão redondo verde (`.check.on`), com o ícone de setas circulares no lugar do `✓`; o `mb-check` e a tecla `C` seguem a mesma regra.
  - Marcar ou repetir por toque mostra `offerUndo` ("Marcado como feito" → `toggleExercise(..., false)`; "Repetição registrada" → `undoLog`). Marcação automática não mostra aviso.
  - `CardDetail`: botão de texto discreto "Desmarcar", só em card feito.
- [ ] **Step 4:** mesmo comando — PASS
- [ ] **Step 5:** `git commit -m "feat(treino): repetir exercício e desmarcar no card"`

---

### Task 6: Foco — Iniciar e Encerrar; sai o automático

**Files:**
- Modify: `src/components/focus/FocusSession.vue`, `NextSlotCountdown.vue` (sem "Começar antes"), `src/composables/useSessionTracker.ts`, `useAppPrefs.ts`, `src/views/ProfileView.vue`, `AgendaView.vue` (`onStart`), `src/components/TrailLauncher.vue` (sem `startExtraIfFree`), `src/App.vue` (`onCelebrationClose` só fecha)
- Delete: `src/components/focus/SlotSuggestion.vue`
- Test: `FocusSession.spec.ts`, `useSessionTracker.spec.ts`, `useAppPrefs.spec.ts`, `e2e/foco.spec.ts`, `e2e/diario.spec.ts`, `e2e/perfil.spec.ts`, `e2e/agenda.spec.ts`

**Interfaces:**
- Consumes: `start`, `finish`, `switchTo`
- Produces: `useSessionTracker(): { now, slot, next, forgotten: ComputedRef<boolean>, snooze(): void }`

- [ ] **Step 1: Testes**
  - `FocusSession`: sem treino, mostra "Iniciar treino de {trilha ativa}"; com horário atual de outra trilha, mostra também "Iniciar {título do horário}"; com treino, "Treinando {trilha} · {n} min" e "Encerrar treino"
  - `useSessionTracker`: `forgotten` é `false` em `realStart + FORGOTTEN_MS - 1`, `true` no limite, e `false` por 1 h depois de `snooze()`; o fim do horário não encerra nada
- [ ] **Step 2:** `npx vitest run src/components/focus src/composables` — FAIL
- [ ] **Step 3:** Implementar e apagar `autoEnterSlot` (pref, switch do Perfil, testes). `onStart` da Agenda ativa a trilha, inicia (ou `switchTo`) e vai para `/foco`.
- [ ] **Step 4:** `npm run test:unit -- --run && npm run type-check` — PASS
- [ ] **Step 5:** `git commit -m "feat(foco): treino começa e termina por escolha do usuário"`

---

### Task 7: Avisos de iniciar, trocar e treino esquecido

**Files:**
- Create: `src/components/training/TrainingPrompt.vue`
- Modify: `src/App.vue`
- Test: `src/components/training/TrainingPrompt.spec.ts`

**Interfaces:**
- Consumes: `prompt`, `declinePrompt`, `pendingCards`, `start`, `switchTo`, `finish(endMs)`, `useSessionTracker().forgotten`

Cartão fixo no rodapé, `role="region"`, **sem** prender o foco nem bloquear o vídeo.

- [ ] **Step 1: Testes**
  - `kind: 'start'`: "Iniciar o treino de {trilha}?" com "Iniciar treino", "Ver o que marquei (2)" (abre a lista com os nomes) e "Agora não"
  - `kind: 'switch'`: "Encerrar {A} e iniciar {B}?"; recusar chama só `declinePrompt`
  - esquecido: campo de hora preenchido com `lastActivity` (vazio se nenhum card foi marcado), "Encerrar treino" chama `finish` com o horário escolhido, "Ainda estou treinando" chama `snooze`; hora inválida mostra a mensagem de `validateTimes`
- [ ] **Step 2:** `npx vitest run src/components/training` — FAIL
- [ ] **Step 3:** Implementar e montar no `App.vue` ao lado do `JournalPromptModal`
- [ ] **Step 4:** mesmo comando — PASS
- [ ] **Step 5:** `git commit -m "feat(treino): avisos de iniciar, trocar de trilha e treino esquecido"`

---

### Task 8: Detalhe do horário, registrar e corrigir

**Files:**
- Create: `src/components/training/TrainingForm.vue`
- Modify: `src/stores/sessions.ts`, `src/components/agenda/EventDetail.vue`, `EventSongs.vue` (recolhível), `src/views/AgendaView.vue`
- Test: `sessionStore.spec.ts`, `src/components/agenda/EventDetail.spec.ts` (criar)

**Interfaces:**
- Produces:
  - `registerTraining(input: { trailId: string; eventId: string | null; start: Date; end: Date; cards: LoggedCard[] }): Promise<SessionRecord>`
  - `editTraining(id: string, patch: { start: Date; end: Date; cards: LoggedCard[] }): Promise<SessionRecord>` — ajusta minutos nos totais de mês e ano
  - `deleteTraining(id: string): Promise<void>`
  - `EventDetail` ganha a prop `record?: SessionRecord` e os emits `register`, `correct`

Exclusão: reverte os totais e o humor; a anotação fica com `sessionId: null`. Evento criado pelo treino (`eventId === id`) → `remove`; horário cumprido → `restore` com o horário original e o bloco só com o link, e grava "Perdido" se `plannedEnd < agora`; envio ainda pendente → só sai da fila.

- [ ] **Step 1: Testes**
  - store: registrar sobre um horário "Perdido" vira "done" com `missed -1`; editar 52→30 min deixa o total do mês em 30; excluir zera os minutos e recria o "Perdido"; registrar 23:40–00:20 fica no dia 13 com 40 min
  - `EventDetail` com `record`: mostra "17:28 – 18:20 · 52 min treinados", os cards por etapa com "×2", **não** mostra o horário planejado, e a descrição aparece sem o bloco; botão "Corrigir treino"
  - `EventDetail` sem `record`, horário já começado e com trilha: "Registrar treino"; horário em andamento: também "Iniciar treino"
- [ ] **Step 2:** `npx vitest run src/stores/sessionStore.spec.ts src/components/agenda` — FAIL
- [ ] **Step 3:** Implementar. `TrainingForm`: hora de início e fim (fim menor que início = dia seguinte), checklist dos exercícios da trilha por etapa (pré-marcados: os do registro, ou `pendingCards` quando o dia é hoje) e "Excluir treino" na correção; diálogo com `trapTab`, Esc e retorno de foco.
- [ ] **Step 4:** mesmo comando — PASS
- [ ] **Step 5:** `git commit -m "feat(agenda): detalhe mostra o treino feito; registrar e corrigir"`

---

### Task 9: "Feito" e "Perdido" em todo lugar

**Files:**
- Modify: `src/lib/schedule.ts`, `src/components/focus/TodayTimeline.vue`, `src/views/AgendaView.vue` (`statusById`)
- Test: `src/lib/schedule.spec.ts`

**Interfaces:** Consumes: `eventIdOf`. Produces: `TimelineState = 'done' | 'missed' | 'now' | 'upcoming'`.

- [ ] **Step 1:** Testes: registros `partial`, `extra` e `done` → `'done'`; o casamento usa `eventIdOf`; com "missed" e "done" no mesmo evento, vence `'done'`
- [ ] **Step 2:** `npx vitest run src/lib/schedule.spec.ts` — FAIL
- [ ] **Step 3:** Implementar; remover o selo "Parcial"
- [ ] **Step 4:** mesmo comando — PASS
- [ ] **Step 5:** `git commit -m "feat(agenda): apenas Feito e Perdido"`

---

### Task 10: Ofensiva com tempo treinado

**Files:**
- Modify: `src/App.vue` (watch de `syncToday`), `src/stores/streak.ts`, `src/stores/sessions.ts`, `src/components/StreakHistoryModal.vue`, `src/types/index.ts` (`DayRecord.real?: boolean`)
- Test: `src/stores/streak.spec.ts`, `sessionStore.spec.ts`

**Interfaces:**
- Produces: `syncToday(completedNodes, totalDuration: number | null, cards?, instruments?)`; `setDayDuration(date: string, seconds: number): void`; store de sessões: `todaySeconds: Ref<number | null>`, `refreshDay(date: string): Promise<void>`

- [ ] **Step 1:** Testes: `syncToday` com `null` mantém o tempo gravado (0 num dia novo) e marca `real`; dois treinos de 20 e 15 min → `todaySeconds === 2100`; excluir um atualiza o registro do dia
- [ ] **Step 2:** `npx vitest run src/stores` — FAIL
- [ ] **Step 3:** Implementar. `refreshDay` roda na abertura e após encerrar, registrar, corrigir e excluir. O modal mostra "Tempo treinado" com `real` e "Tempo estimado" nos dias antigos. `exerciseDuration` deixa de ser usado no `App.vue`.
- [ ] **Step 4:** mesmo comando — PASS
- [ ] **Step 5:** `git commit -m "feat(ofensiva): tempo real treinado"`

---

### Task 11: Link da trilha no evento

**Files:**
- Create: `src/lib/trailLink.ts`
- Modify: `src/router/index.ts`, `src/stores/trails.ts`, `src/App.vue`, `src/views/AgendaView.vue` (`onSubmit`), `src/lib/calendarApi.ts`, `src/lib/trainingSync.ts`, `src/lib/outbox.ts`
- Test: `src/lib/trailLink.spec.ts`, `src/router/index.spec.ts` (criar), `src/stores/trails.spec.ts`, `src/lib/calendarApi.spec.ts`, `src/lib/trainingSync.spec.ts`

**Interfaces:**
- Consumes: `appBlock`, `withAppBlock` (Task 1), `getTrailEvent` e `description` (Task 2), fila (Task 4)
- Produces:
  - `appUrl(): string` — `new URL(import.meta.env.BASE_URL, window.location.origin).href`
  - `trailLink(base: string, trailId: string): string`
  - `setLinkedTrail(id: string): void`, `peekLinkedTrail(): string | null`, `takeLinkedTrail(): string | null` — em memória (o login é por popup, a página não recarrega)
  - Store de trilhas: `applyLinkedTrail(id: string): boolean` — reexibe se oculta e `activate` (que já seleciona o instrumento); id desconhecido devolve `false`
  - `OutboxItem` ganha `{ op: 'link'; eventId: string; trailId: string }`

Como abre: `/?trilha=X` → o redirect de `/` chama `setLinkedTrail(X)` e `markStarted()` (sem tela de escolha) e vai para `/foco`. O `App.vue` aplica com `peek` quando `authStore.ready`; o `syncFromCloud` aplica com `take` depois das preferências da nuvem, junto de `applyPendingTrail` (senão a nuvem sobrescreve o instrumento).

Onde o link é escrito: horário novo (`createSlot` com `description`); troca de trilha do horário (`patch.description`); envio de treino (Task 4); e uma vez por conta (`trilha-musical-links:v1:<uid>`) um `link` para cada horário futuro de trilha em 90 dias sem o bloco — em série, só no evento-mestre, uma vez.

- [ ] **Step 1: Testes**

```ts
it('trailLink usa a raiz do app', () => {
  expect(trailLink('https://app.test/', 'a b')).toBe('https://app.test/?trilha=a%20b')
})

it('applyLinkedTrail seleciona instrumento e trilha; id desconhecido não muda nada', () => {
  expect(trails.applyLinkedTrail(pianoId)).toBe(true)
  expect(trails.activeTrail!.id).toBe(pianoId)
  expect(trails.activeInstrument).toBe('piano')
  expect(trails.applyLinkedTrail('nao-existe')).toBe(false)
  expect(trails.activeTrail!.id).toBe(pianoId)
})
```

Também: `/?trilha=t2` termina em `/foco` com `peekLinkedTrail() === 't2'`; `syncFromCloud` com outro `activeInstrument` na nuvem termina na trilha do link; criar horário envia a descrição com o link; trocar a trilha reescreve o link preservando o texto do usuário; o corte "este e os seguintes" em `updateSlot` leva a descrição para a série nova (hoje ela se perde); `link` numa série faz um único PATCH no mestre e evento que já tem o bloco fica intacto.

- [ ] **Step 2:** `npx vitest run src/lib src/router src/stores/trails.spec.ts` — FAIL
- [ ] **Step 3:** Implementar
- [ ] **Step 4:** mesmo comando — PASS
- [ ] **Step 5:** `git commit -m "feat(agenda): link da trilha na descrição do evento"`

---

### Task 12: E2E, documentação e versão

**Files:**
- Create: `e2e/treino.spec.ts`
- Modify: `context/29-agenda-foco-diario.md`, `context/19-recent-updates.md`, `GEMINI.md`, `src/data/releaseNotes.ts`, `package.json`, `package-lock.json`

- [ ] **Step 1:** E2E com o calendário e o Firestore falsos: marcar 2 cards → aviso → "Iniciar treino" → repetir um → avançar o relógio 52 min → "Encerrar treino" → na Agenda, o detalhe mostra "52 min treinados" e "×2"; abrir `/?trilha=<piano>` com canto ativo cai no Foco em piano
- [ ] **Step 2:** `npm run test:e2e` — PASS
- [ ] **Step 3:** Documentar e rodar `npm version minor --no-git-tag-version`; entrada em `RELEASE_NOTES` (`feat`): iniciar e encerrar o treino; tempo real; repetir exercício; registrar e corrigir treino; resumo e link da trilha no Google Agenda; e que "Entrar sozinho" deixou de existir
- [ ] **Step 4:** `npm run lint && npm run build && npm run test:unit -- --run` — sem erros
- [ ] **Step 5:** `git commit -m "docs: treino iniciado pelo usuário"`
