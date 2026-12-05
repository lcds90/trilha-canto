# YouTube Data API: metadados, saúde dos vídeos e sugestões diárias por curadoria

## Intenção
Aproveitar a `YOUTUBE_API_KEY` (já usada em "Importar playlist") para enriquecer o app, sempre dentro da cota gratuita de **10.000 unidades/dia**, com fallback sem cota (oEmbed + iframe API) e cache agressivo. Nova funcionalidade principal: **sugestões diárias de vídeos por etapa**, vindas de canais curados pelo dono do app.

## Objetivos
1. **Auto-preencher card ao colar link**: título, canal, duração, capa.
2. **Saúde dos vídeos**: detectar vídeo privado/removido/não incorporável antes da prática e sinalizar no card.
3. **Capítulos → marcadores**: ler `0:00 Título` da descrição e oferecer importar como `VideoTimestamp`.
4. **Contexto para a IA**: `ai.ts` recebe título/canal (e duração) em vez da URL crua.
5. **Atualizar playlist importada**: reimportar só os vídeos novos de uma playlist já importada.
6. **Sugestões diárias por etapa** (5 etapas) a partir de canais curados.
7. **Painel de curadoria** no menu do cabeçalho, logo abaixo de "Importar playlist".

## Não-objetivos / anti-objetivos
- **Sem `search.list`** (100 unidades) em nenhum fluxo.
- Nunca estourar a cota: falha de cota não pode quebrar card, player nem import.
- Não depender de Cloud Functions (plano Spark).
- Não confiar só no front para permissão de admin.

## Restrições
- A chave é **única para todos os usuários** → cache precisa ser **compartilhado no Firestore**, não só local.
- Spark: sem backend; quem abrir o app primeiro no dia gera o cache do dia.
- Gemini via Firebase AI Logic conta na cota local `aiUsage` (1500/dia, 10/min).
- Regras de limpeza de áudio/iframe do CLAUDE.md continuam valendo.

## Abordagens consideradas (sugestões)
- **A) Canais curados + Gemini — ESCOLHIDA.** `playlistItems` dos uploads de cada canal (1 un. cada), Gemini escolhe 2–3 por etapa, cache global diário. ~15–40 un./dia.
- B) `search.list` 1x/dia global (~500 un./dia): mais variedade, qualidade irregular, viola "sem busca".
- C) Só Gemini + oEmbed: custo zero, mas IDs inventados → não confiável.

## Desenho

### 1. Camada YouTube (`src/lib/youtube.ts` estendido)
- `getVideos(ids)`: `videos.list part=snippet,contentDetails,status` em lotes de 50 (1 un./lote). Retorna título, canal, duração, `embeddable`, `privacyStatus`, descrição (para capítulos).
- `getChannelUploads(channelId, max)`: usa a playlist de uploads (`UU` + `channelId.slice(2)`) via `playlistItems` (1 un.) — sem `channels.list`.
- `resolveChannel(input)`: aceita URL/`@handle`/ID; `channels.list forHandle|id` (1 un.), usado só ao cadastrar canal.
- Toda chamada passa por `spend(units)` (orçamento, abaixo). Sem chave ou sem orçamento → lança `QuotaUnavailable` e o chamador usa fallback.

### 2. Orçamento de cota (`ytQuota/{AAAA-MM-DD}` no Firestore)
- Documento `{ used: number }` incrementado com `increment(units)` antes de cada chamada.
- Teto de segurança: **9.000** un. (margem de 10%). Acima disso, só fallback até a virada (dia em horário do Pacífico, como o Google conta; chave do doc usa essa data).
- Erro `quotaExceeded` da API também marca o dia como esgotado (`used = 10000`).
- Cache local em memória do valor lido, para não ler o doc a cada chamada.

### 3. Cache de metadados (`ytVideos/{videoId}`)
- `{ title, channel, duration, thumb, embeddable, status: 'ok'|'private'|'removed'|'blocked', chapters: VideoTimestamp[], checkedAt }`.
- TTL: metadados 30 dias; status 7 dias. Espelho em `localStorage` para leitura offline/instantânea.
- Ordem de resolução: localStorage → Firestore → API (se orçamento) → **fallback**.

### 4. Fallback sem cota
- **oEmbed** (`https://www.youtube.com/oembed?url=…&format=json`): título, canal, capa. 401/404 ⇒ vídeo indisponível/não incorporável.
- **iframe API** (já existente em `YouTubePlayer.vue`): ao tocar, grava `getDuration()` e, em `onError` (códigos 100/101/150), grava status quebrado no cache.
- Capítulos ficam indisponíveis no fallback (precisam da descrição) — UI simplesmente não oferece.

