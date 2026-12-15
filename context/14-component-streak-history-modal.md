# Contexto 14 — Componente: StreakHistoryModal (Ofensiva e Histórico)

> Substitui o antigo `StreakPanel.vue` (popover com grid de 30 dias), removido na v1.24.0.

## Arquivo: `src/components/StreakHistoryModal.vue`

Aberto pelo botão `.streak-pill` do `AppHeader.vue` (`openPanel === 'streak'`). Modal centralizado (Teleport para `body`), fundo desfocado, mesmo padrão de entrada/saída do `ReleaseNotesModal` em modo `latestOnly`. O clique-fora do header ignora o painel `streak`: o modal cuida do próprio fechamento (Esc, botão, clique no fundo).

## Estrutura
- **Cabeçalho:** chama SVG (`.flame.lit` com animação `blaze` quando há ofensiva), título "N dias de ofensiva" (verde quando ativo), frase de incentivo com o primeiro nome do usuário e linha "Recorde · total de dias praticados".
  - Hover/toque na chama solta uma rajada de 🔥/🚀 (`burst()`, 9 partículas, ~2,2–3,1 s, cooldown 1,4 s). Desligado em `prefers-reduced-motion` e com ofensiva 0.
  - Frase: `src/data/streakPhrases.ts` — 90 frases com `{nome}`; `phrasesForDay(iso)` dá 3 fixas por data (sem repetir em 30 dias); a cada abertura no mesmo dia alterna entre as 3 (`localStorage` `trilha-canto-streak-phrase`). `fillName` remove o vocativo quando não há nome.
- **Corpo:** grade `calendário (≤320px) | detalhe`. Só `.day` rola; o calendário fica sempre visível. No mobile (≤640px) empilha, calendário fixo em cima.
  - **Calendário mensal:** navegação de mês (do primeiro registro até o mês atual), dias praticados com faixa verde ligando dias consecutivos (`run-l`/`run-r`, sem atravessar a semana), ponto em hoje, futuros desabilitados. Teclado: setas movem o dia (roving tabindex), PageUp/PageDown trocam o mês, Esc fecha; nenhuma tecla vaza para os atalhos globais.
  - **Detalhe do dia:** "Hoje"/"Ontem"/data; fatos Etapas (x/5), Cards, Tempo ("Tempo treinado" com `real`; "Tempo estimado" ≈ com `durationFromCards`; nada nos mais antigos) e Sequência ("dia X de Y"); lista das etapas da rotina com check verde. Etapas com cards viram botão expansível ("N cards ⌄"), **sempre recolhidas** ao abrir e ao trocar de dia.

## Dados (`DayRecord`, ver contexto 08)
- `cards?: Record<nodeId, string[]>` — nomes dos cards concluídos no dia (foto), gravados por `App.vue` via `streakStore.syncToday(nodes, seconds, cards)`. Podados após 90 dias (`pruneCards`, `CARDS_RETENTION_DAYS`) para o documento `users/{uid}` não crescer.
- `real?: boolean` — `totalDuration` = soma dos treinos encerrados no dia (`sessions.refreshDay` → `setDayDuration`/`syncToday`). `durationFromCards?: true` sem `real` = dias anteriores à v6.2, em que era a soma dos vídeos dos cards; registros ainda mais antigos somavam a rotina inteira e não mostram tempo.

## Botão do header (`AppHeader.vue`)
`.streak-pill`: chama laranja tremulando (`flicker`) quando hoje já conta; número de etapas concluídas em verde; tooltip `.pill-tip` (hover com atraso 0,3 s e foco) "Recorde: N dias · M dias praticados no total".

## v3.0.0
Ofensiva global entre instrumentos; o detalhe do dia e o calendário mostram os instrumentos praticados (`DayRecord.instruments`) e o histórico é por trilha.
