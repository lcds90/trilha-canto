# Histórico de Atualizações Recentes

## 6.3.2 — Treino de horário que atravessa a meia-noite (2026-12-15)

- `AgendaView.loadSessions` busca desde o dia anterior ao período: o registro fica na data de início do treino. `e2e/treino.spec.ts` usa relógio fixo e cobre o caso.

## 6.3.1 — Arrumação dos modais (2026-12-15)

- `EventDetail`: fechar (×) e editar horário (lápis) no topo; o rodapé só tem ações do treino e some quando não há nenhuma.
- `TrainingPrompt`: "Ver o que marquei" é link; `TrainingForm`: "Marcar etapa" na linha do nome da etapa.
- `UndoToast` acima do botão Praticar no celular; modais usam `--scrim` sem blur; `StagesDialog` com botões de raio 10px e largura alinhada ao título.
- Ícones SVG/CSS no lugar de `▸` e `✓` no detalhe do horário.

## 6.3.0 — Pendências da revisão de design (2026-12-15)

- `deleteTraining` devolve um "desfazer" (`restoreTraining`): regrava o registro, religa o diário e o humor; treino "extra" volta com id novo (o Google não reaproveita id excluído).
- `reportPending` avisa quando a gravação ou a atualização da Agenda ficou na fila, com "Tentar agora".
- Atalho `S` (botão `[data-training-toggle]` do Foco) e dica de primeira vez no `TrainingPrompt` (`trilha-musical-training-hint:v1`).
- `UndoToast` com região viva sempre montada; acervo usa o aviso global, nomes acessíveis por vídeo e leva o foco ao player; `SlotForm` não fecha no toque fora com mudanças.

## 6.2.1 — Ajustes da revisão de design (2026-12-14)

- Treino com menos de 1 min: os cards voltam aos pendentes e um aviso oferece "Continuar treinando". "Encerrar treino" com o treino esquecido (>= `FORGOTTEN_MS`) reabre a pergunta da hora (`useSessionTracker.askEnd`).
- `TrainingPrompt` no topo, com região `aria-live`; um só CTA amarelo de iniciar. "Desfazer" do aviso passou a ser neutro e a mensagem aceita 2 linhas.
- `FullPage` prende o foco, devolve-o ao fechar e aceita `beforeClose` (rascunho de etapas pede confirmação). `TrainingForm` não fecha no toque fora com mudanças e marca a etapa inteira.
- Repetir exercício é "+1" (`RepeatGlyph.vue` removido); alvos de toque de 40px; seleção neutra em "Criar com IA".

## 6.2.0 — Treino iniciado pelo usuário (2026-12-14)

- `minAppVersion` 6.2.0: versões antigas gravariam "Perdido" sobre um horário já treinado (não conhecem `eventId`).
- Fila: uma falha do Google segura só os envios à agenda (as gravações no Firestore seguem), e nada é enviado à agenda se a conta mudar no meio.
- Treino começa e termina por toque; o tempo é o real. Detalhes em `context/29-agenda-foco-diario.md` (*Treino*).
- Novos: `lib/training.ts`, `trainingSync.ts`, `outbox.ts`, `trailLink.ts`, `components/training/` (`TrainingPrompt`, `TrainingForm`), `composables/useCardDone.ts`.
- Removidos: `SlotSuggestion.vue`, `autoEnterSlot`, `startExtra`/`finishIfExpired`/`finishCompleted`, `classifySession`, `estimateMinutes`, `retrailSlot`.
- Ofensiva: `DayRecord.real` marca os dias com tempo treinado; os antigos seguem como estimativa.
- `calendarApi`: `getEvent`, `createSlot` com `id`/`description`, e "este e os seguintes" mantém a descrição.

## 6.1.1 — Tela cheia na troca de vídeo

- `CardDetail.vue` não usa mais `:key` no `YouTubePlayer`: destruir o iframe em tela cheia travava o botão do YouTube.
- `YouTubePlayer.vue` troca o vídeo no mesmo iframe (`loadVideoById` com `autoplay`, senão `cueVideoById`) e reemite `ready` para o card novo. Não reintroduzir a `:key`.

Este documento resume as melhorias, correções de bugs e evoluções de UI/UX aplicadas recentemente no projeto **Trilha de Canto**.

## Etapas editáveis (v6.1.0, 2026-12-14)
- Editor único de etapas na rotina e na criação de trilhas; ver `context/26-trilhas-e-instrumentos.md`.

## Biblioteca de itens (v6.0.0, 2026-12-12)
- Fim do `archived`: cards viram itens referenciados pelas etapas; ver `context/26-trilhas-e-instrumentos.md`.
- `minAppVersion` 6.0.0: versões antigas não leem referências.

## v5.12.0 — Repetir música e músicas no Novo horário (2026-12-12)
- `Exercise.loop` + botão "Repetir música" no `CardDetail` (`onEnded` volta ao início, sem auto-avanço).
- `SlotForm` (criação) escolhe/cria músicas; `AgendaView.linkSongs` liga ao evento criado. O Enter do campo é tratado no `onKey` (captura) do diálogo.

## v5.11.0 — Busca e inclusão rápida de músicas (2026-12-12)
- `EventSongs`: campo único no topo (busca sem acento; Enter marca a existente ou cria) e "Abrir repertório" (Foco na etapa).

## v5.10.1 — Detalhe do evento com tamanho fixo (2026-12-12)
- `.ed:has(.es)` com altura fixa; a lista de músicas ocupa o resto e troca com fade.

## v5.10.0 — Músicas nos eventos da Agenda (2026-12-12)
- Etapa `pratica` do canto renomeada para "Repertório" (templates e `normalizeNodes`).
- `lib/repertoire.ts` + `components/agenda/EventSongs.vue`: cards da etapa vinculados ao evento por `Exercise.events` (sem coleção nova).

## v5.9.0 — Começar pelo detalhe e revisão de layout da Agenda (2026-12-12)
- Celular: Dia/Semana/Mês, "+" (Novo horário) e preferências numa linha; título fluido; sem a frase de ajuda do relógio.
- Visão Dia sem o tingimento de "hoje"; em larguras médias as ferramentas alinham à direita.
- Desktop: o SVG do relógio preenche a área livre, centralizado.
- Sem preferência, a Agenda abre em Dia · Relógio em qualquer tela (saiu a memória `trilha:agenda-dia`).
- `EventDetail`: horário de treino em andamento oferece Começar/Continuar (`enterSlot`, exportado de `useSessionTracker`).

## v5.8.0 — Visualização inicial da Agenda (2026-12-12)
- Perfil › Agenda › "Abrir a Agenda em" (`useAppPrefs.agendaView`, por aparelho): Dia Relógio/Grade, Semana ou Mês; sem escolha, dia no celular e semana no desktop.
- O formato do dia (Relógio/Grade) passou para o grupo do "Hoje": ícones com `v-tooltip` no desktop, texto no celular.
- A grade rola para as 07:00 também ao trocar de visão ou voltar do Relógio/lista (`ResizeObserver` em `AgendaCalendar`).
- Celular: `.ag-view` ocupa a altura da tela (`App.vue`), `.ag-head` fixo e rolagem só no corpo.

## v5.7.0 — Agenda no celular, detalhes do horário e Novidades acumuladas (2026-12-12)
- `EventDetail.vue`: toque em qualquer evento (inclusive pessoal ou offline) abre os detalhes; edição passa por "Editar horário". `AgendaEvent` ganhou `description` e `location`.
- `AgendaList.vue`: em ≤768px, Semana é lista por dia e Mês é calendário com pontos + lista do dia; a vue-cal segue montada (oculta) para carregar o período. Nesse modo não há arrastar.
- `notesBetween` (`releaseNotes.ts`): o modal pós-atualização lista tudo desde a versão vista; `/version.json` publica `history` para a tela de atualização fazer o mesmo (`notes` fica para clientes antigos).
- Ordem dos controles: Dia/Semana/Mês antes de Relógio/Grade.