### 5. Funcionalidades sobre essa camada
- **CardForm**: ao colar/sair do campo de link, resolve metadados e preenche título (se vazio) e duração; mostra capa. Se houver capítulos, botão "Importar N marcadores".
- **Saúde**: ao carregar a rotina, junta IDs de vídeo cujo status expirou e consulta em lote (1 un./50 vídeos). Card com vídeo quebrado ganha selo de alerta na lista e aviso no detalhe.
- **IA**: `ai.ts` monta o contexto com `título — canal (duração)` a partir do cache; cai para URL se não houver.
- **Atualizar playlist**: o import passa a salvar o `playlistId` de origem nos cards/etapa. Novo item "Atualizar playlist importada" refaz `fetchPlaylist` e oferece só os `videoId` ainda ausentes, reaproveitando o fluxo de revisão do `PlaylistImportModal`.

### 6. Curadoria (Firestore)
- `ytChannels/{channelId}`: `{ channelId, title, thumb, sections: string[] /* ids das 5 etapas */, active, addedAt }`.
- `ytChannelSuggestions/{id}`: `{ input, channelId?, title?, note?, sections?, uid, displayName, createdAt, status: 'pending'|'approved'|'rejected' }`.
- **Admin** = uid `tiR6YgJ1KfSbbO0aLztcdoLWo3B2` (constante `ADMIN_UID`). Regras Firestore (decidido: criar `firestore.rules` + `firebase.json` no repo; publicação feita pelo dono via console/CLI). As regras devem preservar as coleções já usadas pelo app (rotina/streak por usuário):
  - `ytChannels`: leitura para autenticados; escrita só admin.
  - `ytChannelSuggestions`: `create` por autenticado com `uid == request.auth.uid`; leitura/atualização/exclusão só admin.
  - `ytDaily`, `ytVideos`, `ytQuota`: leitura/escrita para autenticados (com validação de forma).

### 7. Painel "Curadoria de canais" (novo `CuratorPanel.vue`)
- Item no menu do `AppHeader` **logo abaixo de "Importar playlist"**, mesmo padrão de modal/Bottom Sheet.
- **Admin**: lista de canais (CRUD: adicionar por URL/@handle, editar etapas associadas, ativar/desativar, excluir); aba "Sugestões" com aprovar (vira canal, escolhe etapas) / rejeitar; indicador de cota do dia (`used/9000`); botão "Regerar sugestões de hoje".
- **Demais usuários**: lista somente leitura dos canais por etapa + formulário "Sugerir canal" (link + etapa opcional + observação).
- Usuário deslogado: item oculto (precisa de uid para regras).

### 8. Sugestões diárias (`ytDaily/{AAAA-MM-DD}`)
- Doc: `{ status: 'building'|'ready', claimedBy, claimedAt, sections: { [sectionId]: SuggestedVideo[] } }`, `SuggestedVideo = { videoId, title, channel, duration, reason }`.
- Geração: o primeiro cliente do dia faz **claim por transação** (se não existe ou `building` há > 5 min). Para cada canal ativo, lê até 15 uploads recentes (1 un.), `videos.list` em lote (≈1 un./50), filtra embeddable/curtos demais/longos demais, e chama o Gemini **uma vez** para escolher 2–3 por etapa evitando repetir os últimos 7 dias (`ytDaily` anteriores). Grava `ready`.
- Os demais clientes só leem (`onSnapshot`) — zero cota.
- Sem orçamento/Gemini indisponível: mostra o último `ytDaily` pronto com o rótulo "de ontem"; sem nenhum, a seção some.
- UI (decidido): o painel da etapa (hoje "EXERCÍCIOS · N" + "Editar rotina" + "Dica do dia", em `src/components/stage/CardList.vue`) ganha **guias "Rotina" | "Sugestões"**. "Rotina" é a visão atual inalterada; "Sugestões" lista os vídeos do dia daquela etapa (capa, título, canal, duração, motivo) com ações "Assistir" (player existente) e "Adicionar à etapa" (cria card de vídeo). Guia lembra a última escolha; badge com a contagem quando há sugestões novas.

## Estimativa de cota diária
Canais (~20) × 1 + videos.list (~1–6) + saúde (~1–5) + cards novos (~poucos) ≈ **30–60 un./dia**, muito abaixo de 9.000.

## Decisões minhas (para revisar)
- Teto 9.000 e TTLs (30 d / 7 d).
- Data do cache em horário do Pacífico.
- Gemini numa única chamada por dia para todas as etapas.
- 2–3 sugestões por etapa, sem repetir 7 dias.
- Painel oculto para deslogados.

## Deixado para o implementador
- Layout exato do bloco de sugestões e do painel (seguir `context/18-design-system.md`).
- Limites de duração para filtrar sugestões.
- Formato do selo de vídeo quebrado.
