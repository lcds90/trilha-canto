# Biblioteca de vídeos por etapa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Acumular as sugestões diárias e os vídeos dos usuários numa biblioteca por etapa, com busca insensível a acento, favoritos, moderação e geração diária que evita repetir vídeos.

**Architecture:** A lógica pura (normalização, busca, filtro de candidatos, merge do cache) fica em `src/lib/libraryPure.ts` e `src/lib/librarySearch.ts`, testada com Vitest. O I/O do Firestore fica em `src/lib/ytLibrary.ts` (`ytLibrary/{videoId}` e `users/{uid}/favorites/{videoId}`). Um composable singleton, `useVideoLibrary`, mantém o cache local com sincronização incremental por `updatedAt` e envia à biblioteca os vídeos da rotina. A UI ganha a aba "Biblioteca" em `StageView` e uma seção de moderação no `CuratorPanel`.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Pinia, Firebase Firestore (Spark), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-biblioteca-videos-design.md`

## Global Constraints
- A chave do vídeo é **sempre** o videoId (via `extractYouTubeId`, `src/lib/media.ts`), nunca a URL.
- Plano Spark: nada pode ler a biblioteca inteira a cada sessão. O que é lido do Firestore é só `where('updatedAt', '>', lastSync)`.
- Carência para sugerir de novo: `RESUGGEST_DAYS = 30`.
- A busca ignora acento e caixa: "Respiração" = "respiracao" = "RESPIRACAO".
- UI nativa (sem framework de UI), tema de `context/18-design-system.md`; o roxo `#8b5cf6` não é usado aqui; o ⭐ ativo usa o amarelo `#ffe500`.
- As regras do Firestore são alteradas pelo usuário. O plano entrega o **texto proposto** delas no Task 7, sem publicá-lo.
- Pré-commit conforme `CLAUDE.md` §5: `feat:` → minor (`npm version minor --no-git-tag-version`), entrada em `RELEASE_NOTES` e atualização de `context/` e `GEMINI.md` (Task 8).

## Review Focus
1. **Vídeo da rotina com URL variada** (youtu.be, shorts, `&t=`): tem que virar uma única entrada. Teste em Task 1 (`toLibraryEntry` via `extractYouTubeId`) e Task 4.
2. **Biblioteca vazia ou sem cache** (primeira sessão, offline): a aba mostra um estado vazio, sem erro, e a geração diária continua funcionando com o histórico vazio. Teste em Task 2 (`filterCandidates` com o mapa vazio).
3. **Vídeo `rejected` que já estava no cache**: some da busca depois da sincronização. Teste em Task 1 (`mergeLibrary`).
4. **Consulta com acento, maiúsculas, espaços duplos ou ordem invertida** ("Labial vibração"). Teste em Task 3.
5. **Vídeo da comunidade que depois é sugerido pela IA**: passa a `curated/approved`, sem perder as etapas. Teste em Task 1 (`mergeOnSuggest`).

---

### Task 1: Modelo e funções puras da biblioteca

**Files:**
- Create: `src/lib/libraryPure.ts`
- Test: `src/lib/libraryPure.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export type LibrarySource = 'curated' | 'community'
  export type LibraryStatus = 'approved' | 'pending' | 'rejected'
  export interface LibraryVideo { videoId: string; title: string; channel: string; channelId?: string; duration: number; thumb?: string; stages: string[]; source: LibrarySource; status: LibraryStatus; addedBy?: string; timesSuggested: number; lastSuggestedAt?: number; createdAt: number; updatedAt: number; searchText: string }
  export const RESUGGEST_DAYS = 30
  export function norm(s: string): string               // NFD, sem diacríticos, minúsculas, pontuação→espaço, espaços colapsados, trim
  export function buildSearchText(v: Pick<LibraryVideo,'title'|'channel'>): string // norm(title + ' ' + channel)
  export function mergeLibrary(cache: Record<string, LibraryVideo>, changed: LibraryVideo[]): Record<string, LibraryVideo> // novo objeto; maior updatedAt vence
  export function mergeOnSuggest(prev: LibraryVideo | undefined, s: { videoId: string; title: string; channel: string; duration: number }, stage: string, now: number): LibraryVideo
  ```
  (O campo do spec, chamado `titleLower`, passa a se chamar `searchText`: ele guarda título + canal.)