## v5.6.0 — Acervo em lista única e animações (2026-12-12)
- "Sugestões", "Favoritos" e "Biblioteca" viraram uma lista: Sugestões de hoje + Histórico; busca e **Salvos** (marcados ∪ na rotina) em "Resultados".
- `VideoCard.vue` substitui o card duplicado: sem Assistir/Fechar, compacto no Histórico, player com `playsinline` e mínimo de 200px.
- Animações: `composables/useCardStagger.ts` (cascata dos `[data-card]` na Rotina e no Acervo), `AnimatedNumber.vue` nas contagens e altura animada ao recolher/expandir a lista no celular; tudo desligado com `prefers-reduced-motion`.
- `composables/listMotion.ts`: saída e entrada de card, pulso em editar/arquivar, FLIP ao reordenar, abertura de "Filtrar"/"Canais", fade do aviso e do formulário; o card compacto cresce ao virar player.
- "Pronto" volta ao topo da lista; "Todas as etapas" virou chip; tooltips da Rotina e o aviso sobre o player preto legíveis no tema claro.
- Lógica pura em `librarySearch.ts`: `withToday`, `withRoutine`, `toHistory`, `routineCards`.
- Vídeo de card arquivado continua em Salvos, com "Desarquivar". Ícones nos títulos, tooltip no filtro e "Canais" sem rolagem horizontal.

## v5.5.0 — Foco: escolha da trilha e mapa que cabe na tela (2026-12-12)
- `FocusView` abre o `TrailLauncher` sozinho sem horário pendente e sem nada iniciado no dia (`useStartScreen.startedToday`); saíram "Outra trilha" e "Continuar".
- Botão de trilha em foco: `↑ ↓` trocam de trilha; `InstrumentPicker` mostra o progresso de hoje e a ajuda de teclas.
- `StageMapPath` aperta o espaçamento (`fit`/`space`) para caber no painel e no sheet; `TrailsPage` reorganizada no celular.

## v5.4.0 — Atalhos, Agenda no Foco e progresso na trilha (2026-12-12)
- Atalhos: `1`–`4` abas, `← →` barra do Foco, `↑ ↓` cards.
- Google Agenda: token (~1 h) em `localStorage`, `login_hint`, Conectar/Reconectar na `TodayTimeline`, header COOP no dev server.
- Progresso de hoje saiu do `AppHeader` e foi para o mapa (`StageMap`/`StageMapPath`).
- Trilhas: `toCloudTrail`/`fromCloudTrail` evitam lista aninhada no Firestore.
- Mobile: selects no `FreeTuner`, barra do Foco centralizada, tooltip da ofensiva sem rolagem horizontal.

## v5.3.0 — Barra do Foco (2026-12-12)
- `components/focus/FocusBar.vue` (renderizada pelo `App.vue` em `foco`/`afinador`/`metronomo`) junta `FocusTools.vue` (instrumento, telas, atalhos `1`/`2`/`3`/`I`) e `FocusSession.vue` (horário, sugestão, `useSessionTracker`; só no Foco, sem launcher).
- O `AppHeader` fica com marca, abas, ofensiva, atalhos e avatar. `lib/shortcuts.ts`: `isFocusArea`, `shortcutBlocked`.
- `TodayTimeline.vue`: botão "Hoje (n)", lista sobreposta, fechada por padrão (Esc/clique fora fecham).
- Ordem da linha: ferramentas │ Hoje (n)/Conectar + frase │ botões; "Nenhum horário de treino por vir" só com a agenda conectada.
- Fix: `AppTabs.vue` mede o destaque de novo quando as abas mudam de tamanho (`ResizeObserver`).
- Desenho e plano em `docs/superpowers/`.

## v5.2.2 — Trilhas padrão não semeadas sobrevivem ao sync (2026-12-12)
- `trails.ts` `syncFromCloud`: trilhas locais ausentes da nuvem (inclusive padrão não semeadas, como Piano) são preservadas e sobem, em vez de só `origin !== 'default'`. Antes, a trilha de Piano sumia e o histórico mostrava "Trilha removida".

## v5.2.1 — Acabamento da revisão de design (2026-12-12)
- `DiaryView.vue`: erro de carga com "Tentar de novo" (sem a mensagem de vazio junto) e vazio por filtro com "Limpar filtros" (`hasFilters`), separado do diário vazio.
- `PianoKeyboard.vue`: Enter/Espaço tocam a tecla focada (`kdown`/`kup`, sem repetição, solta no `blur` e ao desmontar).
- `FocusView.vue`/`NextSlotCountdown.vue`: "Treinar outra trilha" (link neutro) e "Encerrar treino" numa linha `.row`; `.idle` em linha com `flex-wrap`.
- `CalendarSettings.vue`: Conectar/Reconectar com `.btn.primary` (amarelo); `AgendaClock.vue`: legenda `.hint` de como ler o relógio.
- Easing: removido o overshoot de `.pop`, `saved-boing`/`saved-slide`/`saved-leave` (`CardDetail.vue`) e `pill-hop` (`StageView.vue`), agora ease-out expo. Sem sombra de elevação no hover de `AgendaEventCard`. Textos < 12px passam a `--fs-caption`; `--font-body` e o `color-scheme` fixo dos campos saíram. `TrailsPage`: "trilhas de prática".
- Fora do escopo, de propósito: compactar a barra de abas no celular (ao praticar ela já some) e unificar Planos/Trilhas/Treino; rótulos "Entrar" mantidos (e2e).

## v5.2.0 — Revisão de design: Agenda, relógio, diário e tokens (2026-12-12)
- Revisão (`/impeccable critique`) de todos os componentes alterados desde `cb59e28`; plano em 7 passos aplicado. Detalhes por área em `context/29-agenda-foco-diario.md`.
- **Mobile da Agenda:** `.ag-tools` quebra linha (<768px), alvos de 44px; formato do dia sem escolha salva abre em Grade no celular (relógio no desktop). Alvos mínimos de 40px em Agenda, SlotForm, Diário, Foco, header e interruptores (área de toque por `::before`).
- **`AgendaClock.vue`:** 4 quadrantes de 6 h em tons de superfície (`--surface-0/2`, mistura com `--line-2`, `--surface-1`), divisórias nos eixos 00/06/12/18, sem estrelas/brilho/anel colorido; "agora" em `--accent-ink`; X de "perdido" além do tique de "feito" e selo de estado na lista mobile; `role="group"` no SVG. No celular some o texto pequeno do anel (`.meta`, `.in`) e o relógio central/horas sobem de tamanho.
- **Regra da uma luz:** abas, segmentados, chips e filtros com seleção neutra (`surface-2` + `--text-muted`); amarelo só no item ativo e na ação principal. `TrailLauncher` sem blobs, pulso, `backdrop-filter` e overshoot. Mapa único de status (feito/parcial verde, perdido e offline neutros; roxo só IA). `#ffe500`/`#f87171` dos arquivos tocados viraram tokens.
- **Robustez:** `useFocusTrap.ts` (`trapTab`, chamado dentro do keydown dos diálogos; `SlotForm` o desliga com o diálogo de escopo aberto); `JournalPromptModal` não descarta texto ao tocar fora e não foca o textarea em `pointer: coarse`; `useUndo` ganhou `notify(msg, action?)` (aviso sem/ com ação) e `UndoToast` só mostra botão quando há ação; excluir horário avulso oferece "Desfazer"; `TrailLauncher` avisa o treino extra com "Tentar de novo"; repetição semanal exige 1 dia.
- **Humor:** `MoodFace.vue` (SVG) e `lib/moods.ts` (`MOOD_LABELS`, `moodColor`: escala de dados derivada dos tokens, rosa → neutro → verde); o cartão selecionado e o rótulo usam `--mood`.
- Copy: aviso do Google antes do botão Conectar e só desconectado; avatar com "Abrir perfil e ajustes"; `mode-nav` só mostra "Foco" nas telas cheias (volta).

## v5.1.3 — Afinador e Metrônomo só no Foco (2026-12-12)
- `AppHeader.vue`: `inFocusArea` (rotas `foco`, `afinador`, `metronomo`) controla o grupo `.mode-nav` (com `<Transition name="mode-fade">`, só opacidade, desligada sob `prefers-reduced-motion`) e os atalhos `1`/`2`/`3`. As telas cheias mantêm o grupo para permitir voltar.
- A ajuda (`H`) fora do Foco omite "Ferramentas" e as teclas `1`/`2`/`3`, Espaço, `←`, `→`, `C`, `E` (`shortcutGroups`). `M`/`T`/`V` já viviam no `StageView`, montado só no Foco.

