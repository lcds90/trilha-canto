# Importar playlist do YouTube — Design

## Intenção
O usuário cola o link de uma playlist do YouTube e o app distribui cada vídeo
na etapa certa da rotina usando IA, com uma revisão antes de salvar. Substitui o
processo manual (script admin + yt-dlp) usado em 2026-12-05. **Custo zero** é
requisito duro.

## Objetivos
- Item **"Importar playlist"** no menu do avatar (`src/components/stage/AppHeader.vue`),
  entre o seletor de Tema e "Sair".
- Fluxo em 3 passos num modal (Bottom Sheet no mobile): link → revisão → adicionar.
- Revisão: cada vídeo com checkbox (incluir/pular), seletor de etapa e nome editável.
- Vídeos já presentes na rotina (mesmo ID do YouTube em qualquer `media[].url`)
  vêm desmarcados com selo "já na rotina".
- Opções em checkbox ao lado do link, ambas marcadas por padrão:
  - **Agrupar karaokê + original**: a IA agrupa versões da mesma música num só
    exercício (karaokê = `video`, original/demais = `reference`).
  - **Renomear com IA**: a IA sugere nome curto; desmarcado → nome = título do vídeo.
- Novos exercícios entram no fim de cada etapa via `routineStore.addExercise`
  (sync Firestore já existente). Nada é salvo antes de "Adicionar".

## Não-objetivos
- Não altera nem remove exercícios existentes.
- Não cria novas etapas; usa as 5 existentes (`respiracao`, `aquecimento-corporal`,
  `aquecimento-vocal`, `vocalizes`, `pratica`).
- Não importa vídeos avulsos nem canais (só playlists).
- Sem backend/Cloud Functions (plano Spark).

## Anti-objetivos
- Qualquer custo recorrente (Blaze, APIs pagas).
- Gravar na rotina sem o usuário confirmar.
- Duplicar vídeos já existentes por padrão.

## Restrições
- Firebase Spark; IA via Firebase AI Logic (Gemini 2.5 Flash) já em `src/lib/ai.ts`,
  respeitando `aiUsageStore` (`canCall` antes, `recordCall()` ao chamar).
- UI nativa (HTML/CSS), tema e glassmorphism de `context/18-design-system.md`; roxo
  `#8b5cf6` para elementos de IA.
- Tipos: `MediaItem { id, type: 'video'|'reference', url, title?, duration? }`.

## Abordagens consideradas
- **A) YouTube Data API v3 com chave gratuita — ESCOLHIDA.** `playlistItems.list`
  (50 por página, paginar) + `videos.list?part=contentDetails` para duração
  (ISO 8601 → segundos). Chave em `YOUTUBE_API_KEY`, restrita por referrer
  HTTP e à YouTube Data API. Cota 10k unidades/dia (~2 por playlist de 50).
  Escolhida por ser oficial, rápida e trazer duração.
- B) Player IFrame oculto + `getPlaylist()` + títulos via noembed: sem chave, mas
  sem duração, frágil e dependente de terceiro.
- C) Cloud Function com yt-dlp: exige plano Blaze (pago). Descartada.

## Classificação com IA
- **Uma chamada** Gemini por importação, com saída JSON estruturada
  (`responseMimeType: 'application/json'` + `responseSchema`).
- Entrada: lista `{videoId, title, channel, duration}`, as 5 etapas (id + título +
  nomes dos exercícios atuais como exemplo) e as flags agrupar/renomear.
- Saída: lista de grupos `{ stageId, name, items: [{ videoId, role: 'video'|'reference' }] }`;
  sem agrupar, cada grupo tem 1 item `video`.
- Validar a resposta: `stageId` inválido → `pratica`; vídeos ausentes na resposta
  entram como grupos próprios em `pratica`.
- **Fallback** (IA falhou, sem cota ou offline): mostra a revisão com tudo em
  "Aplicação na Música", 1 vídeo por exercício, nome = título, com aviso.

## Erros a tratar
- URL sem `list=` válido → mensagem inline.
- Chave ausente → item do menu mostra aviso "importação não configurada".
- Playlist privada/inexistente ou cota do YouTube esgotada → mensagem clara.
- Vídeos privados/removidos na playlist → ignorados.

## Decisões complementares (revisão do builder)
- **Exposição da chave aceita** pelo usuário ao escolher A: a chave vai no bundle;
  restrição por referrer + API limita abuso, e sem faturamento no projeto o pior
  caso é esgotar a cota gratuita diária (sem custo).
- "Aplicação na Música" é a etapa de id **`pratica`** (padrão do fallback/validação).
- *(decisão do agente)* Exercício novo via `addExercise(stageId, name, media, '')`.
  Cada `MediaItem`: `id = media-${Date.now()}-${i}`, `type` pelo `role`,
  `url = https://www.youtube.com/watch?v=<id>`, `title` = título do vídeo,
  `duration` do próprio vídeo (por mídia, não por exercício).
- *(decisão do agente)* Duplicados são por vídeo: itens "já na rotina" ficam
  desmarcados dentro do grupo; os demais do grupo seguem. Se o `video` do grupo
  for removido/desmarcado, a primeira `reference` restante vira `video`.
  IDs repetidos dentro da própria playlist são deduplicados ao ler.
- *(decisão do agente)* A IA é sempre chamada (a etapa sempre precisa ser
  classificada), mesmo com as duas opções desmarcadas. Com `canCall` falso, vai
  direto ao fallback sem `recordCall()`.
- *(decisão do agente)* Limite de 200 vídeos: lê os primeiros 200 e avisa
  "mostrando 200 de N". Uma única chamada à IA (200 títulos cabem folgado).

## Deixado ao implementador
- Nomes e divisão de arquivos (sugestão: `src/lib/youtube.ts`, função de
  classificação em `src/lib/ai.ts`, `src/components/PlaylistImportModal.vue`).
- Layout exato da revisão.
- Testes unitários para parsing de URL, parse de duração ISO 8601, detecção de
  duplicados e validação/fallback da resposta da IA (IA e fetch mockados).
- Atualizar `GEMINI.md`, `context/` e `.env.example` conforme `CLAUDE.md`.

## Ação manual do usuário (fora do código)
Criar a chave no Google Cloud Console (projeto `app-trilha-de-canto`), habilitar
YouTube Data API v3, restringir por referrer (domínio do app + localhost) e
colocar em `YOUTUBE_API_KEY`.
