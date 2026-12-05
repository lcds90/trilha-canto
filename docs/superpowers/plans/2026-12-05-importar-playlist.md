# Importar playlist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Item "Importar playlist" no menu do avatar que lê uma playlist do YouTube, classifica os vídeos nas 5 etapas com Gemini e deixa revisar antes de adicionar.

**Architecture:** Lógica pura em `src/lib/playlistImport.ts` (parse de URL, duração ISO, duplicados, validação/fallback, montagem dos exercícios) — testável sem rede. `src/lib/youtube.ts` faz o fetch da Data API v3. `classifyPlaylist` em `src/lib/ai.ts` faz a chamada Gemini com JSON schema. `PlaylistImportModal.vue` orquestra a UI.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Pinia, Firebase AI Logic (Gemini 2.5 Flash), YouTube Data API v3, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-importar-playlist-design.md`

## Global Constraints
- Custo zero: só Data API v3 (chave `YOUTUBE_API_KEY`) e Gemini via `firebase/ai`.
- Respeitar `aiUsageStore.canCall` / `recordCall()`; sem cota → fallback sem `recordCall()`.
- Etapas: `respiracao`, `aquecimento-corporal`, `aquecimento-vocal`, `vocalizes`, `pratica`; padrão `pratica`.
- Limite 200 vídeos com aviso "mostrando 200 de N".
- UI nativa, tokens/CSS de `AppHeader.vue` (`.dialog-backdrop`/`.dialog`), roxo `#8b5cf6` para IA.

## Review Focus
- Link de vídeo com `&list=` (não só `/playlist?list=`) deve funcionar → teste em `parsePlaylistId`.
- IA devolve `videoId` inexistente ou repetido em dois grupos → ignorar o desconhecido, manter só a 1ª ocorrência → teste em `normalizeGroups`.
- Grupo cujo `video` está desmarcado/duplicado → 1ª `reference` vira `video` → teste em `buildExercises`.
- Playlist com vídeo privado/removido (sem `contentDetails`) → ignorado → tratado em `fetchPlaylist`.
- Duração `P1DT2H` / `PT45S` / `P0D` → segundos corretos → teste em `parseIsoDuration`.

---

### Task 1: Lógica pura de importação

**Files:** Create `src/lib/playlistImport.ts`, Test `src/lib/playlistImport.spec.ts`

**Interfaces — Produces:**
```ts
export const STAGE_IDS: readonly string[]
export const MAX_VIDEOS = 200
export interface PlaylistVideo { videoId: string; title: string; channel: string; duration: number }
export interface ImportItem { videoId: string; role: 'video' | 'reference'; selected: boolean; existing: boolean }
export interface ImportGroup { stageId: string; name: string; items: ImportItem[] }
export interface RawGroup { stageId?: string; name?: string; items?: { videoId?: string; role?: string }[] }
parsePlaylistId(url: string): string | null
parseIsoDuration(iso: string): number
existingVideoIds(nodes: RoadmapNode[]): Set<string>
normalizeGroups(raw: RawGroup[], videos: PlaylistVideo[], existing: Set<string>, opts: { rename: boolean }): ImportGroup[]
fallbackGroups(videos: PlaylistVideo[], existing: Set<string>): ImportGroup[]
buildExercises(groups: ImportGroup[], videos: PlaylistVideo[]): { stageId: string; name: string; media: MediaItem[] }[]
```

- [ ] Testes: `parsePlaylistId` (`/playlist?list=PLx`, `watch?v=a&list=PLx`, lixo → null); `parseIsoDuration('PT1H2M3S')===3723`, `'PT45S'===45`, `'P1DT2H'===93600`, `'P0D'===0`; `existingVideoIds` lê IDs de `media[].url` e `videos[].url`; `normalizeGroups`: stageId inválido → `pratica`, videoId desconhecido descartado, repetido só 1ª vez, vídeos ausentes viram grupos próprios em `pratica`, `existing` → `selected:false`, `rename:false` → nome = título do 1º item; `fallbackGroups` 1 grupo `pratica` por vídeo; `buildExercises` pula grupos sem item selecionado, promove 1ª reference a video, mídia com url `https://www.youtube.com/watch?v=<id>`, title e duration.
- [ ] Rodar `npx vitest run src/lib/playlistImport.spec.ts` → FAIL; implementar; → PASS.

### Task 2: YouTube Data API e classificação Gemini

**Files:** Create `src/lib/youtube.ts`; Modify `src/lib/ai.ts`, `env.d.ts`, `.env.example`

**Interfaces — Produces:**
```ts
export const hasYouTubeKey: boolean
fetchPlaylist(playlistId: string): Promise<{ videos: PlaylistVideo[]; total: number }>  // Error com mensagem pt-BR
classifyPlaylist(videos: PlaylistVideo[], stages: { id: string; title: string; examples: string[] }[], opts: { group: boolean; rename: boolean }): Promise<RawGroup[]>
```
- [ ] `fetchPlaylist`: `playlistItems.list?part=snippet&maxResults=50&pageToken` até 200, dedup IDs; `videos.list?part=contentDetails,snippet&id=` em lotes de 50; ignora ausentes. 403/404 → mensagens claras.
- [ ] `classifyPlaylist`: `getGenerativeModel` com `generationConfig.responseMimeType='application/json'` + `responseSchema` (`Schema` de `firebase/ai`); `JSON.parse`.
- [ ] `npm run type-check` → PASS.

### Task 3: Modal e item de menu

**Files:** Create `src/components/PlaylistImportModal.vue`; Modify `src/components/stage/AppHeader.vue`
- [ ] Modal: input + 2 checkboxes (padrão marcados) + "Ler"; estados carregando/erro; revisão por grupo (checkbox por item, `<select>` de etapa, nome editável, selo "já na rotina"); aviso de fallback; "Adicionar N" chama `routineStore.addExercise` para cada item de `buildExercises`, fecha e mostra contagem. Esc fecha. Bottom sheet ≤ 900px via CSS.
- [ ] AppHeader: botão `role="menuitem"` "Importar playlist" antes de "Instalar app".
- [ ] `npm run type-check && npm run lint && npm run test:unit && npm run build` → PASS.

### Task 4: Documentação e versão
- [ ] Atualizar `GEMINI.md`, `context/19-recent-updates.md`, `context/05-firebase-ai.md`, `context/02-configuracao.md`; `npm version minor --no-git-tag-version`; commit `feat(import): importar playlist do YouTube com classificação por IA`.