## v5.1.1 — Piano responsivo (2026-12-12)
- `PianoKeyboard.vue`: `.kb-scroll` com `container-type: inline-size` (a largura do teclado não empurra o layout); tecla branca `clamp(36px, 100cqi / N, 56px)` e altura `clamp(130px, 30cqi, 200px)`; faixa por props `low`/`high` (padrão C3–C6).
- `MidiPracticeModule.vue` calcula a faixa (`keyRange`) pela extensão dos passos, em teclas brancas e com mínimo de uma oitava; toque livre mantém C3–C6.
- Teclas têm `touch-action: none`, então a rolagem é por setas ‹ › (uma oitava) e o teclado acompanha a nota esperada (`prefers-reduced-motion` respeitado).
- `CardDetail.vue` (901–1200px): `.midi` ocupa as duas colunas, numa 4ª linha da grade.
- `TodayTimeline.vue`: ícone e link "Conectar Google Agenda" menores e com cor discreta.

## v5.1.0 — Ícones do dia (2026-12-11)
- O logo do cabeçalho e o favicon mostram o instrumento do momento: sessão ativa → horário em andamento → próximo horário de hoje → 🎶. Sem rótulo para o 🎶; com horário, `aria-label`/`title` no `.brand` (`Agora: Violão`, `Hoje às 19h: Piano`, `Agora: Violão · 18:45: Piano`).
- Sobreposição: se o próximo horário começa antes do fim do atual, os dois ícones aparecem em profundidade e trocam de lugar em `progress = 0.5` (janela `APPROACH_MS` de 10 min). No máximo 2 ícones.
- Fonte única dos desenhos: `src/lib/logoArt.ts` (`LOGO_FIGURES`, `LOGO_FRAME`, `renderLogoSvg`). `AppLogo`, favicon e `scripts/generate-icons.mjs` leem dali; `instrumentIcons.ts` deriva do traço. Decisão pura em `src/lib/logoState.ts` (`resolveLogoState`).
- `useClock` (um só `setInterval` de 30 s) alimenta `useLogoState` e `useSessionTracker`; `useDynamicFavicon` só regrava o `href` quando o ícone da frente muda.
- O ícone instalado passa a ser o 🎶: `npm run icons` gera `public/icon.svg`, os PNGs e o `favicon.ico`. Há um teste garantindo que `icon.svg` é exatamente a arte do 🎶.
- Agenda entra na família (`LogoFigure.vue` no cartão "Conectar Google Agenda", traço na aba).
- Armadilha: nas figuras SVG, não aplicar `transform-origin`/`transform-box` por CSS em elemento que tem atributo `transform` (desloca a figura em repouso); envolver num `<g>` e animar o `<g>`.

## v5.0.0 — Agenda, Foco, Diário, Perfil e Planos (2026-12-11)
- Breaking: a página inicial passa a ser a Agenda e o menu do avatar vira a página Perfil. O launcher (`TrailLauncher.vue`) deixou de ser a página inicial: virou um painel aberto a partir do Foco por "Treinar outra trilha" (`useStartScreen.ts` só expõe `launcherOpen`/`openLauncher`/`closeLauncher`). A preferência "Sempre abrir na última trilha" e a chave `trilha-musical-start-last:v1` foram removidas (`useAppPrefs` apaga a chave antiga).
- Abas `/agenda`, `/foco`, `/planos`, `/diario`, `/perfil` (`AppTabs.vue`), atalhos `A`/`F`/`P`/`D` e `1` agora vai ao Foco.
- Integração com o Google Agenda (agenda `Trilha Musical`, 3 escopos, token só em memória, cache de 5 min offline), sessões e totais no Firestore (`sessions`, `journal`, `stats`). Ver `context/29-agenda-foco-diario.md`.
- Nova variável `GOOGLE_CLIENT_ID` (sem prefixo `VITE_`, para a Vercel). v5.1.2: `GOOGLE_CLIENT_ID` entra no `envPrefix` do `vite.config.ts`; sem isso o Vite não a expunha e a Agenda ficava `unavailable`.

## v4.1.0 — Página inicial de escolha de trilha (2026-12-10)

- `src/components/TrailLauncher.vue`: página inicial após o login (rota `/`), trilhas visíveis agrupadas por instrumento, destaque da última (`activeTrail`), progresso do dia, entrada escalonada e clique com ripple + saída animada antes de `trails.activate()`; respeita `prefers-reduced-motion`.
- `src/composables/useStartScreen.ts`: preferência `alwaysLast` (localStorage `trilha-musical-start-last:v1`, só local) e estado `launcherOpen` (aberto a cada abertura do app, salvo com `alwaysLast`).
- `AppHeader.vue`: toggle "Abrir na última trilha" (mesmo estilo da Voz do coach) e item "Página inicial" no menu da conta.

## v4.0.0 — Trilha de piano com MIDI e nova entrada (2026-12-09)
- Instrumento `piano` e trilha Piano Essencial (14 aulas, oferta "Novo", nunca semeada sozinha).
- Cards `kind: 'midi'` (`MidiPracticeModule.vue`, `PianoKeyboard.vue`, `midiExercise.ts`, `midiPractice.ts`): correção nota a nota por teclado MIDI, piano na tela ou microfone. Ver `context/28-teclado-midi.md`.
- Login com vitrine de trilhas e pré-seleção (`pendingTrail.ts`, `TrailShowcaseCard.vue`, `applyPendingTrail`) e palco animado (`LoginStage.vue`, `loginMotion.ts`).
- Breaking: `minAppVersion` = `4.0.0`; clientes 3.x são forçados a atualizar.

## v3.1.0 — Curadoria por instrumento e ajustes de UX (2026-12-07)
- `CuratorPanel.vue`: abas Canto/Violão/Teoria (`kind`); etapas vêm de `pickActiveTrail` do instrumento; lista só os canais do tipo; "Adicionar canal" vira combobox (↓/↑, →/Enter) que sugere canais ainda fora do tipo e mescla as etapas. "Regerar" usa as etapas da trilha ativa.
- `InstrumentPicker.vue`: ação lateral "Trocar trilha" (ícone + tooltip no desktop, por extenso no mobile), alcançável por →/← (`pickerKeyAction` ganhou `{ type: 'side' }`) e Enter; emite `trails` → `openTrailsPage`.
- `PlaylistImportModal.vue`: "Importar para" (instrumento) chama `trailsStore.setInstrument` antes de ler; tipos sem trilha visível ficam desabilitados.
- `SuggestionsTab.vue`/`LibraryTab.vue`: etapa sem canal ativo e sem vídeo no acervo esconde busca e abas e mostra estado vazio com CTA que abre a Curadoria via `useCuratorRequest` (novo composable, observado no `AppHeader`).
- `StreakHistoryModal.vue`: emojis da ofensiva com `z-index` acima da `.fp-bar` e trajetória menor.
- Cores fixas `#ffe500`/`--surface-3` trocadas por tokens (`--accent-*`, `--inverse-*`, `--shadow-pop`).

## v3.0.0 — Trilha de Aprendizado Musical (2026-12-07)
- Renomeado; multi-instrumento (Canto/Violão/Teoria), seletor + atalho `I`, várias trilhas em `users/{uid}/trails/{id}` com migração automática, Minhas trilhas, criar do zero e com IA (bloqueio a partir de 90% da cota), treino de intervalos, afinador Violão/Cromático, ofensiva global com instrumentos no calendário. `minAppVersion` = 3.0.0 (BREAKING). Ver contextos 26 e 27.

## Scroll e contagem do Praticar em cards de vídeo (2026-12-06)

- `StageView.vue`: o watcher que rola até o card ativo ao trocar de card ignora a rolagem quando o vídeo (`[data-practice-video]`) está visível na tela — o usuário continua na visão do vídeo.
- `player.ts`: novo `videoDuration` (duração real lida do YouTube em `CardDetail.vue`, zerada ao trocar de card). `usePractice.timerLabel` mostra a contagem regressiva `duração − videoTime` em cards de vídeo (fallback: duração salva na mídia; depois, timer do metrônomo).

