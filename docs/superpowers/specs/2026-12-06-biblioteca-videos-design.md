# Biblioteca de vídeos por etapa — Design

**Data:** 2026-12-06 · **Status:** aprovado na conversa (abordagem A)

## Intenção
As sugestões diárias (`ytDaily/{dia}`) somem da tela a cada novo dia. Queremos que elas **se acumulem**
numa biblioteca por etapa, para dar mais variedade, permitir busca e navegação, evitar sugerir de novo
vídeos já vistos ou já presentes na rotina e permitir favoritar.

## Metas
- Biblioteca compartilhada por etapa, alimentada pelas sugestões diárias (curadas) e pelos vídeos que os usuários colocam nos cards (comunidade).
- Busca por título, canal e etapa, com filtro de Favoritos.
- Deduplicação: um vídeo é sempre a mesma entrada, venha de que link vier.
- Geração diária mais inteligente: dar preferência ao que nunca foi sugerido, não sugerir de novo o que foi sugerido há pouco e não sugerir o que o usuário já tem na rotina.
- Favoritos por usuário.

## Fora do escopo / anti-metas
- Busca semântica ou externa (Algolia, Extensions): exigem o plano Blaze.
- Biblioteca que estoura a cota de leituras do Spark (50 mil/dia). Se a solução funciona mas consome tudo, ela falhou.
- Vídeo da comunidade visível para todos sem moderação.

## Identidade do vídeo
A chave é o **videoId** (11 caracteres), extraído com `extractYouTubeId` (`src/lib/media.ts`). Nunca o link,
porque o mesmo vídeo aparece como watch, youtu.be, shorts ou embed, com `t`, `si` ou `list`. Usar o videoId como
id do documento torna a duplicata impossível: gravar de novo é um upsert.

## Abordagens consideradas
- **A (escolhida):** coleção `ytLibrary/{videoId}` + favoritos em `users/{uid}/favorites/{videoId}` + cache local com sincronização incremental.
- B: montar a biblioteca lendo o histórico do `ytDaily`. As leituras crescem sem limite e os vídeos da comunidade ficam de fora.
- C: busca externa. Descartada por causa do plano Spark.

## Modelo de dados
`ytLibrary/{videoId}`
```ts
interface LibraryVideo {
  videoId: string
  title: string; channel: string; channelId?: string; duration: number; thumb?: string
  stages: string[]                 // ids de etapa (STAGE_IDS), união de todas as origens
  source: 'curated' | 'community'  // a origem curada prevalece se vier das duas
  status: 'approved' | 'pending' | 'rejected'  // curated nasce approved
  addedBy?: string                 // uid, quando é da comunidade
  timesSuggested: number
  lastSuggestedAt?: number
  createdAt: number
  updatedAt: number                // base da sincronização incremental
  titleLower: string               // auxiliar de busca (título + canal, minúsculas, sem acento)
}
```
`users/{uid}/favorites/{videoId}` → `{ videoId, addedAt, stage? }` (os metadados vêm da biblioteca ou do `ytCache`).

## Fluxos
1. **Geração diária (`ensureDaily`):** depois de gravar `ytDaily/{dia}`, faz o upsert de cada vídeo escolhido em `ytLibrary` (`source: curated`, `status: approved`, `stages` com `arrayUnion`, `timesSuggested` com `increment(1)`, `lastSuggestedAt`, `updatedAt`). Gravação em batch.
2. **Antes do Gemini:** `pickCandidates` passa a receber o histórico da biblioteca (cache local), em vez dos últimos 8 dias:
   - exclui os vídeos com `lastSuggestedAt` nos últimos N dias (padrão 30, constante em `ytPure`);
   - ordena dando preferência a `timesSuggested` igual a 0;
   - exclui os videoIds que já estão na rotina do usuário que gera (`existingVideoIds`);
   - exclui os `rejected`.
   Toda essa lógica fica pura, em `ytPure.ts`, e testada.
