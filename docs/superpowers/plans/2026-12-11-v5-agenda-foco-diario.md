# v5.0.0 — Agenda, Foco, Planos, Diário e Perfil — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o app em 4 abas (Agenda/Foco/Planos/Diário) + Perfil, sincronizadas com o Google Agenda, registrando cada sessão e o diário no Firestore com totais mensais/anuais para uma retrospectiva futura. Lançar como v5.0.0.

**Architecture:** Lógica pura em `src/lib/` (horários, sessões, totais, mapeamento de eventos, rota inicial), coberta por Vitest. Uma camada fina `calendarApi.ts` fala REST com o Google usando um token do Google Identity Services (`googleAuth.ts`). Três stores Pinia novas (`calendar`, `sessions`, `prefs` via composable) orquestram cache, Firestore e UI. As abas são rotas do `vue-router`, e o `App.vue` escolhe a tela por `route.name`, como já faz hoje. A vue-cal fica isolada em `AgendaCalendar.vue`, e o resto do app nunca a importa.

**Tech Stack:** Vue 3.5 + Pinia + vue-router 5, TypeScript ~6.0, Vitest + happy-dom, Playwright, GSAP, Firebase (Auth/Firestore), Google Identity Services, Google Calendar REST v3, `vue-cal@next` (v5, versão exata fixada), `date-fns` (locale `pt-BR`).

**Spec:** `docs/superpowers/specs/2026-12-11-v5-agenda-foco-diario-design.md`

## Global Constraints

- Trabalho na branch `feat/v5-agenda` (não na `main`): commits intermediários não sobem versão; a versão 5.0.0, as release notes e as docs entram uma vez, na Task 12, conforme a regra pré-commit do `CLAUDE.md`.
- Versão `5.0.0` (`feat!:`); `minAppVersion` continua `4.0.0`. Entrada `5.0.0` no topo de `RELEASE_NOTES` com itens `{ kind: 'feat' }`.
- Escopos OAuth exatamente: `https://www.googleapis.com/auth/calendar.app.created`, `https://www.googleapis.com/auth/calendar.calendarlist.readonly`, `https://www.googleapis.com/auth/calendar.events.readonly`. Nenhum outro.
- Client ID em `VITE_GOOGLE_CLIENT_ID` (adicionar ao `.env.example` e à tipagem de env). Sem ele, a aba Agenda mostra "Agenda indisponível neste ambiente" e o resto funciona.
- Token de acesso **só em memória** (nunca `localStorage`/Firestore).
- Nome da agenda criada: `Trilha Musical`. Propriedades privadas do evento: `app=trilha`, `trailId=<id>`, opcional `kind=extra`.
- Leitura do Google: janela = semana visível −7 dias … +7 dias, `singleEvents=true`, `orderBy=startTime`; cache por `calendarId+janela` com validade de 5 min (`CACHE_TTL_MS = 300_000`), persistido no `localStorage` (`trilha-musical-cal-cache:v1`) para uso offline. Sem `syncToken`.
- Lembrete padrão dos eventos criados: `{ method: 'popup', minutes: 10 }`.
- Duração estimada do treino extra: soma de `exerciseDuration` dos cards não arquivados da trilha, arredondada para cima a múltiplos de 5 min; `30` min se a soma for 0.
- Backfill de perdidos: no máx. 90 dias para trás, a partir de `trilha-musical-last-open:v1`.
- `id` da sessão = `id` da instância do evento no Google (determinístico, idempotente entre aparelhos).
- Firestore: `users/{uid}/sessions/{eventId}`, `users/{uid}/journal/{id}`, `users/{uid}/stats/{YYYY-MM}` e `users/{uid}/stats/{YYYY}`; preferências da agenda no doc `users/{uid}`, campo `calendarPrefs: { trailCalendarId, visible: string[] }`.
- Preferências locais: `trilha-musical-auto-enter-slot:v1` (padrão `false`), `trilha-musical-focus-on-open:v1` (padrão `true`). Remover `trilha-musical-start-last:v1`.
- Rotas: `/agenda`, `/foco`, `/planos`, `/diario`, `/perfil`, `/afinador`, `/metronomo`; `/` resolve para `/foco` ou `/agenda` (Task 7).
- Atalhos: `A` `/agenda`, `F` `/foco`, `P` `/planos`, `D` `/diario`; `1` → `/foco` (rótulo "Ir para o Foco"), `2`/`3` como hoje. Mesmas guardas do `goToModeByKey` atual (inputs, edição, `keysCaptured`, modificadores).
- Barra de abas no mobile some quando `document.body` tem a classe `sheet-lock` (já aplicada pelo `StageMap`) ou `playerStore.isPlaying`.
- UI 100% nativa + tema do `App.vue` (`--accent`, `--ok`, `--purple`, superfícies glass). Animações GSAP respeitam `prefers-reduced-motion` (só fades).
- Toda cópia de interface em pt-BR; datas formatadas com `date-fns` + `ptBR`.

## Review Focus