## Páginas em tela cheia (`FullPage`), tooltips e ajustes da Curadoria (2026-12-06, v2.3.0)
- `src/components/FullPage.vue`: casca comum (Voltar, Esc, trava de scroll, slots `aside`/`footer`) usada por Ofensiva, Importar playlist, Curadoria e Novidades; foco inicial vai ao Voltar quando `autofocus` não é passado.
- `src/directives/tooltip.ts`: diretiva de tooltip para botões.
- `CuratorPanel.vue`: slot da cota reservado no cabeçalho (placeholder "—", sem layout shift), `<meter>` trocado por barra própria (`.bar`, verde/vermelho ≥80%), chips ativos com tint suave e `.btn-primary:disabled` neutro; sem autofocus no stepper.

## Praticar → vídeo, footer fixo nas telas cheias e escolha de microfone (2026-12-06, v2.2.0)
- `StageView.practiceFromBar`: ao **iniciar** a prática, rola até `[data-practice-video]` (`.video-box` do `CardDetail`), com `scrollMarginTop` = altura do `.app-header` sticky + 12px; `prefers-reduced-motion` → scroll instantâneo.
- `src/components/FullscreenNav.vue`: voltar ("Lições") + título + slot. Desktop = header; ≤900px = rodapé fixo (estilo `.mobile-bar`, `safe-area-inset-bottom`). Usado por `TunerFullscreen` (slot com Livre | Vocalizes) e `MetronomeFullscreen`; as views ganham `padding-bottom` no mobile.
- Microfone: `src/lib/micDevice.ts` (puro: `toMicOptions`, `resolveDeviceId`), `useMicDevices.ts` (lista + `devicechange` + `localStorage['mic-device-id']`, por aparelho), `usePitchTracker({ deviceId })` com `deviceId: { exact }` e fallback ao padrão em `OverconstrainedError`/`NotFoundError`; trocar durante a escuta reinicia a captura. `tuner/MicSelect.vue` só aparece com 2+ mics (FreeTuner ao lado do botão do mic; Vocalizes em "Ajustes do microfone").

## Biblioteca de vídeos por etapa (2026-12-06)
- Nova coleção `ytLibrary/{videoId}` (o videoId é a chave, então não há duplicatas), biblioteca dentro da guia Acervo (antiga Sugestões) (seletor Sugestões | ★ Favoritos | Biblioteca + switch "Todas as etapas") com busca sem acento e favoritos, moderação de vídeos da comunidade no `CuratorPanel` e filtro anti-repetição de 30 dias na geração diária. Ver contexto 25.

## Anotações editáveis no painel com salvamento automático (2026-12-05)
- `CardDetail.vue`: o painel `notes` usa `RichTextEditor variant="inline"` com rascunho local; `useDebouncedSave` (`src/composables/useDebouncedSave.ts`, 1,2s) grava via `routineStore.updateExercise` uma vez quando a digitação para, e faz `flush` em `focusout`, troca de card, `visibilitychange` (hidden), `pagehide` e `onUnmounted`. Texto igual ao salvo não grava.
- Slot `#actions` do painel: "Salvando…" (lápis + pontinhos) enquanto há pendência, depois "Salvo!" verde com check desenhado e confetes por 4s; `aria-live` "Anotações salvas"; respeita `prefers-reduced-motion`.
- `RichTextEditor.vue`: prop `variant` (`full` no `CardForm`, `inline` no painel: sem caixa, barra B/I/Título/Lista abaixo do texto só com `:focus-within`). Barra com ícones SVG, botões 40px sem borda, ativo neutro (sem amarelo), `aria-pressed`/`aria-label`, `role="toolbar"`. "- " vira lista (atalho do StarterKit).

## Modos em tela cheia: afinador e metrônomo (2026-12-05)
- Rotas `/afinador` e `/metronomo` com ícones no `AppHeader`; `App.vue` escolhe a tela por `route.name` (contexto 15).
- Afinador livre multi-naipe com teclado na tela, MIDI e piano em samples (contexto 24); metrônomo ampliado (contexto 22); cache `piano-samples` (contexto 23).
- Novos: `src/views/`, `src/components/tuner/`, `src/lib/{notes,midi,pianoSamples,tunerPrefs}.ts`, `src/composables/{useInstrument,useMidiInput,useTunerTarget}.ts`, `scripts/fetch-piano-samples.sh`, `public/audio/piano/`.

## Modal de ofensiva com histórico (2026-12-05)
- `StreakPanel.vue` (popover com 30 dias) substituído por `StreakHistoryModal.vue` (contexto 14): calendário mensal fixo + detalhe do dia rolável, cards por etapa expansíveis, frases de incentivo (`src/data/streakPhrases.ts`) e rajada de emojis na chama.
- `DayRecord` ganhou `cards` (podados após 90 dias) e `durationFromCards`; o tempo do dia passou a somar só os vídeos dos cards concluídos (antes somava a rotina inteira, inclusive não feitos/arquivados). `exerciseDuration` extraída em `routine.ts`.
- `AppHeader.vue`: chama acesa/tremulando, contagem de etapas em verde e tooltip `.pill-tip` com recorde/total.

## Filtro/arquivamento de cards e cabeçalho compacto (2026-12-05)
- `CardList.vue`: filtro persistido em `localStorage` (`trilha-canto:card-filters`: hideDone, archived, video/media exclusivos) e arquivar com desfazer (`routineStore.setArchived`, campo `archived` em `Exercise`); modo de edição ignora o filtro.
- `StageView.vue`: no desktop (≥901px) o `.stage-head` ficou compacto; `.progress-txt` removido, a contagem virou `.progress-tip` (tooltip em hover/focus da barra) e entra no `aria-label` dos segmentos. Badge da aba Sugestões removido.
- `SuggestionsTab.vue`: `.sugg-count` ("N sugestões novas hoje") teleportado acima de "Canais".
- `StageMap.vue`: trilho recolhido usa `.rail-tip` (Teleport, `position: fixed`, por causa do `overflow` do painel) no lugar de `title`.

## Prática em tela cheia e painéis reordenáveis (2026-12-05)
- **Sem scroll de página (desktop ≥901px):** `.stage` fica `overflow: hidden` na altura do `.app-body`; `.cols`/`.col-list`/`.col-main`/`.main-inner` em cadeia flex com `min-height: 0`. A lista rola sozinha (não é mais `sticky`); `.main-inner` mantém `overflow-y: auto` só como rede de segurança, com scrollbar oculta. Mobile (≤900px) inalterado.
- **Palco fixo + coluna de apoio (`CardDetail.vue`):** grade `1fr | clamp(260px, 30%, 380px)`. Esquerda: `PracticeToolbar section="head"` (cabeçalho do card, Editar, Praticar) + vídeo (`flex: 1`, mín. 200px) + barra de progresso, ou foto de referência. Direita: painéis `metronome` (`PracticeToolbar section="meters"`: timer, Cadência, BPM, ajustes), `notes`, `markers` (só vídeo), `media` (só foto) e `tuner` (slot, só na etapa vocalizes). Entre 901–1200px o cabeçalho ocupa a largura toda e vídeo/painéis dividem a linha de baixo. No mobile `.stage-col`/`.aside` viram `display: contents` e a barra segue inteira (`section="all"`), na ordem antiga.
- **`PanelFrame.vue`:** moldura com alça (arraste por Pointer Events; `Alt+↑/↓` no teclado), setas ↑/↓ visíveis no hover/foco, botão recolher; cabeçalho nunca encolhe. Anúncio `aria-live` da nova posição.
- **`usePanelLayout.ts`:** singleton com `{ order, collapsed }` em `localStorage` `trilha-canto-practice-panels:v1` (um layout para todos os cards); `normalize` descarta IDs inválidos e acrescenta novos no fim; `step` troca só entre painéis visíveis. "Restaurar ordem padrão" aparece quando o layout difere do padrão.

## Lista da etapa: bloco fixo, dica em popover e largura ajustável (2026-12-05)
- **Bloco fixo (`StageView .list-sticky`):** abas Rotina | Sugestões + cabeçalho da lista num único bloco `position: sticky` com fundo translúcido (`--bg` 82%) e `backdrop-filter: blur(12px)`. O cabeçalho do `CardList` ("Exercícios · N" / "Editar rotina") e o "Canais" do `SuggestionsTab` são levados para `#list-sticky-head` via `<Teleport defer>`. A lista de canais aberta rola por dentro (`max-height: min(240px, 35dvh)`).
- **Dica do dia (`DailyAdvice.vue`):** saiu do pé da lista e virou botão-lâmpada ao lado do título da etapa que abre um popover nativo (`popover`/`popovertarget`, posicionado em JS sob o botão). A dica só é buscada ao abrir (no máximo uma vez por etapa), economizando cota da IA; fecha ao trocar de etapa. Oculta no modo de edição.
- **Largura da lista (desktop ≥901px):** alça `.list-resizer` (`role="separator"`, arrastar, setas ±24px / Shift ±80px, Home/End, duplo clique restaura) entre lista e prática. Largura 300–640px (padrão 360), salva em `localStorage` `stage-list-width`, e nunca acima de 50% da área. Cards de `CardList` e `SuggestionsTab` em grade `auto-fill, minmax(260px, 1fr)`.