- [ ] **Step 1: Write failing tests** em `libraryPure.spec.ts`:
  - `norm('  Respiração DIAFRAGMÁTICA!! ')` → `'respiracao diafragmatica'`; `norm('Vibração-labial')` → `'vibracao labial'`.
  - `mergeLibrary({a:{...updatedAt:1}}, [{...a, updatedAt:2, title:'x'}]).a.title === 'x'`; um item mais antigo não sobrescreve um mais novo; um `rejected` continua no mapa com `status: 'rejected'` (é a busca que filtra).
  - `mergeOnSuggest(undefined, s, 'respiracao', 1000)` → `{source:'curated', status:'approved', stages:['respiracao'], timesSuggested:1, lastSuggestedAt:1000, createdAt:1000, updatedAt:1000}`.
  - `mergeOnSuggest(prevCommunityPending com stages:['aquecimento'], s, 'respiracao', 2000)` → `source:'curated'`, `status:'approved'`, `stages` igual a `['aquecimento','respiracao']`, `timesSuggested: prev+1`, `createdAt` preservado.
  - `mergeOnSuggest(prevRejected, …)` mantém `status:'rejected'` (o admin rejeitou, a IA não reverte).
- [ ] **Step 2:** `npx vitest run src/lib/libraryPure.spec.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar. `norm` usa `s.normalize('NFD').replace(/\p{Diacritic}/gu,'')`.
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(biblioteca): modelo e funções puras"` (sem bump de versão até o Task 8).

### Task 2: Filtro inteligente de candidatos

**Files:**
- Modify: `src/lib/libraryPure.ts`
- Test: `src/lib/libraryPure.spec.ts`

**Interfaces:**
- Consumes: `LibraryVideo`, `RESUGGEST_DAYS` (Task 1); `CandidateVideo` (`src/lib/ytPure.ts`).
- Produces: `export function filterCandidates(all: CandidateVideo[], lib: Record<string, LibraryVideo>, inRoutine: Set<string>, now: number): CandidateVideo[]`

Regra: remove `inRoutine`, remove `status === 'rejected'`, remove `lastSuggestedAt` com menos de `RESUGGEST_DAYS` dias; ordenação estável que põe primeiro os vídeos sem entrada ou com `timesSuggested === 0`, depois os demais por `timesSuggested` crescente.

- [ ] **Step 1: Tests:** vídeo sugerido há 10 dias é excluído, há 31 dias é mantido; vídeo da rotina é excluído; um `rejected` é excluído; `[velho(times 3), novo]` vira `[novo, velho]`; com `lib = {}` e `inRoutine` vazio, devolve `all` na mesma ordem.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar. **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(biblioteca): filtro de candidatos por histórico`.

### Task 3: Busca insensível a acento

**Files:**
- Create: `src/lib/librarySearch.ts`
- Test: `src/lib/librarySearch.spec.ts`

**Interfaces:**
- Consumes: `norm`, `LibraryVideo` (Task 1).
- Produces:
  ```ts
  export interface SearchOpts { query: string; stage?: string | null; favoritesOnly?: boolean; favorites: Set<string>; includePending?: boolean; stageTitles: Record<string,string> }
  export function searchLibrary(lib: Record<string, LibraryVideo>, o: SearchOpts): LibraryVideo[]
  ```

Termos = `norm(query).split(' ')`, todos obrigatórios, casando por **prefixo de palavra** em `searchText` ou em `norm(stageTitles[stage])` de cada etapa do vídeo. Pontuação por termo: título 3, canal 2, etapa 1. Ordenação: pontuação desc, favorito primeiro, `timesSuggested` desc. Exclui `rejected` sempre e `pending` quando `!includePending`. Com a consulta vazia, devolve todos os que passam nos filtros, ordenados por `updatedAt` desc.

- [ ] **Step 1: Tests:** `'respiracao'`, `'RESPIRAÇÃO'` e `'resp'` acham "Respiração diafragmática"; `'labial vibração'` acha "Vibração labial — aquecimento"; `'ação'` não casa com "situação" (é prefixo de palavra, não substring); `stage:'respiracao'` filtra pelas etapas; `favoritesOnly` funciona; `pending` só aparece com `includePending`; um termo que aparece no título ranqueia acima de um que só aparece no canal.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(biblioteca): busca sem acento com ranking`.

### Task 4: Camada Firestore (`ytLibrary.ts`)

**Files:**
- Create: `src/lib/ytLibrary.ts`
- Modify: `src/lib/ytDaily.ts` (`ensureDaily`, remover o uso de `recentIds`)