1. **Sessão que atravessa a meia-noite ou fuso** → entra no dia/mês do **início local**; totais mensais vão para o mês do início. Teste em `sessions.spec.ts` (Task 1).
2. **Token expirado no meio de uma ação (401)** → a mudança otimista é desfeita, o estado vira `needsReconnect` e aparece "Reconectar agenda", sem perder o que estava na tela. Teste em `calendar.spec.ts` (Task 4).
3. **Sem internet** → Agenda mostra o cache com o selo "offline"; criar/mover fica desabilitado com aviso; o Foco continua sugerindo o horário a partir do cache. Teste em `calendar.spec.ts` (Task 4).
4. **Mesma sessão encerrada em dois aparelhos ou backfill rodando duas vezes** → um único documento de sessão e totais incrementados uma vez só. Teste em `sessionStore.spec.ts` (Task 5).
5. **Editar "Este e os seguintes" num evento recorrente** → o antigo termina antes desta ocorrência (`UNTIL`) e um novo começa nela com a nova regra; nada duplicado na semana. Teste em `calendarApi.spec.ts` (Task 3).

---

### Task 1: Domínio puro — horários, sessões e totais

**Files:**
- Create: `src/lib/schedule.ts`, `src/lib/schedule.spec.ts`
- Create: `src/lib/sessions.ts`, `src/lib/sessions.spec.ts`
- Modify: `src/types/index.ts` (novos tipos abaixo)

**Interfaces:**
- Produces (em `src/types/index.ts`):
  - `interface CalendarInfo { id: string; summary: string; color: string; primary: boolean; isTrail: boolean }`
  - `interface AgendaEvent { id: string; calendarId: string; title: string; start: Date; end: Date; color: string; trailId: string | null; extra: boolean; recurringEventId: string | null; editable: boolean }`
  - `type SessionStatus = 'done' | 'partial' | 'missed' | 'extra'`
  - `interface SessionRecord { id: string; date: string /* YYYY-MM-DD local do início */; trailId: string | null; instrument: Instrument | null; plannedStart: number; plannedEnd: number; realStart: number | null; realEnd: number | null; status: SessionStatus; minutes: number; cardCount: number; cardIds: string[]; mood: number | null; journalId: string | null }`
  - `interface JournalEntry { id: string; sessionId: string | null; trailId: string | null; instrument: Instrument | null; date: string; text: string; mood: number | null; createdAt: number; updatedAt: number }`
  - `interface StatsDoc { minutes: number; byInstrument: Partial<Record<Instrument, number>>; byTrail: Record<string, number>; done: number; partial: number; missed: number; extra: number; moodSum: number; moodCount: number; days: Record<string, true> }`
- Produces (`schedule.ts`): `currentSlot(events: AgendaEvent[], now: Date): AgendaEvent | null` (considera só eventos `editable === true`, isto é, da agenda Trilha Musical, com ou sem `trailId`), `nextSlot(events, now): AgendaEvent | null`, `todayTimeline(events, sessions: SessionRecord[], now): Array<{ event: AgendaEvent; state: 'done' | 'partial' | 'missed' | 'now' | 'upcoming' }>`, `estimateMinutes(trail: Trail): number`, `weekWindow(anchor: Date): { timeMin: Date; timeMax: Date }`.
- Produces (`sessions.ts`): `classifySession(input: { plannedStart: number; plannedEnd: number; realStart: number | null; realEnd: number | null; trailCompleted: boolean; extra: boolean }): SessionStatus`, `statsKeys(session: SessionRecord): [month: string, year: string]`, `statsDelta(session: SessionRecord): Record<string, number | true>` (caminhos com ponto para `increment`, ex.: `'byInstrument.canto': 25`, `'days.2026-12-11': true`), `moodDelta(prev: number | null, next: number | null): { moodSum: number; moodCount: number }`, `missedToBackfill(events: AgendaEvent[], existingIds: Set<string>, now: Date): SessionRecord[]`.

- [ ] **Step 1: Escrever os testes que falham**

