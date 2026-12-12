# 25 — Biblioteca de vídeos por etapa

Spec: `docs/superpowers/specs/2026-12-06-biblioteca-videos-design.md` · Plano: `docs/superpowers/plans/2026-12-06-biblioteca-videos.md`

## Dados
- `ytLibrary/{videoId}` (compartilhada). **A chave é o videoId** (via `extractYouTubeId`), nunca a URL, então o mesmo vídeo nunca duplica. Os campos são os de `LibraryVideo` em `src/lib/libraryPure.ts`: `stages[]`, `source` (`curated` | `community`), `status` (`approved` | `pending` | `rejected`), `timesSuggested`, `lastSuggestedAt`, `updatedAt` (base da sincronização) e `searchText`.
- `users/{uid}/favorites/{videoId}`: favoritos de cada usuário.

## Fluxos
- **Geração diária** (`ensureDaily`, `src/lib/ytDaily.ts`): recebe `{ lib, inRoutine }`; `filterCandidates` tira os vídeos da rotina, os `rejected` e os sugeridos há menos de `RESUGGEST_DAYS` (30), e prioriza os nunca ou menos sugeridos. O filtro antigo de 8 dias (`recentIds`) continua como reforço. Depois de gravar o `ytDaily`, `recordSuggestions` faz o upsert na biblioteca (`mergeOnSuggest`: vira curated/approved, une as etapas, não reverte um `rejected`).
- **Comunidade:** `useVideoLibrary` observa `routine.nodes` (debounce de 2 s) e chama `contributeVideo` para os vídeos dos cards que ainda não estão na biblioteca (`community/pending`, criados só se não existirem).
- **Moderação:** aba "Vídeos" do `CuratorPanel` (admin) para aprovar, rejeitar ou mudar as etapas (`moderateVideo`) e "Importar histórico" (`backfillFromDaily`, que também roda sozinho uma vez na primeira sessão do admin com a biblioteca vazia).
- **UI:** guia **Acervo** do `StageView` renderiza `LibraryTab.vue`, lista única: **Sugestões de hoje** (`SuggestionsTab.vue`, etapa atual, com os canais e o convite) e **Histórico** (`toHistory`: sem os de hoje, por `lastSuggestedAt ?? updatedAt`, 60 por vez). Buscar mostra "Resultados"; ligar **Salvos** mostra "Salvos". O chip "Todas as etapas" fica no título do Histórico/Resultados e não afeta "Hoje".
- **Salvos** = `favorites` ∪ vídeos de qualquer card (inclusive arquivado), derivado na tela (`withRoutine`, `routineCards`), sem gravação; o card mostra "Na rotina/Arquivado · etapa" e permite desarquivar. `withToday` cobre os de hoje ainda fora do cache.
- **Card** (`VideoCard.vue`): a miniatura toca; não há botões Assistir/Fechar; um player por vez (mínimo 200px de altura, `playsinline`). Histórico usa a variante `compact`. Vídeo em card mostra o contexto no lugar das ações; os demais, marcador e "Adicionar à rotina".

## Busca (`src/lib/librarySearch.ts`)
`norm()`: NFD sem diacríticos, minúsculas, pontuação vira espaço. Todos os termos precisam casar, em qualquer ordem, como **prefixo de palavra** do título (peso 3), do canal (2) ou do nome da etapa (1). Desempate: favorito, depois `timesSuggested`. Com a consulta vazia, ordena por `updatedAt` desc. `pending` só aparece para o admin; `rejected` nunca aparece.

## Consumo (Spark)
Cache em `localStorage` `yt-library-v1` (`{ lastSync, videos }`); a sessão lê só `where('updatedAt', '>', lastSync)`. Migrar para IndexedDB se passar de ~2 MB.

## Regras
Ver `firestore.rules` (`ytLibrary`, `users/{uid}/favorites`). Usuário comum cria community/pending ou curated/approved e atualiza só os campos de sugestão e metadados, sem mexer em `rejected`. Este é o mesmo nível de confiança do `ytDaily`.

## Curadoria por instrumento e estado sem canal (v3.1.0)
- `CuratorPanel.vue` classifica por instrumento: as etapas exibidas são as da trilha ativa do instrumento escolhido; "Adicionar canal" sugere canais existentes que ainda não estão naquele tipo.
- `LibraryTab.vue`: se a etapa não tem canal ativo nem vídeo no acervo, esconde busca e histórico; `SuggestionsTab.vue` mostra o convite "Adicionar canal"/"Sugerir um canal", que abre a Curadoria via `useCuratorRequest`.