3. **Vídeo adicionado a um card:** ao salvar uma mídia do YouTube num card, cria `ytLibrary/{id}` **só se o vídeo não existir** (`source: community`, `status: pending`, `stages: [etapa do card]`). Se já existir, não muda a origem nem o status, só faz `arrayUnion` da etapa caso o vídeo seja pendente.
4. **Moderação:** nova seção no `CuratorPanel` com os vídeos pendentes, botões aprovar e rejeitar e edição das etapas.
5. **Biblioteca (UI):** nova aba ou seção ao lado de Sugestões em `StageView`. Tem campo de busca, chips de etapa, o filtro ⭐ Favoritos e uma lista com thumb, título, canal e duração, mais as ações "abrir" e "adicionar ao card", reaproveitando o que a aba de sugestões já faz. Mostra só os `approved`; o admin vê também os pendentes.
6. **Favoritos:** um botão ⭐ no item da biblioteca e da sugestão diária liga e desliga `users/{uid}/favorites/{videoId}`. Os favoritos chegam por um `onSnapshot` da subcoleção, que é pequena.

## Consumo e sincronização (restrição crítica)
- Cache local (IndexedDB, ou localStorage se a biblioteca for pequena; a escolha fica para quem implementar) guarda `{ videos, lastSync }`.
- Na sessão: `query(ytLibrary, where('updatedAt', '>', lastSync))`. Só lê o que mudou; a primeira carga num aparelho novo lê tudo.
- Estimativa: cerca de 600 B por documento (5 mil vídeos ≈ 3 MB); dezenas de gravações por dia; poucas leituras por sessão depois da primeira carga.
- Plano B, se a primeira carga ficar cara: um documento-índice compacto (limite de 1 MiB, ~6 mil vídeos). Não entra agora.
- Os vídeos `rejected` também chegam pela sincronização incremental, para que o cache local os remova ou marque.

## Busca (requisito do usuário: insensível a acento)
- Normalização `norm()`: NFD + remoção de diacríticos, minúsculas, pontuação vira espaço. "Respiração" = "respiracao" = "RESPIRACAO".
- Consulta e texto (título + canal + nomes das etapas) passam pela mesma `norm()`; a consulta é quebrada em termos e **todos** precisam aparecer (ordem livre), com prefixo ("resp" casa com "respiração").
- Ranking: termo no título > no canal > na etapa; desempate por favorito e depois `timesSuggested`.
- Pura, em `src/lib/librarySearch.ts`, com testes (com e sem acento, ordem invertida, prefixo).

## Regras do Firestore
- `ytLibrary`: leitura para quem está autenticado. Criação: qualquer autenticado com `source == 'community' && status == 'pending' && addedBy == uid`; o admin cria qualquer um. Atualização: o admin livremente. A geração diária, rodando como usuário comum, precisa atualizar `timesSuggested`, `lastSuggestedAt`, `updatedAt`, `stages` e também criar com `curated/approved`. Hoje o `ytDaily` já é gravado por qualquer usuário, então as regras vão permitir que um autenticado mexa só nesses campos (`diff().affectedKeys().hasOnly([...])`) e crie com `source: curated` (o mesmo nível de confiança do `ytDaily`). Remoção: só o admin.
- `users/{uid}/favorites/{id}`: só o dono. Hoje `match /users/{uid}` não cobre subcoleções, então é preciso adicionar o match.
- Índices: provavelmente nenhum composto (consulta de campo único em `updatedAt`).

## Migração
Backfill único: na primeira geração diária depois do deploy (ou por um botão do admin no `CuratorPanel`), lê os documentos de `ytDaily` que existem e faz o upsert na biblioteca com `timesSuggested` contado.

## Decisões de quem constrói (minhas, ajustáveis)
- Dias de carência para não sugerir de novo: 30.
- Posição na UI: aba "Biblioteca" ao lado de "Sugestões".
- IndexedDB ou localStorage para o cache.

## Testes
- Unitários (Vitest): normalização e deduplicação por videoId, filtro e ordenação de candidatos, merge do cache incremental, busca.
- Testes de regras, se o projeto já tiver emulador; senão, revisão manual.
- Documentação: `context/` (novo módulo ou extensão do `05`/`19`), `GEMINI.md`, release notes (`feat:` → minor).
