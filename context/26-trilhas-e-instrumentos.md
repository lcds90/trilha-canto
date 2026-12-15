# Contexto 26 — Trilhas e Instrumentos (v4.0.0)

O app é **Trilha de Aprendizado Musical** (curto: "Trilha Musical"). Instrumentos: `Instrument = 'canto' | 'violao' | 'teoria' | 'piano'`.

## Modelo
- `Trail` (`src/types/index.ts`): `id`, `name`, `instrument`, `nodes: RoadmapNode[]`, `hidden`, `defaultKey?` e timestamps. Trilhas padrão: Canto Essencial, Violão Essencial, Teoria Musical (auto-semeadas) e uma 4ª, `piano-essencial` (Piano Essencial), que é oferecida mas não é auto-semeada (`src/data/trailTemplates.ts`); podem ser ocultadas e restauradas.
- Lógica pura em `src/lib/trails.ts` (`createDefaultTrail`, `createTrail`, `cloneTrail`, `restoreDefault`, `migrateLegacy`, `pickActiveTrail`); migrações de nós em `src/lib/nodeMigrations.ts`.
- Store `src/stores/trails.ts` (`useTrailsStore`): trilhas, instrumento e trilha ativos, `visibleByInstrument`, `activate`, `add`, `rename`, `duplicate`, `hide`, `remove`, `restore`, `updateNodes`, `openTrailsPage`. `routine.ts` agora é apenas uma fachada sobre a trilha ativa (seções/exercícios/celebração).
- Persistência local: `trilha-musical-trails:v1`, `trilha-musical-active:v1`; legado `trilha-canto-routine` migra automaticamente para "Canto Essencial".
- Firestore: `users/{uid}/trails/{id}` (sync debounced por trilha). **Breaking:** rotina antiga migra para esse caminho; `minAppVersion` = `3.0.0`.

## UI
- **v5:** a lista de trilhas (Minhas trilhas) vive na aba Planos (`/planos`, `PlansView.vue`, com `?instrumento=`); o launcher deixou de ser a página inicial. Ver contexto 29.
- `components/stage/InstrumentPicker.vue` na barra do Foco (`components/focus/FocusTools.vue`), primeiro item; atalho `I` (também na ajuda). Ícones em `lib/instrumentIcons.ts`; lógica em `lib/instrumentPicker.ts`.
- `TrailsPage.vue` ("Minhas trilhas"), `TrailCreatePage.vue` (do zero) e `TrailAiPage.vue` (com IA), todas em `FullPage`.
- `TrailLauncher.vue` (painel de escolha de trilha): renderizado pelo `FocusView.vue` no lugar do palco quando `launcherOpen` (`useStartScreen`: `launcherOpen`/`openLauncher`/`closeLauncher`). Abre sozinho no Foco quando não há horário por cumprir hoje e nada começou no dia (sem etapa concluída, sessão ativa ou trilha já escolhida; chave `trilha-musical-started-day:v1`). Com ele aberto, a `FocusBar` some. Não há mais botões "Continuar"/"Outra trilha" na barra. O `InstrumentPicker` mostra em cada instrumento a trilha com o contador de hoje `(feitas/total)`, sem listar etapas. A preferência "Sempre abrir na última trilha" e a chave `trilha-musical-start-last:v1` foram removidas (`useAppPrefs` apaga a chave antiga); a abertura agora é decidida por `focusOnOpen`.
- Módulos vocais (respiração, vocalize/afinação) só existem em trilhas de Canto (`CardForm`/`ExerciseModal`).

## IA
- `lib/trailAi.ts`: `buildTrailPrompt`, `generateTrail` (schema estruturado), `normalizeGeneratedTrail`, `fillVideos`. Limites: 500 caracteres de necessidade, 12 etapas, 8 cards.
- `AiQuotaHint.vue` mostra a cota sempre; `aiUsage.ts` expõe `NEAR_LIMIT_PERCENT = 90`: ações de IA ficam bloqueadas com uso diário >= 90% ou limite por minuto atingido.

## Ofensiva e histórico
- Ofensiva **global** entre instrumentos. Histórico por trilha: chaves `trilha/etapa` (`lib/historyKeys.ts`); `DayRecord.instruments` guarda a união por dia e o calendário os exibe.

