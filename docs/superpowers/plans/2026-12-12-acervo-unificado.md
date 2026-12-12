# Acervo unificado e card de vídeo: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (ou superpowers:subagent-driven-development). Passos com checkbox (`- [ ]`).

**Goal:** Uma lista só (Sugestões de hoje + Histórico) com um card de vídeo simples, mobile-first.

**Architecture:** A lógica de lista fica pura em `librarySearch.ts`. `VideoCard.vue` substitui o card duplicado. `LibraryTab.vue` é dono de busca, filtros, vídeo tocando e "adicionar"; `SuggestionsTab.vue` vira a seção "Hoje".

**Tech Stack:** Vue 3 `<script setup lang="ts">`, CSS nativo, Vitest + @vue/test-utils, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-acervo-unificado-design.md`

## Global Constraints
- Mobile primeiro: estilos base para celular, `min-width`/container query para ampliar. Alvos de toque ≥ 40px.
- Sem framework de UI; ícones em SVG `currentColor`; amarelo só para "agora"/ação principal; seleção neutra.
- UI em pt-BR. Preservar comentários não relacionados.
- "Salvos" = favoritados ∪ na rotina, derivado na tela, sem escrita nova. O rótulo "Favoritos" sai da UI; a coleção `favorites` não muda. Onde o plano diz "estrela", o ícone é um marcador.
- Antes de começar: a branch `feat/barra-do-foco` tem mudanças não commitadas, inclusive em `components/stage/`. Implementar em branch própria, depois que elas forem commitadas.
- Antes de editar CSS, ler `reference/craft-floor.md` da skill impeccable.

## Review Focus
- Vídeo de hoje favoritado antes de o cache sincronizar: aparece em Favoritos (Task 1).
- O mesmo vídeo em "Hoje" e na biblioteca: aparece uma vez (Task 1).
- Trocar de etapa com vídeo tocando: o player é desmontado, sem áudio órfão (Task 3).
- Título e canal muito longos em 320px: sem rolagem horizontal (Task 4).
- Desfavoritar o vídeo tocando com a estrela ligada: o card sai da lista e o áudio para (Task 3).

---

### Task 1: Lógica da lista
**Files:** Modify `src/lib/librarySearch.ts`; Test `src/lib/librarySearch.spec.ts` (criar ou estender).

**Interfaces (Produces):**
- `withToday(lib: Record<string, LibraryVideo>, today: SuggestedVideo[], stage: string): Record<string, LibraryVideo>`: acrescenta como `curated`/`approved` os de hoje ausentes; não sobrescreve os existentes (um `rejected` continua rejeitado).
- `toHistory(videos: LibraryVideo[], todayIds: Set<string>): LibraryVideo[]`: remove os de hoje e ordena por `lastSuggestedAt ?? updatedAt` desc.

- [ ] **Step 1: Testes que falham**
  - `toHistory tira os de hoje`: ids `a,b,c`, hoje `{b}` → `a,c` sem `b`.
  - `toHistory ordena pela última sugestão`: `a{lastSuggestedAt:10,updatedAt:99}`, `b{updatedAt:50}` → `['b','a']`.
  - `withToday inclui o que falta e permite favoritar`: lib vazia, hoje `[x]`, `searchLibrary(..., {favoritesOnly:true, favorites:new Set(['x'])})` retorna `x`.
  - `withToday não ressuscita rejeitado`.
- [ ] **Step 2:** `npx vitest run src/lib/librarySearch.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar as duas funções.
- [ ] **Step 4:** Rodar → PASS.

- [ ] **Step 5: Salvos (teste que falha, depois implementar)** — `withRoutine(lib: Record<string, LibraryVideo>, nodes: RoutineNode[]): Record<string, LibraryVideo>`: cada vídeo de card não arquivado ganha a etapa do card e `status: 'approved'` só na cópia em memória (um `rejected` continua rejeitado); ausentes entram com o nome do card. Testes: `pendente da rotina aparece em Salvos para não admin`; `ausente da lib entra na etapa do card`; `rejeitado não volta`; `card arquivado não conta`. Os salvos são `new Set([...favorites, ...existingVideoIds(nodes)])`, passado como `favorites` a `searchLibrary`.

### Task 2: `VideoCard.vue`
**Files:** Create `src/components/stage/VideoCard.vue`, `VideoCard.spec.ts`; Modify `src/components/YouTubePlayer.vue` (`playerVars.playsinline: 1`).

**Interfaces (Produces):**
- Props: `video: { videoId: string; title: string; channel: string; duration?: number; thumb?: string; reason?: string }`, `favorite: boolean`, `inRoutine: boolean`, `playing: boolean`, `compact?: boolean`, `channelUrl?: string | null`, `meta?: string`, `pending?: boolean`.
- Emits: `play`, `add`, `toggle-favorite` (sem argumentos). Raiz é um `<li>`.

- [ ] **Step 1: Testes que falham**
  - clicar em `[aria-label="Assistir <título>"]` emite `play`.
  - nenhum botão com texto `Assistir` ou `Fechar`, tocando ou não.
  - `playing: true` renderiza `YouTubePlayer` (stub) e não a miniatura.
  - `inRoutine: true` mostra o texto "Na rotina", sem marcador e sem botão; senão "Adicionar à rotina" emite `add`.
  - fora da rotina, o marcador (`aria-label` "Salvar" / "Remover dos salvos") tem `aria-pressed` igual a `favorite` e emite `toggle-favorite`.