**Interfaces:**
- Consumes: Tasks 1–2; `extractYouTubeId`; `getMeta` e o cache de `ytCache.ts` para título/canal/duração dos vídeos da comunidade.
- Produces:
  ```ts
  export function fetchLibraryChanges(since: number): Promise<LibraryVideo[]>   // where updatedAt > since, orderBy updatedAt
  export function recordSuggestions(sections: Record<string, SuggestedVideo[]>, lib: Record<string, LibraryVideo>): Promise<void> // writeBatch com mergeOnSuggest
  export function contributeVideo(videoId: string, stage: string, meta: { title: string; channel: string; duration: number; thumb?: string }): Promise<void> // cria community/pending SÓ se não existir (transação/getDoc)
  export function moderateVideo(videoId: string, status: LibraryStatus, stages?: string[]): Promise<void> // admin; atualiza updatedAt
  export function backfillFromDaily(lib: Record<string, LibraryVideo>): Promise<number> // lê todos os ytDaily, conta ocorrências, recordSuggestions; devolve a contagem
  export function watchFavorites(cb: (ids: Set<string>) => void): Unsubscribe
  export function toggleFavorite(videoId: string, on: boolean): Promise<void>
  ```
- `ensureDaily` passa a receber `lib: Record<string, LibraryVideo>` e `inRoutine: Set<string>`; troca `pickCandidates(all, await recentIds(day))` por `pickCandidates(filterCandidates(all, lib, inRoutine, Date.now()), new Set())` e, depois do `setDoc` de `ready`, faz `await recordSuggestions(sections, lib).catch(warn)`.

- [ ] **Step 1:** Implementar as funções (I/O fino, sem lógica além de chamar o que é puro).
- [ ] **Step 2:** `npm run type-check` → sem erros (os chamadores de `ensureDaily` quebram de propósito até o Task 5; faça Task 4 e Task 5 no mesmo commit se o type-check bloquear).
- [ ] **Step 3:** Commit junto com o Task 5.

### Task 5: Composable `useVideoLibrary` (cache, sincronização, contribuição)

**Files:**
- Create: `src/composables/useVideoLibrary.ts`
- Modify: `src/composables/useDailySuggestions.ts` (passar `lib` e `inRoutine` a `ensureDaily`, depois da primeira sincronização)

**Interfaces:**
- Produces: `useVideoLibrary(): { lib: Ref<Record<string, LibraryVideo>>; favorites: Ref<Set<string>>; ready: Ref<boolean>; sync(): Promise<void> }`. É um singleton de módulo, no padrão de `useDailySuggestions`.
- Cache em `localStorage` na chave `yt-library-v1` (`{ lastSync, videos }`). Se passar de ~2 MB, a troca por IndexedDB fica anotada como TODO, porque não é necessária agora.
- Com o login: carrega o cache, chama `sync()` (`fetchLibraryChanges(lastSync)` → `mergeLibrary` → persiste) e `watchFavorites`. Se o cache estiver vazio e o usuário for admin, executa `backfillFromDaily` uma vez (flag `yt-library-backfilled`).
- Contribuição: `watch` em `routineStore.nodes` (deep, debounce de 2 s); para cada `(stage, videoId)` vindo de `existingVideoIds` por nó que **não** esteja em `lib`, chama `contributeVideo` com os metadados de `ytCache`. Guarda os ids já enviados nesta sessão para não repetir.

- [ ] **Step 1:** Implementar o composable e o ajuste em `useDailySuggestions`.
- [ ] **Step 2:** `npm run type-check && npm run test:unit` → PASS.
- [ ] **Step 3:** Smoke manual (`npm run dev`): logar, conferir no console do Firestore que um vídeo colado num card aparece em `ytLibrary` como `pending`, e que um segundo reload lê poucas entradas (aba Network: query com `updatedAt`).
- [ ] **Step 4:** Commit `feat(biblioteca): sincronização incremental e contribuição da rotina` (inclui o Task 4).

### Task 6: UI — aba Biblioteca, ⭐ e moderação

**Files:**
- Create: `src/components/stage/LibraryTab.vue`
- Modify: `src/components/stage/StageView.vue:38-41,356-364` (o tipo da aba vira `'routine' | 'suggestions' | 'library'`, com um novo botão "Biblioteca")
- Modify: `src/components/stage/SuggestionsTab.vue` (botão ⭐ em cada item)
- Modify: `src/components/CuratorPanel.vue` (seção "Vídeos pendentes": aprovar, rejeitar, chips de etapa → `moderateVideo`; botão "Importar histórico" → `backfillFromDaily`)