## Afinador
- `TunerTuning = 'voz' | 'violao' | 'cromatico'` (`lib/tunerPrefs.ts`), salvo por instrumento (`tuningByInstrument`) e reativo à trilha ativa. `lib/guitarTuning.ts`: cordas `E2 A2 D3 G3 B3 E4`, `nearestString`, `nearestChromatic`. UI em `tuner/FreeTuner.vue`.
- O som de teclado/sintetizador do afinador está em `useSoundInstrument.ts` (antigo `useInstrument.ts`, renomeado para não colidir com o conceito de instrumento da trilha).

## Trocar trilha no seletor (v3.1.0)
- `InstrumentPicker.vue` mostra, na linha do instrumento ativo, a ação "Trocar trilha" (pill "Trocar" + tooltip no desktop, menu de 320px com borda `--line-strong` e sem blur; em ≤640px o seletor vira tela cheia abaixo do header — mede a borda do `<header>`, header sobe para z-index 45 via `.picker-open` e a classe `html.instrument-picker-open` esconde a `.mobile-bar` — com título "Instrumento" e pill "Trocar trilha" na linha ativa). Teclado: `↑ ↓` movem, Enter escolhe, Tab alcança "Trocar trilha" (abre `TrailsPage` filtrada, `trailsStore.openTrailsPage`), `← →` fecham a lista e seguem para a tela vizinha (`{ type: 'step' }` em `src/lib/instrumentPicker.ts`). Botão da barra em foco vira split com o nome da trilha (ver contexto 29); com o botão em foco e a lista fechada, só `↑ ↓` trocam de trilha (param nas pontas, sem andar nos cards); voltam a andar nos cards quando o foco sai dele.
- `PlaylistImportModal.vue` permite escolher o instrumento de destino; isso troca o instrumento ativo (os vídeos entram na trilha ativa).

## Piano e vitrine de login (v4.0.0)
- Novo instrumento `piano` e trilha `piano-essencial` ("Piano Essencial", 14 aulas, `trailTemplates.ts`). Não é semeada automaticamente: aparece como oferta com selo "Novo" para o usuário adicionar.
- Login com vitrine de todas as trilhas (`TrailShowcaseCard.vue`): a escolha fica em `src/lib/pendingTrail.ts` e é aplicada após entrar por `applyPendingTrail` (store de trilhas). Palco animado em `LoginStage.vue` (`src/lib/loginMotion.ts`). `minAppVersion` = `4.0.0`.
- Cards de teclado: ver `context/28-teclado-midi.md`.

## Itens e biblioteca (v6)

- `src/lib/items.ts`: `link` liga cards a itens (e migra `archived`), `dehydrate`/`hydrate` convertem entre a forma
  persistida (`{ id, itemId, completed, events }`) e o card completo usado em memória.
- Itens: `localStorage` `trilha-musical-items:v1` e `users/{uid}/items/{itemId}`. Biblioteca = itens sem referência.
- Identidade: card com uma única mídia do YouTube → `yt-<videoId>`; senão `it-<cardId>`. Duplicar cria item novo;
  duplicar a trilha mantém as referências.
- Segurança: cópia em `trilha-musical-trails:pre-items`; itens sobem antes das trilhas; falhando a gravação de um
  item, a trilha sobe completa. Exige as regras de `items` publicadas.

## Etapas editáveis (v6.1)

- `src/lib/stages.ts`: `toDrafts`/`applyDrafts` (mínimo 1 etapa; devolve os cards das excluídas).
- `StageListEditor.vue` (usado em `StagesDialog.vue` (diálogo no Foco; tela cheia pelo "..." em Planos), "Criar do zero" e "Criar com IA"); `routine.applyStages` aplica e
  permite "Desfazer".
- `RoadmapNode.repertoire`: marcador (no máximo um); ausente = descoberta por id/nome.
- IA: modos "IA decide", "Eu defino" e "IA sugere, eu ajusto" (este usa duas chamadas da cota).
- Etapas novas não têm canais curados, logo não recebem sugestões do dia.