```ts
// schedule.spec.ts
it('currentSlot acha o evento de trilha em andamento', () => {
  const now = new Date('2026-12-11T10:15:00')
  expect(currentSlot([ev('a', '10:00', '10:30', 'canto-essencial')], now)?.id).toBe('a')
})
it('currentSlot ignora evento pessoal (trailId null e não editável)', () => {
  expect(currentSlot([{ ...ev('p', '10:00', '11:00', null), editable: false }], new Date('2026-12-11T10:15:00'))).toBeNull()
})
it('estimateMinutes arredonda a 5 e usa 30 sem vídeos', () => {
  expect(estimateMinutes(trailWithSeconds([0]))).toBe(30)
  expect(estimateMinutes(trailWithSeconds([600, 125]))).toBe(15)
})
it('weekWindow cobre a semana ±7 dias', () => {
  const w = weekWindow(new Date('2026-12-11T12:00:00')) // sexta
  expect(w.timeMin.toISOString().slice(0, 10)).toBe('2026-11-30')
  expect(w.timeMax.toISOString().slice(0, 10)).toBe('2026-12-21')
})
// sessions.spec.ts
it('classifySession', () => {
  expect(classifySession({ ...base, realStart: null, realEnd: null })).toBe('missed')
  expect(classifySession({ ...base, trailCompleted: true })).toBe('done')
  expect(classifySession({ ...base, trailCompleted: false })).toBe('partial')
  expect(classifySession({ ...base, extra: true })).toBe('extra')
})
it('sessão que cruza a meia-noite conta no dia e mês do início', () => {
  const s = session({ plannedStart: +new Date('2026-12-31T23:30:00'), date: '2026-12-31' })
  expect(statsKeys(s)).toEqual(['2026-12', '2026'])
  expect(statsDelta(s)['days.2026-12-31']).toBe(true)
})
it('missedToBackfill ignora existentes, futuros e > 90 dias', () => { /* 3 eventos → 1 sessão missed */ })
it('moodDelta: novo, troca e remoção', () => {
  expect(moodDelta(null, 4)).toEqual({ moodSum: 4, moodCount: 1 })
  expect(moodDelta(4, 2)).toEqual({ moodSum: -2, moodCount: 0 })
  expect(moodDelta(4, null)).toEqual({ moodSum: -4, moodCount: -1 })
})
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/lib/schedule.spec.ts src/lib/sessions.spec.ts` → FAIL (módulos inexistentes).
- [ ] **Step 3: Implementar** os tipos e as funções acima. `weekWindow` usa `startOfWeek(anchor, { weekStartsOn: 1 })` do date-fns (`npm i date-fns`), e `date` vem de `getLocalDayISO` (`src/lib/date.ts`). `statsDelta` inclui `minutes`, `byInstrument.<i>`, `byTrail.<id>`, `<status>: 1` e `days.<date>` (`days` só para `done`/`partial`/`extra`). Os minutos vêm de `realEnd - realStart`, ou são `0` em `missed`.
- [ ] **Step 4: Rodar e ver passar** — mesmo comando → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(agenda): domínio de horários, sessões e totais"`

---

### Task 2: Autenticação do Google Agenda (GIS token client)

**Files:**
- Create: `src/lib/googleAuth.ts`, `src/lib/googleAuth.spec.ts`
- Modify: `.env.example` (`VITE_GOOGLE_CLIENT_ID=`), `src/env.d.ts` (ou o arquivo onde `ImportMetaEnv` é tipado)

**Interfaces:**
- Produces: `CALENDAR_SCOPES: readonly string[]`; `type TokenState = 'disconnected' | 'connected' | 'needsReconnect' | 'unavailable'`; `createGoogleAuth(opts?: { clientId?: string; loadScript?: () => Promise<GisLike> }): { state: Ref<TokenState>; connect(): Promise<void> /* com prompt de consentimento */; getToken(): Promise<string> /* silencioso; renova se faltar < 60 s; se falhar, state = needsReconnect e lança CalendarAuthError */; disconnect(): void /* revoga */ }`; `class CalendarAuthError extends Error`.
- Carrega `https://accounts.google.com/gsi/client` sob demanda (só ao conectar ou quando já houve conexão antes, marcada por `trilha-musical-cal-connected:v1 = 'true'`; o marcador não é o token).

- [ ] **Step 1: Testes que falham** (com `GisLike` falso injetado):
  - `connect()` chama `requestAccessToken({ prompt: 'consent' })` com `scope` = `CALENDAR_SCOPES.join(' ')` e deixa `state` em `connected`.
  - `getToken()` devolve o token em cache se ainda faltam > 60 s; senão chama `requestAccessToken({ prompt: '' })`.
  - Se a renovação silenciosa devolver erro, `state` vira `needsReconnect` e lança `CalendarAuthError`.
  - Sem `clientId`, `state` é `unavailable`.
  - `localStorage` nunca recebe o token (`expect(JSON.stringify(localStorage)).not.toContain('tok-123')`).
- [ ] **Step 2:** `npx vitest run src/lib/googleAuth.spec.ts` → FAIL.
- [ ] **Step 3: Implementar** `createGoogleAuth` em `googleAuth.ts`. O `initTokenClient` recebe `callback`/`error_callback` embrulhados numa Promise por pedido.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(agenda): token do Google Agenda via Identity Services"`

---

### Task 3: Cliente REST do Google Agenda

**Files:**
- Create: `src/lib/calendarApi.ts`, `src/lib/calendarApi.spec.ts`

**Interfaces:**
- Consumes: `getToken()` (Task 2), `AgendaEvent`/`CalendarInfo` (Task 1).
- Produces: `createCalendarApi(getToken: () => Promise<string>, fetchFn = fetch)` retornando:
  - `listCalendars(): Promise<CalendarInfo[]>` (`GET /users/me/calendarList`, cor = `backgroundColor`)
  - `ensureTrailCalendar(knownId: string | null): Promise<string>` (devolve `knownId` se ainda existir na lista; senão `POST /calendars` com `summary: 'Trilha Musical'` e `timeZone` do navegador)
  - `listEvents(calendarId: string, timeMin: Date, timeMax: Date, trailCalendarId: string): Promise<AgendaEvent[]>` (`singleEvents=true&orderBy=startTime`; `editable = calendarId === trailCalendarId`)
  - `createSlot(calendarId, input: { trailId: string | null; title: string; start: Date; end: Date; rrule?: string; extra?: boolean }): Promise<AgendaEvent>`
  - `updateSlot(calendarId, ev: AgendaEvent, patch: { start?: Date; end?: Date; trailId?: string | null; title?: string; rrule?: string | null }, scope: 'one' | 'following'): Promise<void>`
  - `deleteSlot(calendarId, ev: AgendaEvent, scope: 'one' | 'following'): Promise<void>`
  - `toGoogleEvent(input)` / `fromGoogleEvent(raw, calendarId, color, trailCalendarId): AgendaEvent` exportadas para teste.
  - HTTP 401 → lança `CalendarAuthError`; falha de rede → lança `CalendarOfflineError` (novo, exportado aqui).