## Release notes no app — "Novidades" (2026-12-05)
Item **Novidades** no menu da conta (antes de "Sair") abre `ReleaseNotesModal.vue` (tela cheia, mesmo padrão do `CuratorPanel`), listando `RELEASE_NOTES` de `src/data/releaseNotes.ts` com a versão atual (`__APP_VERSION__`) destacada. Após uma atualização, se houver nota para a nova versão, o modal abre sozinho uma vez e o item mostra um ponto amarelo até ser visto (`localStorage` `trilha-canto-seen-version`); na primeira instalação não abre.

- **Após atualizar:** o modal abre uma única vez em modo `latestOnly` (só a versão mais recente, título "O que há de novo"); ao fechar grava a versão vista e não abre mais. Pelo menu, mostra o histórico completo.
- **Tela de atualização (`ForceUpdateScreen`):** o plugin `appVersionManifest` (`vite.config.ts`) inclui `notes` (itens da versão publicada) em `/version.json`; `useForceUpdate` expõe `latestNotes` e a tela mostra "O que há de novo" antes do botão Atualizar. Pré-visualização em dev: `/?nova-versao`.

**Regra:** todo commit `feat:`/`fix:` na `main` que incrementa a versão deve adicionar uma entrada em `src/data/releaseNotes.ts` (mais recente primeiro) com a mesma versão do `package.json` e texto voltado ao usuário; `src/data/releaseNotes.spec.ts` garante isso.

**Itens tipados (2026-12-07):** `ReleaseItem = { kind: 'feat' | 'fix'; text }` (texto puro ainda é aceito como legado, sem cor). `ReleaseNoteItem.vue` renderiza o item com marcador e etiqueta verde (`--ok`, "Novo") ou vermelha (`--danger`, "Correção"); usado em `ReleaseNotesModal.vue` e `ForceUpdateScreen.vue`. `useForceUpdate` valida os itens de `/version.json` com `parseReleaseItems`. Todas as entradas antigas foram tipadas.

## YouTube: metadados, saúde, capítulos e sugestões curadas (2026-12-05)
Orçamento compartilhado de cota (`ytQuota`, teto 9.000), cache `ytVideos` + fallback oEmbed/iframe, auto-preenchimento e capítulos no CardForm, selo de vídeo indisponível, contexto de vídeo na IA, atualizar playlist importada, guias Rotina | Sugestões com sugestões diárias (`ytDaily`) a partir de canais curados e painel "Curadoria de canais" (CRUD só admin). Regras em `firestore.rules`. Spec: `docs/superpowers/specs/2026-12-05-youtube-curadoria-design.md`.

## Importar playlist do YouTube (2026-12-05)
Novo fluxo no menu do avatar: link da playlist → Data API v3 → classificação Gemini (uma chamada, JSON schema) → revisão → `addExercise`. Spec: `docs/superpowers/specs/2026-12-05-importar-playlist-design.md`.