**Interfaces:**
- Consumes: `useVideoLibrary`, `searchLibrary`, `toggleFavorite`, `isAdmin`, `STAGE_IDS` e os títulos dos nós de `routineStore.nodes`.
- LibraryTab: um `input type="search"` (debounce de 150 ms), chips "Esta etapa / Todas" e "⭐ Favoritos" e uma lista com thumb, título, canal, `formatTime(duration)` e as ações ▶ assistir (inline com `YouTubePlayer`, como em SuggestionsTab), "+ Adicionar à etapa" (o mesmo `createCard` de SuggestionsTab; fica desabilitado se o vídeo já estiver na rotina) e ⭐. O filtro inicial é a etapa ativa. Estado vazio: "Nenhum vídeo ainda — as sugestões diárias vão enchendo a biblioteca." O admin vê os `pending` com o selo "pendente".
- Mobile: a lista rola dentro do painel; os alvos de toque têm ≥ 40px (`context/23`).

- [ ] **Step 1:** Implementar seguindo `context/18-design-system.md`.
- [ ] **Step 2:** `npm run lint && npm run type-check` → limpo.
- [ ] **Step 3:** Smoke manual: buscar "respiracao" e "Respiração" com o mesmo resultado; favoritar numa aba e ver o reflexo na outra; aprovar um pendente no CuratorPanel e ver o vídeo aparecer para um usuário comum.
- [ ] **Step 4:** Commit `feat(biblioteca): aba Biblioteca, favoritos e moderação`.

### Task 7: Regras do Firestore (texto proposto, publicado pelo usuário)

**Files:**
- Modify: `firestore.rules`

Adicionar (com `ADMIN_UID` igual a `src/lib/ytCuration.ts`):
```
match /users/{uid}/favorites/{videoId} {
  allow read, write: if signedIn() && request.auth.uid == uid;
}
match /ytLibrary/{videoId} {
  allow read: if signedIn();
  allow create: if signedIn() && (
    isAdmin() ||
    (request.resource.data.source == 'community' && request.resource.data.status == 'pending' && request.resource.data.addedBy == request.auth.uid) ||
    (request.resource.data.source == 'curated' && request.resource.data.status == 'approved'));
  allow update: if signedIn() && (isAdmin() ||
    request.resource.data.diff(resource.data).affectedKeys().hasOnly(['timesSuggested','lastSuggestedAt','updatedAt','stages','source','status','title','channel','duration','thumb','searchText'])
      && resource.data.status != 'rejected');
  allow delete: if isAdmin();
}
```
(Se `isAdmin()` ainda não existir em `firestore.rules`, definir como `request.auth.uid == '<ADMIN_UID>'`, seguindo o padrão do match `ytChannels`.)

- [ ] **Step 1:** Editar o arquivo. **Step 2:** Avisar o usuário para publicar (`firebase deploy --only firestore:rules`), sem publicar por conta própria. **Step 3:** Commit `chore(firestore): regras da biblioteca e favoritos`.

### Task 8: Documentação, versão e release notes

**Files:**
- Modify: `context/19-recent-updates.md`, um novo `context/25-biblioteca-videos.md`, a tabela de roteamento em `CLAUDE.md`, `GEMINI.md`, `src/data/releaseNotes.ts`, `package.json` e `package-lock.json`

- [ ] **Step 1:** `npm version minor --no-git-tag-version` (2.0.0 → 2.1.0).
- [ ] **Step 2:** Entrada `2.1.0` no topo de `RELEASE_NOTES`, com a data de hoje e itens em linguagem de usuário: "Nova aba Biblioteca: todos os vídeos já sugeridos, por etapa, com busca", "Favorite vídeos com ⭐", "As sugestões do dia evitam repetir vídeos que você já viu ou já tem na rotina".
- [ ] **Step 3:** Documentar no `context/25` e no `GEMINI.md` (coleções, composable, aba) e adicionar a linha na tabela do `CLAUDE.md`.
- [ ] **Step 4:** `npm run test:unit && npm run build` → PASS (inclui `releaseNotes.spec.ts`).
- [ ] **Step 5:** Commit `feat(biblioteca): docs, versão 2.1.0 e novidades`.