- Regra de "following" (algoritmo que a assinatura não determina): busca o mestre `recurringEventId`, faz `PATCH` na `recurrence` dele com `UNTIL=<início da ocorrência − 1 s em UTC, formato YYYYMMDDTHHMMSSZ>` e cria um evento novo começando na ocorrência, com a regra antiga (sem `UNTIL`/`COUNT`) ou com `patch.rrule`. Em `deleteSlot` com `following`, só a parte do `UNTIL`. Em `one`, opera na instância (`ev.id`).

- [ ] **Step 1: Testes que falham** (com `fetchFn` falso que grava as chamadas):
  - `toGoogleEvent` gera `extendedProperties.private = { app: 'trilha', trailId: 'canto-essencial' }`, `reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] }` e `recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR']` quando há `rrule`.
  - `fromGoogleEvent` de evento sem `extendedProperties` → `trailId: null`; de evento de dia inteiro (`start.date`) → `start` à meia-noite local.
  - `updateSlot(..., 'following')` faz exatamente 2 escritas: `PATCH` no mestre com `UNTIL=20261216T095959Z` para a ocorrência de 2026-12-16 10:00 UTC, e `POST` de um novo evento começando em 2026-12-16.
  - Resposta 401 → `CalendarAuthError`; `fetch` rejeitado com `TypeError` → `CalendarOfflineError`.
  - `ensureTrailCalendar('x')` com `x` ausente na lista cria o calendário.
- [ ] **Step 2:** `npx vitest run src/lib/calendarApi.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar `calendarApi.ts` (base `https://www.googleapis.com/calendar/v3`).
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(agenda): cliente REST do Google Agenda"`

---

### Task 4: Store `calendar` — conexão, agendas visíveis e cache

**Files:**
- Create: `src/stores/calendar.ts`, `src/stores/calendar.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–3; `db`/`auth` de `src/lib/firebase.ts` (import dinâmico, como em `streak.ts`).
- Produces: `useCalendarStore()` com:
  - estado: `tokenState: TokenState`, `calendars: CalendarInfo[]`, `visibleIds: string[]`, `trailCalendarId: string | null`, `events: AgendaEvent[]` (da janela atual, só das agendas visíveis), `offline: boolean`, `loading: boolean`, `window: { timeMin: Date; timeMax: Date }`
  - `connect(): Promise<void>` (conecta → `ensureTrailCalendar` → `listCalendars` → grava `calendarPrefs` em `users/{uid}`; visíveis padrão = principal + trilha)
  - `loadWindow(anchor: Date, opts?: { force?: boolean }): Promise<void>` (usa o cache se a validade de 5 min ainda vale; em `CalendarOfflineError`, usa o cache e marca `offline = true`)
  - `setVisible(id: string, on: boolean): Promise<void>`
  - `createSlot`, `moveSlot(ev, start, end, scope)`, `retrailSlot(ev, trailId, scope)`, `deleteSlot(ev, scope)`: otimistas; em erro, desfazem a mudança local. Em `CalendarAuthError`, `tokenState = 'needsReconnect'`; em offline, lançam o aviso `'Sem conexão: não dá para alterar a agenda agora.'`
  - `trailEvents: ComputedRef<AgendaEvent[]>` (`calendarId === trailCalendarId`)
  - `syncPrefsFromCloud(): Promise<void>` (chamada no `onAuthStateChanged` do `auth.ts`, junto das outras sincronizações)
  - `disconnect(): void`

- [ ] **Step 1: Testes que falham** (Pinia de teste + `createCalendarApi`/`createGoogleAuth` falsos via `vi.mock`):
  - segunda chamada de `loadWindow` dentro de 5 min não chama a API; com `force` chama.
  - `CalendarOfflineError` → `offline === true` e `events` vêm do cache do `localStorage`.
  - `moveSlot` com 401: o evento volta para o horário original e `tokenState === 'needsReconnect'`.
  - `createSlot` offline rejeita com a mensagem exata e não altera `events`.
  - eventos de agendas não visíveis não aparecem em `events`.
- [ ] **Step 2:** `npx vitest run src/stores/calendar.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar a store. Também chamar `syncPrefsFromCloud` em `src/stores/auth.ts`, no `Promise.all` de hidratação.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(agenda): store da agenda com cache e modo offline"`

---

### Task 5: Store `sessions` — sessões, diário, totais e backfill

**Files:**
- Create: `src/stores/sessions.ts`, `src/stores/sessionStore.spec.ts`
- Modify: `firestore.rules` (3 coleções novas, mesmo padrão `signedIn() && request.auth.uid == uid` de `users/{uid}/trails`)