## 1. Correções do Player de Vídeo e Carrossel
- **Bug da Tela Preta**: Resolvido o problema de transição de vídeos do YouTube no carrossel. O componente `YouTubePlayer.vue` agora recebe uma `:key="currentVideoId"` para forçar a reconstrução do iframe ao trocar de vídeos, permitindo que a API do YouTube seja inicializada de forma limpa.
- **Remoção de Pontos do Carrossel**: A interface antiga de paginação via "bolinhas" foi removida. Em vez disso, inseriu-se um contador minimalista diretamente no título da seção em `.active-info` (ex: \`Vídeo 1 / 3\`).
- **Ajuste de CSS (Iframe)**: Corrigido o bug onde o iframe do YouTube não ocupava os 100% do container devido à perda de atributos `data-v` do Vue; foi implementado um `.youtube-wrapper :deep(iframe)` definindo width/height totais.

## 2. Refatoração do `PlayerControls.vue`
- O controle de alternância "Avançar automaticamente", botões de play e slider de volume foram agrupados num único container limpo (\`.controls-card\`), eliminando as bordas soltas de "toggles".
- O controle de volume agora tem barra cinza, e o ícone de áudio atua como botão de Mudo com fallback para o último volume ativo.
- O botão manual "✅ Concluir Sessão Diária" foi completamente removido. O disparo da conclusão da sessão agora ocorre automaticamente via um \`watch\` em \`routineStore.isAllCompleted\`.
- O layout de progresso na barra lateral foi polido. Ao atingir 100%, a barra se torna um gradiente verde pulsante, e o título se altera dinamicamente para "Sessão concluída 🚀" com animação bounce. O container `.progress-section` ganha um brilho sutil.
- Removida a classe genérica \`.completed-text\` de textos que ficavam verdes para preservar um alto contraste em branco, focando a coloração verde nos ícones e barras de progresso.
- Criada uma barra de rolagem minimalista personalizada no \`player-sidebar\`, além de fixar \`overflow-y: scroll\` para não haver shifts indesejados no layout.

## 3. Navegação por Query Parameters
- Sincronização bidirecional de URL implantada sem necessidade de \`vue-router\` intrusivo. Os parâmetros \`?section=1&exercise=1\` refletem e determinam os índices \`activeNodeIndex\` e \`activeExerciseIndex\`.
- Adição da query string \`&isEdit=true\` que automaticamente inicializa a aba de edição para aquela seção.
- O estado reage a interações na UI (atualizando a barra de endereços dinamicamente via \`replaceState\`) e vice-versa.

## 4. Melhorias do Modo de Edição
- A seção inteira de edição recebeu um \`input\` permitindo que o título geral da seção (e.g. "Respiração e Suporte") possa ser customizado.
- Foi implementado um botão **Restaurar padrão** (🔄) capaz de resetar a seção ativa recuperando dados do \`DEFAULT_NODES\` original do \`routineStore.ts\`, caso o usuário queira restaurar os exercícios originais.

## 5. Nova Feature: IA e Conselho do Amigo (Firebase/Firestore)
- Introdução do componente \`DailyAdvice.vue\` para exibir dicas diárias usando o Gemini via \`firebase/ai\`.
- Para poupar cota diária (Spark Plan), as mensagens são registradas no **Firestore** sob uma coleção \`daily_advice\` com a chave sendo a data do dia corrente (\`YYYY-MM-DD\`). O app só consome IA se o campo da dica do dia não existir.
- **Fluxos do Conselho**:
  - **Welcome (No Params)**: Se o usuário abrir o app sem selecionar nenhuma seção, é verificado o estado da ofensiva (Streak), dando as boas-vindas para iniciantes, parabenizando por ter praticado hoje, ou encorajando se já tiver uma ofensiva.
  - **Contextual por Seção**: O prompt da IA recebe o objeto \`RoadmapNode\` inteiro, sabendo os nomes exatos dos exercícios da etapa selecionada e, opcionalmente, enfatizando vídeos.
- O \`DailyAdvice\` foi reposicionado para o conteúdo expansível (\`.collapsible-content\`) do \`player-sidebar\`, abaixo do calendário da ofensiva, junto de um ícone brilhante (\`✨\`) de notificação caso não tenha sido lido.

## 6. Lógica Refinada da Ofensiva (Streak)
- Textos de pluralização arrumados (1 dia / 2 dias).
- Correção crítica no "Reset Diário": Anteriormente os itens da checklist ficavam cinzas no exato momento da conclusão da sessão, anulando a satisfação do usuário de ver tudo completado. Agora o \`routineStore.resetDaily()\` foi movido para a inicialização no \`App.vue\`. Compara-se a data em localStorage (\`trilha-canto-last-active\`) e o reset do diagrama visual só ocorre quando detecta a virada do dia para a próxima sessão de treinos.

Estes logs registram a migração do fluxo original para uma experiência de SPA interativa, context-aware e totalmente polida.

## 7. Integração de Autenticação Google e Firestore Sync
- Implementação de Login social utilizando o Firebase Authentication (Google).
- Sincronização do estado de rotina e ofensiva (streak) com o Firestore para persistência em nuvem.
- Estrutura de dados refinada: `routine` e `streak` agora são salvas diretamente como propriedades no documento raiz do usuário (`users/{uid}`), utilizando `{ merge: true }` para não sobrescrever dados mutuamente.
- Nova store `auth.ts` foi introduzida para gerenciar o estado da sessão e carregar as rotinas logo após o login.
- Cabeçalho da barra lateral adaptado para exibir avatar/nome e os controles de login/logout.

## 8. Novo Metrônomo Interativo com Síntese Web Audio e Animações no Diagrama
- **Metronome Store (`metronome.ts`):** Criada store Pinia com agendador de alta precisão (lookahead scheduler Chris Wilson de 25ms/100ms) eliminando drift e garantindo tempo musical impecável.
- **5 Timbres Sintetizados:** Bloco de Madeira (`woodblock`), Beep Digital (`beep`), Baqueta (`stick`), Campana (`cowbell`) e Gota Pop (`pop`), sintetizados via osciladores, filtros e ruído da Web Audio API sem necessidade de arquivos externos de áudio.
- **Controle Flexível de Tempo e Compasso:**
  - BPM de 30 a 260 com steppers (±1, ±5), slider contínuo, andamento italiano (Largo até Presto) e botão **Tap Tempo**.
  - Batidas por compasso (1 a 12), com presets 1 (livre), 2/4, 3/4, 4/4 e 6/8, com acento diferenciado na primeira batida.
  - Persistência das preferências em `localStorage`.
- **UI Integrada (`MetronomeWidget.vue`):** Inserido junto aos controles do player em `PlayerControls.vue`, com visualizador de batidas, mini-bar superior, painel expansível e controle de volume.
- **Atalho Global:** Tecla `M` alterna o metrônomo instantaneamente de qualquer lugar da aplicação.
- **Animação Visual no Diagrama 3D (`RoadmapScene.vue`):**
  - Pulso físico via GSAP e onda de choque concêntrica (sonar wave) emanando do nó da seção ativa a cada batida, com destaque dourado no tempo forte.
  - Trajeto iluminado pulsa ritmicamente durante a execução.
  - Floating HUD no topo da cena 3D exibindo mini-pêndulo oscilante, contagem de batidas, BPM e botão de parada direta.

## 9. Reordenação de Exercícios no Modo de Edição
- **Reordenação Flexível por Drag and Drop e Botões:**
  - Adicionado suporte a arrastar e soltar (HTML5 Drag & Drop) diretamente na alça de pegada `⋮⋮` (`.drag-handle`) com cursor `grab`/`grabbing` e feedback visual nos cards durante o arraste (`.is-dragging`, `.drop-target-top`, `.drop-target-bottom`).
  - Botões dedicados de passo a passo (▲ e ▼) em cada card de exercício para reordenação com 1 clique (com estado desabilitado inteligente no topo e na base).
  - Badge numérico `#1`, `#2`, etc. identificando a posição ordinal de cada exercício.
- **Store `routine.ts`:**
  - Implementadas as ações `reorderExercises(nodeId, fromIndex, toIndex)`, `moveExerciseUp(nodeId, index)` e `moveExerciseDown(nodeId, index)` com validações de limites e salvamento automático.
- **Preservação de Contexto do Player:**
  - Quando a seção sendo editada é a seção ativa no player, a reordenação rastreia o `id` do exercício atualmente selecionado e atualiza `activeExerciseIndex` para acompanhar a nova posição, evitando que a reprodução ou seleção mude inesperadamente.
- **Suporte no `ExerciseModal.vue`:**
  - Adicionados botões ▲ e ▼ com suporte a reordenar exercícios diretamente no modal de detalhes.
- **Cobertura de Testes E2E:**
  - Testes automatizados Playwright adicionados cobrindo reordenação por botões e via eventos Drag & Drop.

## 10. Responsividade Móvel e PWA (Instalação no Celular e Desktop)
- **Instalação do App (PWA):**
  - Configurado `vite-plugin-pwa` no `vite.config.ts` com manifest completo (`id`, `name`, `short_name`, `theme_color: #080816`, `background_color: #080816`, `display: standalone`, `display_override: ['standalone', 'minimal-ui']`).
  - Geração de ícones PNG para todas as resoluções essenciais (`64x64`, `192x192`, `512x512`, `maskable-icon-512x512` e `apple-touch-icon-180x180`) a partir de `public/icon.svg`.
  - Service Worker com Workbox ativo em produção: precache dos assets do app shell e runtime caching de Google Fonts e thumbnails com estratégia `StaleWhileRevalidate`.
  - Composable dedicado `src/composables/usePwa.ts`: singleton que captura o evento `beforeinstallprompt`, detecta modo standalone e iOS (Safari), e provê métodos para disparo de instalação (`promptInstall`), notificação de atualização (`needRefresh`, `applyUpdate`) e uso offline (`offlineReady`).
  - Botão e chip de instalação ("📲 Instalar") incorporados diretamente no cabeçalho e card interno de `PlayerControls.vue`, além de guia com passo a passo para usuários de iOS ("Compartilhar" -> "Adicionar à Tela de Início").
  - Toast interativo em `App.vue` notificando quando uma nova versão estiver disponível ou quando o app estiver pronto para uso offline.

- **Responsividade Móvel Fluida (Mobile & Tablet):**
  - **Bottom Sheet Dinâmico (`App.vue`):** Em telas estreitas (≤ 768px), o layout altera de colunas para disposição vertical. A sidebar é transformada num bottom sheet deslizante com alça tátil (`.sheet-handle`), permitindo alternar suavemente entre visualização compacta (`half`, 58vh) e tela inteira (`full`, 100dvh - 110px) via toque ou swipe vertical.
  - **Modo Paisagem em Celulares:** Detecta orientação landscape e preserva disposição lado a lado sem espremer o conteúdo.
  - **Safe Area Insets & 100dvh:** Suporte a entalhes (notches) e barras de navegação do iOS/Android via `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`.
  - **Redimensionamento por Toque:** Resizer adaptado com Pointer Events e `setPointerCapture` para funcionar em telas touch e tablets.
  - **Roadmap Compacto (`RoadmapScene.vue`):** Análise dinâmica de largura via `ResizeObserver`. Em containers estreitos (< 640px), os nós diminuem para 60px e são ancorados à esquerda com curva Bezier otimizada, enquanto a lista contextual de exercícios é ancorada à direita ocupando a largura restante com scroll vertical independente (`touch-action: pan-y`). O floating HUD do metrônomo se reposiciona no canto superior direito respeitando a safe area.
  - **Otimização Touch em `PlayerControls.vue`:** Áreas de clique ampliadas (48-64px), prevenção de zoom acidental do iOS Safari (base font de 16px para inputs), formulário de edição responsivo com flex-wrap em campos de mídia e quebra fluida, e ocultação automática de atalhos de teclado físicos em dispositivos com ponteiro touch (`pointer: coarse`).

## 11. Player Minimalista, Checkbox Junto ao Player, Metrônomo + Temporizador Lado a Lado e Voice Coach
- **Checkbox de Concluir Aula Integrado ao Player:**
  - O checkbox de conclusão do exercício ativo foi reposicionado diretamente para a barra de transporte de áudio/vídeo (`.playback-main-row`), ficando alinhado lado a lado com os botões ⏮ (Voltar), ▶/⏸ (Play/Pause) e ⏭ (Avançar).
  - Feedback visual imediato com caixa de marcação personalizada, transição para verde esmeralda (`#22c55e`), ícone SVG de checkmark e rótulo dinâmico "Concluir" / "Concluído".
  - Totalmente compatível com o atalho de teclado global `C`.
- **Temporizador de Prática (Metrônomo por X Tempo):**
  - Adicionado suporte a contagem regressiva para prática vocal com metrônomo.
  - Presets rápidos de 30s, 1m, 2m, 3m, 5m ou modo livre (∞), e botões de passo de ±15s.
  - Ao término do tempo configurado, o metrônomo para automaticamente, marca o exercício como concluído e avança para o próximo exercício na rotina.
- **Voice Coach (Voz Sintetizada Web Speech API):**
  - Criação do composable `src/composables/useVoiceCoach.ts` com suporte à voz em Português do Brasil (`pt-BR`).
  - Anuncia verbalmente `"Iniciando"` ao disparar o temporizador, metrônomo ou vídeo de treino.
  - Anuncia verbalmente `"Finalizado"` ao término do temporizador de prática ou quando o vídeo do YouTube chega ao fim.
  - Botão de toggle rápido (`🎙️ Voz On / 🔇 Voz Off`) na barra secundária do player com persistência local.
- **Módulo Unificado de Prática (Acima do Player):**
  - `MetronomeWidget.vue` foi unificado em **1 único card minimalista** contendo tanto o Metrônomo quanto o Temporizador com um botão mestre de reprodução conjunta (`Iniciar` / `Parar`).
  - Painel dividido internamente: à esquerda o Metrônomo (BPM, Tap Tempo, slider e beat dots); à direita o Temporizador (display digital MM:SS, steppers ±15s, chips de presets 30s-5m-∞ e barra de progresso suave).
  - Gaveta retrátil para opções avançadas de áudio, timbres, compasso e volume.
- **Refatoração Minimalista Completa do Player:**
  - Remoção de bordas pesadas e sombras skeuomórficas 3D em favor de uma estética moderna, limpa e plana.
  - Barra de progresso ultrafina no topo do cabeçalho da seção.
  - Linha secundária discreta com controle de volume, checkbox de auto-avanço e controle de voz.

## 12. Celebração de Conclusão de Treino: Animação Centralizada e Efeito Sonoro ("Treino concluído 🎉🎈🎤")
- **Disparo Automático ao Concluir Todas as Seções:**
  - Ao concluir todas as etapas com cards (`routineStore.isAllCompleted`; desde 2026-12-05 basta 1 card por etapa), um modal animado centralizado na tela (`WorkoutCelebrationModal.vue`) é disparado de forma automática e reativa.
  - A store `routine.ts` expõe `showCompletionCelebration`, `triggerCelebration()` e `dismissCelebration()`, com salvaguarda na inicialização do app para não disparar em carregamentos repetidos de página.
- **Efeito Sonoro Festivo (Fanfarra Web Audio API):**
  - Implementado em `src/lib/celebrationSound.ts` utilizando Web Audio API nativo sem necessidade de arquivos externos de áudio.
  - Sintetiza arpeggio ascendente triunfal (C5, E5, G5, C6, E6) com harmônicos combinados (triângulo + seno) e acorde final ressonante sustentado com brilho de sinos (sparkles).
  - Integrado ao Voice Coach (`useVoiceCoach.ts`), que anuncia verbalmente "Treino concluído!" caso a síntese de voz esteja ativada.
- **Animação Visual Centralizada:**
  - Exibe na tela o título exato: **"Treino concluído 🎉🎈🎤"** em tipografia gradiente (dourado, esmeralda e azul).
  - Entrada elástica com GSAP (`back.out(1.8)`), pulso sonar concêntrico triplo e brilho radial em glassmorphism.
  - Partículas festivas animadas: balões (🎈) subindo suavemente com oscilação física, explosão 360° de confetes coloridos e emojis flutuantes (🎉, 🎤, 🎵, 🎶, ✨, 🌟).
  - Exibição de estatísticas: total de seções concluídas, dias consecutivos de ofensiva (Streak 🔥) e mensagem de incentivo.
  - Botão "Continuar 🚀", botão "Tocar Som 🔔" para reprodução sob demanda, botão de fechar (✕) e barra de progresso para fechamento automático suave após 8 segundos.
- **Cobertura de Testes E2E (Playwright):**
  - Teste automatizado em `e2e/vue.spec.ts` validando o acionamento do overlay, presença do texto "Treino concluído 🎉🎈🎤", botões interativos e fechamento.

## Cadência — metrônomo de prática por card (2026-12-04)
- O "Timer guiado de respiração" (`BreathTimer.vue`) foi removido: um timer separado não servia para outras seções (ex.: Aquecimento vocal). No lugar, cada card pode ter uma **Cadência** (BPM, compasso, duração, repetições, só visual) aplicada ao metrônomo global; ao sair do card o metrônomo volta ao estado do usuário.
- A antiga "fase" (inspiração, isometria, staccato, expiração) virou a **instrução do card** (texto), sem controlar tempo.
- Detalhes em `context/22-store-metronome.md`; glossário em `CONTEXT.md`. Introduzido Vitest (`npm run test:unit`).

## Trilha recolhível e cabeçalho de etapa simétrico (2026-12-04)
- A seta "‹" ao lado do mapa era "Etapa anterior" e parecia recolher a trilha. Agora há um botão real de recolher no topo do mapa (desktop) e a navegação de etapas virou pílulas com o nome da etapa anterior/próxima.
- Mapa animado extraído para `StageMapPath.vue` (+ `useStages.ts`), reutilizado no desktop e no bottom sheet mobile. Nós da direita centralizados no caminho (`translate: -50%`) para não serem cortados pela borda.
- Testes: `src/composables/useMapCollapsed.spec.ts`, `e2e/trilha.spec.ts`.

## 13. Instrução na Barra de Prática (topo)
- A instrução do card (`Exercise.instruction`) saiu do `CardDetail` e virou a primeira linha da `PracticeToolbar` (some quando o card não tem instrução).
- A `PracticeToolbar` passou a ser o primeiro item de `.col-main` no `StageView`; no desktop (>900px) fica `sticky` no topo ao rolar. No mobile fica no topo, sem sticky, em 3 linhas (instrução / timer + Cadência + BPM / Praticar + Concluir).
- A `.mobile-bar` fixa no rodapé do mobile ficou só com as setas ‹ › (o "Praticar" já está na barra).
- O tooltip da Cadência agora abre para baixo, para não ser cortado com a barra no topo.
- Com o painel de ajustes (⚙) aberto a barra deixa de ser sticky, para não tampar o conteúdo.
- Depois, o sticky da barra foi removido também no desktop: ela rola junto com o conteúdo.
- Durante a edição do card a instrução some da barra (o campo já está no `CardForm`); ao aparecer, entra com um fade curto.
- No mobile o tooltip da Cadência ocupa a largura da barra (não passa da borda) e o `.stage` reserva `env(safe-area-inset-bottom)` além dos 96px da barra inferior.

## Passe de design: bolder, layout, polish e animate (2026-12-05)
- **Escala tipográfica por tokens** `--fs-*` aplicada em todos os componentes; novos tokens `--fs-display` (42px), `--fs-display-sm` (30px) e `--fs-readout` (24px), registrados no `DESIGN.md`.
- **Leituras de prática maiores (Readout Rule):** anel do timer 96px (80px no mobile), BPM 30px, repetição em Space Grotesk; algarismos tabulares.
- **One Light Rule aplicada:** "Concluir etapa", badge Cadência, "+ Marcar", "+ Adicionar mídia", "Salvar cadência", percentual de progresso e "Voz" ficaram neutros.
- **Layout do `StageView`:** título da etapa em uma linha (coluna central até 600px); "Dica do dia" movida para o pé da coluna da lista (depois virou popover ao lado do título; ver seção "Lista da etapa").
- **`PracticeToolbar` em duas linhas:** grupo de leituras centralizado (anel, Cadência, divisor, BPM) e linha de ações (Praticar largo + Concluir etapa).
- **Ícones SVG** no Praticar/Pausar e no badge Cadência (sem glifos Unicode); hover no Concluir; scrollbar temática.
- **Movimento:** anel acende com brilho amarelo ao iniciar a prática, pulso de batida usa o amarelo atual, BPM reage a cada mudança, feedback de toque nos botões; caminho `prefers-reduced-motion`.

## Tema claro e escuro (2026-12-05)

- **Seletor de tema** no menu da conta: Sistema (padrão, segue `prefers-color-scheme`), Claro, Escuro. Composable `src/composables/useTheme.ts`; preferência em `localStorage` (`trilha-theme`); script inline no `index.html` aplica `data-theme` antes do primeiro paint (sem flash no F5) e ajusta `theme-color`.
- **Tokens de papel** novos em `src/App.vue` e bloco `:root[data-theme='light']`; cores fixas de 14 componentes migradas para tokens.
- Metrônomo (ajustes), afinador e calendário da ofensiva, antes brancos mesmo no escuro, agora seguem o tema.
- Texto amarelo/verde usa `--accent-ink`/`--ok-ink` para manter contraste no claro. Modal de celebração permanece escuro.

## Trilha segmentada da etapa no mobile

- **Etapa no mobile (`StageView.vue`, ≤900px):** a barra de progresso vira uma trilha segmentada (um segmento tocável de 40px por exercício: verde = concluído, amarelo = card atual) que navega entre os cards. O detalhe do card vem logo abaixo; a lista completa e a Dica do dia ficam recolhidas em "Ver todos os exercícios (N)" e voltam a recolher ao trocar de etapa. Com a lista recolhida, trocar de card não rola a página. No desktop a mesma trilha segmentada aparece mais baixa (20px), ao lado das duas colunas; não há mais barra contínua de %.

## Afinador e vocalizes responsivo (2026-12-05)
- `VocalizePitchModule.vue` passou a ser mobile-first: no celular o botão do microfone e os de referência (Tocar nota, Sustentar, Arpejo) ocupam a largura, o seletor de nota estica entre os botões de semitom (fonte 16px, alvos de 44px) e o comparativo mostra Referência e Sua voz lado a lado com a direção (Subir/Afinado/Descer) embaixo. A partir de 640px volta o layout em linha com a direção no centro.

## Etapa concluída com pelo menos 1 card (2026-12-05)
- **Regra:** uma etapa conta como concluída quando tem ≥1 card feito (`isNodeDone` em `src/stores/routine.ts`). Racional: a rotina é flexível e o app não deve dar a entender que é preciso fazer todos os cards. Etapas vazias não contam para o dia, e os dados antigos são recalculados ao carregar.
- **UI sem fração:** `StageView` e `ExerciseModal` mostram "X concluídos" sem total e sem %. A barra contínua de % saiu, e a trilha segmentada aparece também no desktop. O `pct` saiu de `useStages`. Na celebração ficam "n / n" seções (só as com cards) e "N exercícios feitos" no lugar de "100% Progresso Geral".
- "Concluir etapa" continua marcando todos os cards, com Desfazer.

## Duração no card da lista (2026-12-05)
- **Lista de cards:** a linha secundária mostra a duração (`cardDuration` em `src/lib/media.ts`): duração do vídeo principal em cards de vídeo, senão a Cadência somada (`seconds × repetitions`). Se não houver nenhuma das duas, a linha fica vazia. Saiu o "Foto + N mídias" dos cards de mídia.
- **Removido `durationLabel`** (campo "Duração" digitado no `CardForm`), que não era usado. Dados antigos com o campo são ignorados.
- **CardForm — Cadência sempre visível:** os campos da Cadência aparecem mesmo com o checkbox desmarcado; nesse caso ficam desabilitados exibindo `-` (`<fieldset :disabled>`) e o card salva sem `cadence`.

## Etapa selecionada concluída em verde
- Quando a etapa ativa já está concluída, os destaques de "selecionado" passam do amarelo (`--accent`) para o verde (`--ok`) sem perder ênfase: nó do mapa com aro duplo e halo `glowOk`, `.stage-num.done`, `.seg.done.current`, `.card.selected.done`, `.instruction.done`, `.advice-title.done`, `.avatar.done` e `AppLogo` com prop `done`.
- Foco de teclado dentro de card concluído usa verde escuro `#15803D`.
- Botão Praticar (desktop e barra mobile) vira "Praticar novamente" em verde quando o card já foi feito.
- Barra de prática mobile: botão fluido (container query) com tempo e texto que encolhem/quebram em telas estreitas (ex.: Galaxy S23), setas e check de 42px até 420px, conteúdo centralizado e subtítulo reduzido a "N de M".
- `.btn-new` e `.btn-edit` (inclusive "Pronto") ficaram neutros; a tecla `H` do cabeçalho deixou de ser amarela.

## Nova versão bloqueia o app
- O toast "Nova versão disponível / Atualizar / Depois" foi substituído pela `ForceUpdateScreen` em tela cheia (prop `mode: 'required' | 'available'`), cobrindo splash, login e app.
- O bloqueio espera `playerStore.isPlaying` e `metronomeStore.isPlaying` ficarem falsos para não cortar o exercício.
- A tela mostra "Neste aparelho X → Nova versão Y", com Y vindo de `version` em `/version.json` (`latestVersion` em `useForceUpdate`).
- `dismissUpdate` removido de `usePwa`; checagem de update do SW também ao voltar ao app.

## Versão com identificador de build
- A tela de nova versão mostrava `0.0.0 → 0.0.0` porque `version` nunca era aumentada. Agora `__APP_VERSION__` e `version.json` usam `version+<hash do git>` (fallback data/hora), `compareVersions` ignora metadados `+...` e a `ForceUpdateScreen` esconde a trilha de versões quando não há alvo diferente do atual.

## Cabeçalho e barra mobile: painéis alinhados e ✓ por exercício
- `AppHeader`: menu da conta e ofensiva viraram um painel único por vez (`openPanel`), fecham com clique fora ou `Esc`. No mobile (≤640px) ambos são a mesma folha ancorada no cabeçalho (`top: calc(100% + 8px)`, margens de 14px), sem caixas soltas em alturas diferentes.
- `StreakPanel`: calendário com gap de 5px, células de 16px no mobile e anel de "hoje" via `box-shadow` que não invade as vizinhas; zoom no hover só com `hover: hover`.
- `PracticeToolbar`: botão "Concluir etapa" removido. `StageView`: barra mobile ganhou `.mb-check` para marcar/desmarcar o exercício ativo; lista de cards aberta por padrão.

## Modo de edição da rotina com contexto dedicado
- `routineEditing` saiu do estado local do `CardList` para a store do player, para o `StageView` reagir.
- Em edição: prática esmaecida (opacidade .3, blur 2px), `inert` e véu clicável "Editando a rotina · toque aqui ou em Pronto para voltar"; cabeçalho "● Editando rotina" (`--accent-ink`), "Pronto" amarelo, ações em todos os cards, sem checks, sem Dica do dia e sem barra fixa no mobile.
- Ao entrar: lista abre e rola suavemente até ela (sem animação com `prefers-reduced-motion`); no mobile a lista vem antes da prática. Atalhos pausados, `Esc` sai.
- `CardForm` passou a abrir em tela cheia (`Teleport` + `role="dialog"`); `duplicateExercise` usa cópia via JSON porque `structuredClone` falhava com proxies reativos.

## v1.22.0 — Repetir trecho e ajustes visuais (2026-12-05)
- `CardDetail.vue`: loop A–B entre marcadores (`loopFromId`/`loopToId`/`loopTimes`, `checkLoop()` no poll de 250 ms), faixa destacada na barra de seek e pill de contagem no painel de marcadores; lista de marcadores com rolagem acima de 5 itens.
- `CardList.vue`: cabeçalho fixo com `flex-wrap` para não cortar "+ Novo"/"Pronto" em larguras estreitas.
- `PanelFrame.vue`: título do painel com ellipsis.

## v1.25.0 — Afinador guiado, arpejos e painéis no mobile (2026-12-05)
- `VocalizePitchModule.vue`: reformulação completa (ajuda + atalho do microfone, som de referência único com play, notas por oitava, três cards de leitura, barra por tempo/notas que reinicia a 100%, ícones SVG, cores do design). Ver `context/24`.
- `src/lib/arpeggios.ts`: 12 padrões + personalizado; `useAudioSynthesizer.playBaritoneArpeggio` aceita sequência.
- `usePitchTracker.ts`: barra por tempo real (`holdSeconds`), cores por token.
- `streak.ts`: `tunerStats` (notas, rodadas, acertos/erros por nota) com gravação em lote; `StreakHistoryModal` mostra destaques do dia e de 30 dias.
- `CardDetail.vue`/`PanelFrame.vue`: Metrônomo como painel também no mobile, cabeçalho clicável, reordenar no mobile, animação de abrir/fechar e de entrada/saída, painéis sem rolagem interna, `.aside` sem barra; afinador só em `vocalizes`/`pratica` (`showTuner`).
- `StageView.vue`: pílulas de etapa com "pulinho" do texto e seta animada no hover.
- `AppHeader.vue`: cabeçalho `sticky`, saudação com ellipsis.
