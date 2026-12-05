# YouTube: metadados, saúde, capítulos e sugestões curadas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usar a YouTube Data API dentro de 10k un./dia (com fallback oEmbed/iframe e cache compartilhado) para preencher cards, checar vídeos, importar capítulos, enriquecer a IA, atualizar playlists e sugerir vídeos diários por etapa a partir de canais curados.

**Architecture:** Lógica pura (parse de capítulos, orçamento, filtros, datas) em `src/lib/*` com testes Vitest; acesso a rede/Firestore em `src/lib/youtube.ts`, `src/lib/ytCache.ts`, `src/lib/ytCuration.ts`, `src/lib/ytDaily.ts`; UI em `CuratorPanel.vue`, `SuggestionsTab.vue` e ajustes em `CardForm.vue`, `CardList.vue`, `AppHeader.vue`.

**Tech Stack:** Vue 3 + TS, Pinia, Firebase Firestore, Firebase AI Logic (Gemini 2.5 Flash), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-youtube-curadoria-design.md`

## Global Constraints
- Nunca chamar `search.list`.
- Teto de orçamento: `QUOTA_CAP = 9000` unidades/dia; data da cota em `America/Los_Angeles`.
- TTL metadados 30 dias; TTL status 7 dias.
- `ADMIN_UID = 'tiR6YgJ1KfSbbO0aLztcdoLWo3B2'`.
- 2–3 sugestões por etapa, sem repetir vídeos dos últimos 7 dias.
- Etapas: `STAGE_IDS` de `src/lib/playlistImport.ts`.
- Gemini: checar `aiUsageStore.canCall` e `recordCall()` antes (mesma regra de `classifyPlaylist`).
- UI nativa, tema do `context/18-design-system.md`; textos em português.
- Coleções existentes a preservar nas regras: `users/{uid}`, `daily_advice/{id}`.

## Review Focus
- Cota esgotada no meio da geração diária → grava o que já tem ou mantém sugestões de ontem; nunca deixa `building` preso (claim expira em 5 min).
- Chave ausente (`hasYouTubeKey=false`) → tudo funciona via oEmbed/iframe; nenhuma chamada a googleapis.
- Usuário deslogado → sem leitura de coleções `yt*`; painel e guia Sugestões ocultos/vazios sem erro.
- Descrição sem capítulos válidos (só um tempo, ou não começa em 0:00) → nenhum marcador oferecido.
- Gemini devolve videoId fora da lista → descartado (teste em Task 6).

---

### Task 1: Lógica pura (capítulos, data da cota, filtro de sugestões)

**Files:** Create `src/lib/ytPure.ts`, Test `src/lib/ytPure.spec.ts`

**Interfaces — Produces:**
- `parseChapters(description: string): VideoTimestamp[]` — linhas `m:ss`/`h:mm:ss` + título; válido só com ≥2 tempos, primeiro = 0, crescentes; ids `ch-<t>`.
- `quotaDay(now?: Date): string` — `YYYY-MM-DD` em America/Los_Angeles (via `Intl.DateTimeFormat('en-CA', {timeZone})`).
- `isFresh(checkedAt: number, ttlDays: number, now?: number): boolean`.
- `pickCandidates(videos: CandidateVideo[], recentIds: Set<string>): CandidateVideo[]` — remove não-embeddable, `< 60s`, `> 1800s`, e ids recentes.
- `sanitizeDaily(raw: unknown, candidates: CandidateVideo[]): Record<string, SuggestedVideo[]>` — mantém só stageIds de `STAGE_IDS`, videoIds presentes em candidates, máx 3 por etapa, sem duplicar entre etapas.
- Tipos: `CandidateVideo { videoId,title,channel,duration,embeddable,channelId }`, `SuggestedVideo { videoId,title,channel,duration,reason }`.

- [ ] Step 1: testes — `parseChapters('0:00 Intro\n1:05 Sirene\n12:30 Final')` → 3 itens `t` = 0,65,750; sem `0:00` → `[]`; um só tempo → `[]`. `quotaDay(new Date('2026-12-05T05:00:00Z'))` → `'2026-12-04'`. `pickCandidates` remove 30s, 3600s, não-embeddable e recente. `sanitizeDaily` descarta id inventado, stage inválido, corta em 3.
- [ ] Step 2: `npx vitest run src/lib/ytPure.spec.ts` → FAIL.
- [ ] Step 3: implementar.
- [ ] Step 4: rodar → PASS.

### Task 2: Orçamento + camada da API

**Files:** Modify `src/lib/youtube.ts`; Create `src/lib/ytQuota.ts`

**Interfaces — Produces:**
- `ytQuota.ts`: `spend(units: number): Promise<boolean>` — lê/cacheia `ytQuota/{quotaDay()}`; se `used + units > QUOTA_CAP` retorna false; senão `setDoc(..., {used: increment(units)}, {merge:true})` e true. `markExhausted(): Promise<void>` (seta `used = 10000`). `quotaUsed(): Promise<number>`.
- `youtube.ts`: `class QuotaUnavailable extends Error`; `get()` chama `spend(1)` antes e `markExhausted()` em erro de quota; `getVideos(ids: string[]): Promise<YtVideo[]>` (`part=snippet,contentDetails,status`, lotes de 50); `getChannelUploads(channelId: string, max = 15): Promise<string[]>`; `resolveChannel(input: string): Promise<{channelId,title,thumb}>` (aceita `UC…`, `/channel/UC…`, `@handle`, URL com `@handle`). `YtVideo { videoId,title,channel,channelId,duration,thumb,embeddable,status:'ok'|'private'|'removed', description }`.
- `fetchPlaylist` passa a usar o mesmo `get` (conta orçamento).

- [ ] Step 1: implementar; ids sem retorno em `getVideos` viram `status:'removed'`.
- [ ] Step 2: `npm run type-check` → sem erros.

### Task 3: Cache de metadados + fallback

**Files:** Create `src/lib/ytCache.ts`

**Interfaces — Produces:**
- `VideoMeta { videoId,title,channel,duration?,thumb,embeddable,status:'ok'|'private'|'removed'|'blocked',chapters:VideoTimestamp[],checkedAt:number,source:'api'|'oembed'|'player' }`.
- `getVideoMeta(id: string): Promise<VideoMeta | null>` — localStorage `yt:meta:<id>` → `ytVideos/{id}` → `getVideos` (se key e orçamento) → `oembed(id)`. Grava em ambos os caches.
- `checkVideos(ids: string[]): Promise<Map<string, VideoMeta>>` — só ids com status vencido (7d) vão à API em lote; fallback oEmbed (401/404 → `blocked`/`removed`).
- `reportPlayerMeta(id, patch: {duration?: number; status?: 'blocked'|'removed'})` — usado pelo player.
- Deslogado: só localStorage + API/oEmbed, sem Firestore.

- [ ] Step 1: implementar; oEmbed `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json`.
- [ ] Step 2: `npm run type-check`.

### Task 4: Regras Firestore

**Files:** Create `firestore.rules`, `firebase.json`

- [ ] Step 1: regras: `users/{uid}` só dono; `daily_advice/*` leitura/escrita autenticado; `ytChannels` leitura autenticado, escrita `request.auth.uid == ADMIN_UID`; `ytChannelSuggestions` create autenticado com `request.resource.data.uid == request.auth.uid` e `status == 'pending'`, read/update/delete admin; `ytVideos`, `ytDaily`, `ytQuota` leitura/escrita autenticado.
- [ ] Step 2: `firebase.json` → `{ "firestore": { "rules": "firestore.rules" } }`.

### Task 5: Integrações de card (auto-preencher, capítulos, saúde, IA, player)

**Files:** Modify `CardForm.vue`, `CardList.vue`, `YouTubePlayer.vue`, `src/lib/ai.ts`

- [ ] CardForm: no `blur`/`change` do link, `getVideoMeta` → preenche nome se vazio, duração do vídeo; mostra capa+canal; se `chapters.length` e card sem marcadores, botão "Importar N marcadores" que define `timestamps`.
- [ ] CardList: ao trocar de etapa, `checkVideos` dos vídeos principais; card com status ≠ ok mostra selo "Vídeo indisponível".
- [ ] YouTubePlayer: `onReady` → `reportPlayerMeta(id,{duration})`; `onError` código 100 → `removed`, 101/150 → `blocked`.
- [ ] ai.ts: contexto de exercício usa `título — canal (m:ss)` do cache localStorage (síncrono `peekVideoMeta(id)` exportado por ytCache) e cai para URL.
- [ ] `npm run type-check`.

### Task 6: Curadoria + sugestões diárias (dados)

**Files:** Create `src/lib/ytCuration.ts`, `src/lib/ytDaily.ts`; Modify `src/lib/ai.ts`

**Interfaces — Produces:**
- `ytCuration.ts`: `ADMIN_UID`; `Channel { channelId,title,thumb,sections:string[],active:boolean,addedAt:number }`; `Suggestion { id,input,note,sections,uid,displayName,createdAt,status }`; `watchChannels(cb)`, `saveChannel(c)`, `deleteChannel(id)`, `submitSuggestion(input,note,sections)`, `watchSuggestions(cb)`, `setSuggestionStatus(id,status)`.
- `ai.ts`: `pickDailyVideos(candidates: CandidateVideo[], stages:{id,title,channels:string[]}[]): Promise<unknown>` (schema `{sections:[{stageId,videos:[{videoId,reason}]}]}`), saída validada por `sanitizeDaily`.
- `ytDaily.ts`: `DailyDoc { status:'building'|'ready', claimedBy, claimedAt, sections, previousOf? }`; `watchDaily(cb: (d: {day:string; sections; stale:boolean}|null)=>void)`; `ensureDaily(force?:boolean): Promise<void>` — transação de claim (`!exists` ou `building` com `claimedAt` > 5 min ou `force`), gera e grava `ready`; em falha apaga o claim. Recentes = ids dos `ytDaily` dos 7 dias anteriores. Sem doc de hoje pronto → entrega o último `ready` com `stale:true`.

- [ ] Step 1: adicionar teste em `ytPure.spec.ts` para o caso "Gemini devolve id inventado" (já coberto em `sanitizeDaily`).
- [ ] Step 2: implementar; `npm run type-check` e `npx vitest run`.

### Task 7: UI — Painel de curadoria e guia Sugestões

**Files:** Create `src/components/CuratorPanel.vue`, `src/components/stage/SuggestionsTab.vue`; Modify `AppHeader.vue`, `CardList.vue` (ou seu pai)

- [ ] AppHeader: item "Curadoria de canais" logo abaixo de "Importar playlist" (só logado), abre `CuratorPanel` no mesmo padrão modal do import.
- [ ] CuratorPanel admin: adicionar canal por link/@handle (`resolveChannel`) com checkboxes de etapas; editar etapas; ativar/desativar; excluir; aba Sugestões pendentes com aprovar (resolve + salva canal) / rejeitar; cota do dia; botão "Regerar sugestões de hoje" (`ensureDaily(true)`).
- [ ] CuratorPanel usuário: canais por etapa (leitura) + formulário "Sugerir canal".
- [ ] Painel da etapa: guias "Rotina" | "Sugestões" (`role="tablist"`), última escolha em localStorage `stage-tab`, badge com contagem. Sugestões: capa, título, canal, duração, motivo, "Assistir" (abre YouTubePlayer inline) e "Adicionar à etapa" (cria card `kind:'video'` com media do vídeo via store existente); rótulo "de ontem" quando `stale`.
- [ ] App chama `ensureDaily()` uma vez após login.
- [ ] `npm run lint && npm run type-check && npx vitest run`.

### Task 8: Atualizar playlist importada

**Files:** Modify `src/lib/playlistImport.ts`, `PlaylistImportModal.vue`, `AppHeader.vue`

- [ ] Guardar últimos `playlistId` importados em `localStorage` `yt:playlists` (`{id,title,importedAt}[]`).
- [ ] Modal aceita prop `playlistId` para reimportar; o fluxo existente já desmarca `existing` — filtrar e mostrar só os novos; mensagem "Nenhum vídeo novo" quando vazio.
- [ ] Item "Atualizar playlist" no menu quando houver histórico.
- [ ] type-check.

### Task 9: Docs + verificação

- [ ] Atualizar `GEMINI.md`, `context/05-firebase-ai.md`, `context/19-recent-updates.md`, `context/04-firebase.md` (regras), `CLAUDE.md` se necessário.
- [ ] `npm run build` e `npm run test:unit` → verdes.