**Interfaces:**
- Consumes: Task 1 (`classifySession`, `statsDelta`, `statsKeys`, `moodDelta`, `missedToBackfill`), Task 4 (`trailEvents`).
- Produces: `useSessionsStore()` com:
  - `active: Ref<{ eventId: string; trailId: string; plannedStart: number; plannedEnd: number; realStart: number; extra: boolean } | null>`
  - `pendingJournal: Ref<SessionRecord | null>` (abre o modal da Task 11)
  - `start(ev: AgendaEvent): void`; `startExtra(trail: Trail): Promise<void>` (cria o evento via `calendar.createSlot` com `extra: true` e `end = agora + estimateMinutes`)
  - `finish(reason: 'completed' | 'timeEnded' | 'manual'): Promise<SessionRecord>`. Grava a sessão e os totais numa **transação** do Firestore: se `sessions/{id}` já existe, não incrementa nada (idempotente). Se `extra`, ajusta o fim do evento no Google para o real. Depois preenche `pendingJournal`, só se ainda não houver anotação.
  - `backfillMissed(): Promise<number>` (lê `trilha-musical-last-open:v1`, chama `missedToBackfill`, grava cada sessão pela mesma transação idempotente e atualiza a chave)
  - `saveJournal(input: { sessionId: string | null; text: string; mood: number | null; id?: string }): Promise<JournalEntry>` (ajusta `moodSum`/`moodCount` em `stats` por `moodDelta`, na mesma transação)
  - `deleteJournal(id: string): Promise<JournalEntry>` (devolve a entrada para o desfazer do `useUndo`)
  - `loadJournal(): Promise<JournalEntry[]>` (ordenado por `date` desc; paginação de 50, com `limit` + `startAfter`)
  - `sessionsForRange(from: string, to: string): Promise<SessionRecord[]>`

- [ ] **Step 1: Testes que falham** (com `firebase/firestore` mockado por um fake em memória que implementa `runTransaction`, `increment`, `doc`, `getDoc`, `setDoc`):
  - `finish` chamado duas vezes para a mesma sessão → um único documento e `stats/2026-12.minutes` incrementado uma vez.
  - `backfillMissed` rodado duas vezes → mesmo número de sessões `missed`.
  - `saveJournal` editando o humor de 4 → 2 → `moodSum` final = 2, `moodCount` = 1.
  - `finish` de sessão extra chama `calendar.moveSlot` com o fim real.
  - `pendingJournal` não abre se a sessão já tem `journalId`.
- [ ] **Step 2:** `npx vitest run src/stores/sessionStore.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar a store e as regras do Firestore.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(diario): sessões, diário e totais mensais/anuais"`

---

### Task 6: Preferências locais e migração

**Files:**
- Create: `src/composables/useAppPrefs.ts`, `src/composables/useAppPrefs.spec.ts`
- Modify: `src/composables/useStartScreen.ts` (remove `alwaysLast`/`setAlwaysLast`/`toggleAlwaysLast`; `launcherOpen` começa `false`) e `useStartScreen.spec.ts`

**Interfaces:**
- Produces: `useAppPrefs(): { autoEnterSlot: Ref<boolean>; focusOnOpen: Ref<boolean>; setAutoEnterSlot(v: boolean): void; setFocusOnOpen(v: boolean): void }` (estado de módulo compartilhado; na primeira importação, apaga `trilha-musical-start-last:v1`).
- Produces: `useStartScreen(): { launcherOpen; openLauncher(); closeLauncher() }`.

- [ ] **Step 1: Testes que falham:** padrões `false`/`true`; `setX` persiste nas chaves exatas; a chave antiga é removida; `launcherOpen` começa `false` mesmo com a chave antiga `'false'`.
- [ ] **Step 2:** `npx vitest run src/composables/useAppPrefs.spec.ts src/composables/useStartScreen.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "refactor(prefs): preferências do Foco e remoção do abrir na última"`

---

### Task 7: Rotas, abas, rota inicial e atalhos

**Files:**
- Create: `src/lib/initialRoute.ts`, `src/lib/initialRoute.spec.ts`, `src/components/AppTabs.vue`
- Create: `src/views/AgendaView.vue`, `src/views/FocusView.vue`, `src/views/PlansView.vue`, `src/views/DiaryView.vue`, `src/views/ProfileView.vue` (por ora, cascas vazias com o título; o conteúdo vem nas Tasks 8–11)
- Modify: `src/router/index.ts`, `src/App.vue` (troca o `TrailLauncher`/`app-body` pelo `<Transition name="route">` por `route.name`; o `app-body` com `StageMap`/`StageView` vai para `FocusView`), `src/components/stage/AppHeader.vue` (`AppTabs` em modo `top` no desktop; `MODE_LINKS[0].to = '/foco'`; atalhos A/F/P/D em `goToModeByKey`; `SHORTCUT_GROUPS` "Telas" ganha as 4 linhas)
- Modify: `src/components/TrailsPage.vue` (nova prop `embedded?: boolean`: sem `FullPage`, sem Voltar; `activate` faz `router.push('/foco')`), `src/components/InstrumentPicker.vue`/`trailsStore.openTrailsPage` (passam a navegar para `/planos?instrumento=<i>`)
- Test: `e2e/abas.spec.ts`