- [ ] **Step 2:** `npx vitest run src/components/stage/VideoCard.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar. CSS:
  - card sem padding, `overflow: hidden`; mídia de borda a borda; texto e ações com `padding: 0 12px 12px`.
  - miniatura com ícone de play central (círculo 44px, fundo `rgba(0,0,0,.6)`) e duração.
  - `.player { width: 100%; aspect-ratio: 16/9; min-height: 200px; }`.
  - ações: estrela `flex: 0 0 44px`, adicionar `flex: 1`, `white-space: nowrap`.
  - link do canal `min-height: 40px`; motivo com `line-clamp: 3`; título com 2 linhas no compacto.
  - `compact && !playing`: grade `112px 1fr` (miniatura + texto), ações embaixo na largura toda. Trocar só classe, sem recriar o nó do player.
- [ ] **Step 4:** Rodar → PASS.

### Task 3: Lista única
**Files:** Modify `src/components/stage/LibraryTab.vue`, `SuggestionsTab.vue`; Create `LibraryTab.spec.ts`.

**Interfaces:**
- Consumes: Task 1 e Task 2.
- `SuggestionsTab`: prop `watching: string | null`; emits `update:watching(id: string)`, `add(video: SuggestedVideo)`. Mantém "Canais" (teleport), estados vazios e o convite.
- `LibraryTab`: estado `query`, `onlyFav`, `onlyStage`, `watching`; `filtering = !!query.trim() || onlyFav`.

- [ ] **Step 1: Testes que falham** (mockar `useVideoLibrary`, `useDailySuggestions`, `ytCuration`, `ytLibrary`; montar com `#list-sticky-head` no `document.body`)
  - padrão: títulos "Sugestões de hoje" e "Histórico"; vídeo de hoje aparece uma vez.
  - estrela ou busca: só "Resultados · N", sem "Sugestões de hoje".
  - não existe `[role="radiogroup"]` nem o texto "sugestões novas".
  - sugestões `stale`: título "Sugestões de DD/MM".
  - tocar um vídeo do histórico depois de um de hoje: um único player.
  - mudar `activeNode` ou desfavoritar o vídeo tocando com a estrela ligada: nenhum player.
  - com Salvos ligado, um vídeo da rotina não favoritado aparece.
  - etapa sem canal e sem acervo: só o convite.
- [ ] **Step 2:** `npx vitest run src/components/stage/LibraryTab.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar:
  - remover `MODES`, `.seg`, `.mode` e os `watch` de modo.
  - linha fixa: busca + botão estrela 44px (`aria-pressed`, `aria-label="Mostrar só salvos"`), sempre lado a lado, inclusive no celular.
  - switch "Todas as etapas" no cabeçalho de "Histórico"/"Resultados", que aparece mesmo com 0 itens.
  - `SuggestionsTab`: título da seção; vazio com canais vira uma linha "Nenhuma sugestão nova hoje."; remover `.sugg-count`.
  - zerar `watching` ao mudar a etapa ou quando o id sair do que está visível.
  - manter `locked`; o limite de 60 e o toast (um só, no `LibraryTab`).
- [ ] **Step 4:** Rodar → PASS; `npm run type-check`.

### Task 4: Conferência visual, e2e e docs
**Files:** Modify `e2e/mobile-layout.spec.ts`, `context/25-biblioteca-videos.md`, `context/19-recent-updates.md`, `GEMINI.md`, `src/data/releaseNotes.ts`, `package.json`, `package-lock.json`.

- [ ] **Step 1:** e2e `guia Acervo cabe em 320px`: abrir `/foco`, clicar em `Acervo`, `expectNoHScroll(page, 320)` (helper já existe no arquivo). Sem Firestore, cobre só cabeçalho e estado vazio.
- [ ] **Step 2:** `npm run test:unit -- --run && npm run lint && npm run build && npm run test:e2e` → tudo passa.
- [ ] **Step 3 (impeccable):** com conta real (há dados), conferir em 320, 360, 390 e 1280: lista, card compacto, vídeo tocando (inclusive um Short), busca, favoritos, etapa sem canal; tema claro e escuro. Corrigir num lote e rodar `/impeccable polish`. O toque em aparelho real fica com o dono.
- [ ] **Step 4:** Atualizar os docs; no commit (só quando pedido) `npm version minor --no-git-tag-version` (5.5.0) e release note `feat`: "Sugestões e Biblioteca agora são uma lista só: as de hoje em cima e o histórico embaixo. Os vídeos ficaram mais fáceis de ver no celular."

### Task 5: Contexto da rotina e ajustes de tela
Substitui o "card arquivado não conta" das Tasks 1 e 2.

**Interfaces:** `routineCards(nodes: RoadmapNode[]): Map<string, { nodeId: string; exerciseId: string; stage: string; archived: boolean }>` (ativo vence arquivado). `VideoCard` troca `inRoutine` por `routine?: { stage: string; archived: boolean }` e emite `unarchive`.

- [ ] **Step 1: Testes que falham:** arquivado aparece em Salvos com "Arquivado · etapa" e "Desarquivar" chama `setArchived(nodeId, exerciseId, false)`; ativo vence arquivado; "Salvos" sem atributo `title` e com `data-tip`.
- [ ] **Step 2:** Implementar; ícones nos títulos; `.ch-list` sem `nowrap` e com `overflow-x: hidden`.
- [ ] **Step 3:** `npm run test:unit -- --run`, `npm run type-check`, e2e e capturas em 320px com nome de canal longo.
