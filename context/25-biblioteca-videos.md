# 25 — Biblioteca de vídeos por etapa

Spec: `docs/superpowers/specs/2026-12-06-biblioteca-videos-design.md` · Plano: `docs/superpowers/plans/2026-12-06-biblioteca-videos.md`

## Dados
- `ytLibrary/{videoId}` (compartilhada). **A chave é o videoId** (via `extractYouTubeId`), nunca a URL, então o mesmo vídeo nunca duplica. Os campos são os de `LibraryVideo` em `src/lib/libraryPure.ts`: `stages[]`, `source` (`curated` | `community`), `status` (`approved` | `pending` | `rejected`), `timesSuggested`, `lastSuggestedAt`, `updatedAt` (base da sincronização) e `searchText`.
- `users/{uid}/favorites/{videoId}`: favoritos de cada usuário.

## Fluxos
- **Geração diária** (`ensureDaily`, `src/lib/ytDaily.ts`): recebe `{ lib, inRoutine }`; `filterCandidates` tira os vídeos da rotina, os `rejected` e os sugeridos há menos de `RESUGGEST_DAYS` (30), e prioriza os nunca ou menos sugeridos. O filtro antigo de 8 dias (`recentIds`) continua como reforço. Depois de gravar o `ytDaily`, `recordSuggestions` faz o upsert na biblioteca (`mergeOnSuggest`: vira curated/approved, une as etapas, não reverte um `rejected`).
- **Comunidade:** `useVideoLibrary` observa `routine.nodes` (debounce de 2 s) e chama `contributeVideo` para os vídeos dos cards que ainda não estão na biblioteca (`community/pending`, criados só se não existirem).
- **Moderação:** aba "Vídeos" do `CuratorPanel` (admin) para aprovar, rejeitar ou mudar as etapas (`moderateVideo`) e "Importar histórico" (`backfillFromDaily`, que também roda sozinho uma vez na primeira sessão do admin com a biblioteca vazia).
- **UI:** guia **Acervo** (antiga "Sugestões") do `StageView` renderiza `LibraryTab.vue`: seletor **Sugestões** (padrão, as do dia via `SuggestionsTab` embutido) | **★ Favoritos** | **Biblioteca** (acervo acumulado); em Favoritos/Biblioteca, switch "Todas as etapas" abaixo (desligado = só a etapa atual). Buscar a partir de Sugestões vai para Biblioteca. Botões com ícone SVG; cada item tem assistir, adicionar à rotina, e até 60 resultados por vez. ★ também aparece no `SuggestionsTab`.

- **Layout do cabeçalho** (container query em `.filters`): o seletor é segmentado. Com a lista a partir de 440px num dispositivo com mouse, fica na mesma linha da busca, só com ícones e tooltip ancorado à direita. Mais estreito, fica empilhado com rótulos, e abaixo de 360px só o selecionado mostra o rótulo. O switch "Todas as etapas" tem um tooltip que cita a etapa atual e muda conforme o estado. "Adicionar à rotina" é neutro (One Light Rule).

## Busca (`src/lib/librarySearch.ts`)
`norm()`: NFD sem diacríticos, minúsculas, pontuação vira espaço. Todos os termos precisam casar, em qualquer ordem, como **prefixo de palavra** do título (peso 3), do canal (2) ou do nome da etapa (1). Desempate: favorito, depois `timesSuggested`. Com a consulta vazia, ordena por `updatedAt` desc. `pending` só aparece para o admin; `rejected` nunca aparece.

## Consumo (Spark)
Cache em `localStorage` `yt-library-v1` (`{ lastSync, videos }`); a sessão lê só `where('updatedAt', '>', lastSync)`. Migrar para IndexedDB se passar de ~2 MB.

## Regras
Ver `firestore.rules` (`ytLibrary`, `users/{uid}/favorites`). Usuário comum cria community/pending ou curated/approved e atualiza só os campos de sugestão e metadados, sem mexer em `rejected`. Este é o mesmo nível de confiança do `ytDaily`.

## Curadoria por instrumento e estado sem canal (v3.1.0)
- `CuratorPanel.vue` classifica por instrumento: as etapas exibidas são as da trilha ativa do instrumento escolhido; "Adicionar canal" sugere canais existentes que ainda não estão naquele tipo.
- `LibraryTab.vue`: se a etapa não tem canal ativo nem vídeo no acervo, esconde busca/abas; `SuggestionsTab.vue` mostra o convite "Adicionar canal"/"Sugerir um canal", que abre a Curadoria via `useCuratorRequest`.