**Interfaces:**
- Produces: `resolveInitialRoute(input: { now: Date; trailEvents: AgendaEvent[]; focusOnOpen: boolean }): '/foco' | '/agenda'`.
- Produces: `<AppTabs mode="top" | "bottom" />` (4 itens com ícone + rótulo, `aria-current="page"` na ativa; indicador animado com GSAP entre as abas; no modo `bottom`, `position: fixed` e escondida quando `body.sheet-lock` ou `playerStore.isPlaying`).
- Rotas: `{ path: '/', redirect: () => resolveInitialRoute(...) }` lendo as stores já hidratadas (cache do `localStorage`); `agenda`, `foco`, `planos`, `diario`, `perfil`, mais `afinador`/`metronomo` como hoje; o curinga cai em `/agenda`.

- [ ] **Step 1: Testes unitários que falham:** `resolveInitialRoute` → `/foco` com horário agora e `focusOnOpen`; `/agenda` sem horário; `/agenda` com horário e `focusOnOpen=false`.
- [ ] **Step 2: E2E que falha** (`e2e/abas.spec.ts`, usando o `e2e/fixtures.ts` com usuário falso): abrir `/` → URL `/agenda`; tecla `F` → `/foco` e o mapa de etapas visível; `P` → `/planos` com a lista de trilhas; `D` → `/diario`; voltar do navegador → `/planos`; viewport 390×844 → a barra de abas fica visível embaixo.
- [ ] **Step 3:** `npx vitest run src/lib/initialRoute.spec.ts && npx playwright test e2e/abas.spec.ts` → FAIL.
- [ ] **Step 4:** Implementar.
- [ ] **Step 5:** Mesmos comandos + `npx playwright test e2e/trilha.spec.ts e2e/modos-tela-cheia.spec.ts` (os testes antigos que dependiam da página inicial ou do `/` mudam para `/foco`) → PASS.
- [ ] **Step 6:** `git commit -m "feat: abas Agenda, Foco, Planos e Diário com rotas e atalhos"`

---

### Task 8: Perfil (substitui o menu do avatar)

**Files:**
- Modify: `src/views/ProfileView.vue`, `src/components/stage/AppHeader.vue` (avatar = `router-link` para `/perfil`; remove o menu, `alwaysLast`, `goToLauncher`, `openTrails`; os modais de Importar/Curadoria/Novidades passam a ser abertos pelo Perfil, e a abertura automática de Novidades após atualização continua no header)
- Create: `src/components/profile/CalendarSettings.vue`
- Test: `e2e/perfil.spec.ts`

**Interfaces:**
- Consumes: `useTheme`, `useVoiceCoach`, `useAppPrefs` (Task 6), `useCalendarStore` (Task 4), `usePwa`, `authStore.logout`.
- Seções, nesta ordem e com estes títulos: **Conta**, **Aparência**, **Prática**, **Agenda**, **Foco**, **Conteúdo**, **Sobre**. Em Agenda (`CalendarSettings.vue`):
  - estado da conexão + botão "Conectar Google Agenda" / "Reconectar agenda" / "Desconectar";
  - lista de agendas com a bolinha da cor e um switch;
  - aviso fixo: "O Google vai mostrar que este app não é verificado. Ele está em modo de teste e só pede para criar a agenda Trilha Musical e ler as suas agendas.";
  - link "Abrir no Google Agenda" (`https://calendar.google.com/calendar/r?cid=<trailCalendarId>`).

  Em Foco: os switches "Entrar sozinho na trilha do horário" e "Abrir no Foco durante um horário". Âncoras `#agenda` e `#foco` para os atalhos que levam ao Perfil.

- [ ] **Step 1: E2E que falha:** clicar no avatar → `/perfil` e as 7 seções visíveis; trocar o Tema → `html[data-theme]` muda; ligar "Entrar sozinho…" → `localStorage['trilha-musical-auto-enter-slot:v1'] === 'true'`; "Sair" volta ao login.
- [ ] **Step 2:** `npx playwright test e2e/perfil.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(perfil): página de perfil com preferências e agenda"`

---

### Task 9: Agenda (vue-cal + GSAP)

**Files:**
- Modify: `package.json` (`npm i vue-cal@next --save-exact`), `src/views/AgendaView.vue`
- Create: `src/components/agenda/AgendaCalendar.vue` (**único** arquivo que importa `vue-cal`), `src/components/agenda/AgendaEventCard.vue` (slot do evento), `src/components/agenda/SlotForm.vue`, `src/components/agenda/RecurrenceScopeDialog.vue`, `src/lib/agendaAdapter.ts`, `src/lib/agendaAdapter.spec.ts`, `src/lib/rrule.ts`, `src/lib/rrule.spec.ts`

**Interfaces:**
- Consumes: `useCalendarStore` (Task 4), `useSessionsStore().sessionsForRange` (estado concluído/perdido no card), `useTrailsStore`.
- Produces:
  - `<AgendaCalendar :events="AgendaEvent[]" :view="'day' | 'week' | 'month'" :date="Date" @range="(from: Date, to: Date) => void" @create="(start: Date, end: Date) => void" @move="(ev: AgendaEvent, start: Date, end: Date) => void" @open="(ev: AgendaEvent) => void" />`
  - `toVueCalEvent(ev: AgendaEvent): object` e `fromVueCalChange(raw: object, original: AgendaEvent): { start: Date; end: Date }`, em `agendaAdapter.ts` (os nomes de props, slots e emits da vue-cal v5 saem dos tipos em `node_modules/vue-cal` depois da instalação; esses nomes ficam só aqui e no `AgendaCalendar.vue`)
  - `buildRrule(input: { kind: 'none' | 'weekly' | 'daily'; days?: Array<'MO'|'TU'|'WE'|'TH'|'FR'|'SA'|'SU'> }): string | undefined` e `parseRrule(rule: string)`, em `rrule.ts`
- Comportamento:
  - `view` padrão: `matchMedia('(max-width: 768px)')` → `day`, senão `week`; alternador Dia/Semana/Mês.
  - Snap de 15 min; só eventos com `editable` arrastam e redimensionam.
  - `AgendaEventCard` com cor da agenda, nome e ícone do instrumento, e selo de estado (concluído/perdido/agora).
  - Animações GSAP: entrada (`from opacity 0, y 8, stagger 0.03`), criação (`scale 0.9 → 1`), conclusão (pulso verde), exclusão (`to opacity 0, scale 0.9` antes de remover); só fades com `prefers-reduced-motion`.
  - Trocar de semana chama `calendar.loadWindow`.
  - Sem conexão: cartão "Conectar Google Agenda", mostrando a grade vazia.
  - Com `needsReconnect`: faixa "Reconectar agenda".
  - Com `offline`: selo "offline" e criar/mover desabilitados.
  - Engrenagem → `/perfil#agenda`.
  - `SlotForm`: trilha (select com as trilhas visíveis), início, duração (15–180 min, passo 15), repetição (nenhuma / dias da semana / diária).
  - Em evento recorrente, `RecurrenceScopeDialog` pergunta "Só este" / "Este e os seguintes" antes de mover, editar ou excluir.

- [ ] **Step 1: Testes que falham:** `buildRrule({ kind: 'weekly', days: ['MO','WE'] }) === 'FREQ=WEEKLY;BYDAY=MO,WE'`, `buildRrule({ kind: 'daily' }) === 'FREQ=DAILY'`, `none` → `undefined`, ida e volta por `parseRrule`; `toVueCalEvent` de evento pessoal sai não arrastável e não redimensionável.
- [ ] **Step 2:** `npx vitest run src/lib/rrule.spec.ts src/lib/agendaAdapter.spec.ts` → FAIL.
- [ ] **Step 3:** Instalar a vue-cal, ler os tipos e implementar o adaptador e os componentes.
- [ ] **Step 4:** mesmo comando → PASS; `npm run type-check` → sem erros.
- [ ] **Step 5: E2E** em `e2e/agenda.spec.ts`, com `window.__E2E_CALENDAR__` injetado pelo fixture. Em E2E, a `calendar` store usa um `createCalendarApi` em memória quando essa global existe, seguindo o mesmo padrão do `__E2E_USER__`. Verificar: criar um horário pelo formulário → o card aparece na semana; o evento pessoal não arrasta. `npx playwright test e2e/agenda.spec.ts` → PASS.
- [ ] **Step 6:** `git commit -m "feat(agenda): calendário animado com vue-cal e horários de treino"`

---

### Task 10: Foco

**Files:**
- Modify: `src/views/FocusView.vue`, `src/components/TrailLauncher.vue` (vira um painel aberto por `openLauncher()`; remove o checkbox "sempre a última"; ao entrar numa trilha, chama `sessions.startExtra(trail)` quando não há horário em andamento)
- Create: `src/components/focus/SlotSuggestion.vue`, `src/components/focus/TodayTimeline.vue`, `src/components/focus/NextSlotCountdown.vue`, `src/composables/useSessionTracker.ts`, `src/composables/useSessionTracker.spec.ts`
- Modify: `src/App.vue` (o `WorkoutCelebrationModal` ao fechar chama `sessions.finish('completed')` se `sessions.active`)

**Interfaces:**
- Consumes: `currentSlot`, `nextSlot`, `todayTimeline` (Task 1); `useCalendarStore`, `useSessionsStore`, `useAppPrefs`, `useTrailsStore`, `useStartScreen`.
- Produces: `useSessionTracker(): { slot: ComputedRef<AgendaEvent | null>; next: ComputedRef<AgendaEvent | null>; conflict: ComputedRef<boolean> /* há trilha ativa ≠ trilha do horário e sessão ativa */; enter(ev: AgendaEvent, mode: 'replace' | 'extra'): void; endNow(): Promise<void> }`. Mantém um relógio interno, com `setInterval` de 30 s limpo no `onUnmounted`. Quando `now >= active.plannedEnd`, chama `finish('timeEnded')` uma vez só.
- Layout do Foco:
  - Topo: `SlotSuggestion` ("Seu horário agora: <trilha> — Entrar", link "Entrar sempre sozinho" que liga `autoEnterSlot`). Com `autoEnterSlot` e sem conflito, entra direto. No conflito: "Trocar a trilha deste horário" (`calendar.retrailSlot(ev, trilhaAtiva, 'one')`) / "Treino extra".
  - Sem horário: `NextSlotCountdown` (date-fns `formatDistanceToNowStrict` pt-BR) + "Começar antes", "Continuar <última trilha>" e "Treinar outra trilha" (`openLauncher()`).
  - `TodayTimeline` (recolhível no mobile).
  - `StageMap` + `StageView`.
  - Botão "Encerrar treino" enquanto há sessão ativa.

- [ ] **Step 1: Testes que falham** (`useSessionTracker.spec.ts` com timers falsos): `finish('timeEnded')` chamado uma vez ao passar o fim; `conflict` verdadeiro com trilha ativa diferente; `enter(ev, 'replace')` ativa a trilha do horário e chama `sessions.start(ev)`.
- [ ] **Step 2:** `npx vitest run src/composables/useSessionTracker.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: E2E** `e2e/foco.spec.ts` (agenda falsa com um horário em andamento): `/` abre `/foco`; o cartão "Seu horário agora" aparece; "Entrar" ativa a trilha; "Treinar outra trilha" abre o launcher. `npx playwright test e2e/foco.spec.ts` → PASS.
- [ ] **Step 6:** `git commit -m "feat(foco): treino do horário, linha do tempo e treino extra"`

---

### Task 11: Diário

**Files:**
- Create: `src/components/diary/JournalPromptModal.vue`, `src/components/diary/JournalEntryCard.vue`, `src/lib/journalFilter.ts`, `src/lib/journalFilter.spec.ts`
- Modify: `src/views/DiaryView.vue`, `src/App.vue` (monta o `JournalPromptModal` quando `sessions.pendingJournal`, depois do `WorkoutCelebrationModal` fechar)

**Interfaces:**
- Consumes: `useSessionsStore` (`pendingJournal`, `saveJournal`, `deleteJournal`, `loadJournal`, `sessionsForRange`), `useUndo().offerUndo`, `norm` de `src/lib/libraryPure.ts`.
- Produces: `filterJournal(items: Array<{ entry: JournalEntry | null; session: SessionRecord | null }>, f: { instrument: Instrument | 'all'; trailId: string | 'all'; query: string }): typeof items` (busca sem acento por prefixo de palavra, como em `librarySearch.ts`).
- Modal: título "Como foi o treino?", 5 botões de humor (1–5, com rótulo acessível), textarea, "Salvar" e "Pular". Fecha com Esc (= Pular).
- Aba:
  - Lista agrupada por dia (data longa pt-BR), mesclando entradas e sessões sem anotação ("Adicionar anotação"), mais recente primeiro.
  - Chips de instrumento, select de trilha e busca.
  - Editar inline; excluir com `offerUndo('Anotação excluída', …)`.
  - Tocar numa entrada → `/agenda?data=YYYY-MM-DD` (a Agenda lê `route.query.data` como âncora).
  - "Carregar mais" (paginação da Task 5).

- [ ] **Step 1: Testes que falham:** `filterJournal` com a query "voz" acha "Vóz cansada"; filtro de instrumento; sessão sem entrada continua na lista sem filtro de texto e sai com texto.
- [ ] **Step 2:** `npx vitest run src/lib/journalFilter.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: E2E** `e2e/diario.spec.ts`: "Encerrar treino" no Foco → o modal abre; salvar humor 4 + texto → `/diario` mostra a entrada; excluir → desfazer devolve a entrada. `npx playwright test e2e/diario.spec.ts` → PASS.
- [ ] **Step 6:** `git commit -m "feat(diario): anotação ao fim do treino e aba Diário"`

---

### Task 12: Docs, versão 5.0.0 e verificação final

**Files:**
- Modify: `package.json`/`package-lock.json` (`npm version major --no-git-tag-version` → `5.0.0`), `src/data/releaseNotes.ts`, `GEMINI.md`, `CLAUDE.md` (linha do roteador para `context/29-agenda-foco-diario.md`; atalhos novos no gatilho 2), `context/19-recent-updates.md`, `context/15-app-vue.md`, `context/13-component-player-controls.md` (atalhos), `context/26-trilhas-e-instrumentos.md` (launcher/Planos)
- Create: `context/29-agenda-foco-diario.md` (escopos, cache, sessões/stats, rotas, setup do Google Cloud: ativar a Calendar API, OAuth Client Web com as origens, consentimento em Teste com o usuário de teste, `VITE_GOOGLE_CLIENT_ID`)

- [ ] **Step 1:** Adicionar a entrada `5.0.0` em `RELEASE_NOTES` (data `2026-12-11`), com estes itens `feat`:
  - "Nova Agenda: veja seus treinos junto com a sua rotina do Google Agenda."
  - "Foco: o treino do horário, o que vem a seguir e o que já passou."
  - "Diário: anote como foi cada treino e reveja depois."
  - "Planos: suas trilhas ganharam uma aba própria."
  - "Perfil: tema, voz do coach, agenda e preferências num só lugar."
- [ ] **Step 2:** `npx vitest run src/data/releaseNotes.spec.ts` → PASS.
- [ ] **Step 3:** Atualizar os documentos listados.
- [ ] **Step 4:** `npm run lint && npm run type-check && npm run test:unit && npm run build && npm run test:e2e` → tudo verde.
- [ ] **Step 5:** `git commit -m "feat!: v5.0.0 agenda, foco, diário e perfil"` com `BREAKING CHANGE: a página inicial passa a ser a Agenda; o menu do avatar vira a página Perfil.`
