# Contexto: Trilha de Aprendizado Musical (v4.0.0)

Este documento registra o escopo e contexto para o aplicativo "Trilha de Aprendizado Musical" (curto: "Trilha Musical"), um app de rotina de estudo de Canto, Violão, Teoria musical e Piano com roadmap animado.

## Objetivo do Projeto
App de rotina interativa para guiar a prática diária de canto. O usuário navega entre seções (nós do roadmap) num ambiente 3D, marca exercícios como concluídos, adiciona novos exercícios com links de vídeo, recebe análise personalizada via IA generativa (Gemini), e rastreia sua ofensiva (streak) de dias consecutivos.

## Stack Tecnológico
- **Framework:** Vue 3 (Composition API, `<script setup>`)
- **Linguagem:** TypeScript (~6.0)
- **Build:** Vite (^8.2)
- **Animações e Câmera:** GSAP (^3.12) — cena 2D/3D simulada usando DOM nativo e SVG paths
- **UI Components:** Native HTML/CSS
- **Estado:** Pinia (^4.0) — stores: routine, player, streak, aiUsage, auth, metronome
- **Backend:** Firebase (plano Spark) — apenas AI Logic
- **IA:** Firebase AI Logic + Gemini 3.5 Flash-Lite — análise de seções
- **Persistência:** localStorage (offline) e Firestore (sync cloud via Autenticação Google)
- **Áudio:** Web Audio API nativo (metrônomo lookahead scheduler + captura de microfone), **Tone.js** (síntese de notas e arpejos de referência para Barítono G2–E4) e **Pitchfinder** (detecção de afinação em tempo real com algoritmo YIN)
- **PWA e Offline:** vite-plugin-pwa (^2.0) com Workbox para precaching do app shell e suporte a instalação nativa (celular e desktop)

## Estrutura de Seções (Roadmap)

1. **Respiração e Suporte** (tempo flexível)
   - Inspiração/expiração livres, sons de 's'/'f'/'x' em staccato, contagem de tempo
2. **Aquecimento Corporal** (+/- 15 min)
   - Alongamento, articulações, massagens cervical/crânio/face/laringe, aviãozinho
3. **Aquecimento Vocal** (~ 2 min)
   - Vibração de língua/lábios, estalos de língua, giro de língua
4. **Vocalizes** (+/- 20 min)
   - Aquecimento laríngeo, ressonância, abertura/voz na máscara, apoio muscular
5. **Repertório** (restante do tempo)
   - Aplicar técnicas à música trabalhada, interpretação e dinâmicas

## Funcionalidades Principais

### Instrumentos e Trilhas (v3.0.0, ver `context/26`)
- Seletor de instrumento (Canto/Violão/Teoria musical/Piano) ao lado do avatar; atalho global `I`.
- **v5.10 (Agenda):** músicas do evento = cards da etapa "Repertório" (`lib/repertoire.ts`, `components/agenda/EventSongs.vue`, `Exercise.events`).
- **v5.9 (Agenda):** padrão Dia · Relógio; Começar/Continuar treino no detalhe do horário em andamento.
- **v6.2 (Treino):** o treino começa e termina por toque da pessoa e conta o tempo real; o horário mostra o que foi feito (e permite registrar, corrigir ou excluir), o evento do Google ganha o resumo e um link que abre o app na trilha; treino com menos de 1 min não é gravado (o marcado continua pendente) e um treino esquecido pede a hora do fim. Excluir treino tem Desfazer, `S` inicia/encerra no Foco e falhas de envio geram aviso com "Tentar agora". Ver `context/29-agenda-foco-diario.md`.
- **v5.8 (Agenda):** visualização inicial configurável em Perfil › Agenda; Relógio/Grade ao lado de "Hoje".
- **v5.7 (Agenda):** detalhes ao tocar em qualquer horário (`components/agenda/EventDetail.vue`); no celular, Semana e Mês usam `components/agenda/AgendaList.vue`.
- **v5:** o launcher deu lugar a abas (Agenda, Foco, Planos, Diário, Perfil). A Agenda lê/escreve no Google Agenda (agenda `Trilha Musical`), o Foco mostra o horário e onde iniciar ou encerrar o treino, o Diário registra sessões e humor e o Perfil concentra tema, voz, agenda e preferências. Ver `context/29-agenda-foco-diario.md`.
- **v5.5:** sem horário pendente e sem nada iniciado no dia, o Foco abre na escolha da trilha; o mapa de etapas se ajusta à altura disponível. Ver `context/26-trilhas-e-instrumentos.md`.
- Várias trilhas por usuário em `users/{uid}/trails/{id}`; padrões Canto Essencial, Violão Essencial e Teoria Musical (ocultar/restaurar); migração automática da rotina antiga; página "Minhas trilhas" (`TrailsPage.vue`), criar do zero (`TrailCreatePage.vue`) e com IA (`TrailAiPage.vue`, cota sempre visível; ações de IA bloqueadas a partir de 90% do limite diário ou no limite por minuto).
- Piano (v4.0.0): trilha Piano Essencial (14 aulas, oferta "Novo", nunca semeada). Card MIDI (`kind: 'midi'`, `MidiPracticeModule.vue`, ver `context/28`) com teclado MIDI, piano na tela ou microfone. Login com vitrine de trilhas e pré-seleção (`pendingTrail.ts`) e palco animado (`LoginStage.vue`).
- Ofensiva global entre instrumentos; histórico por trilha; calendário mostra os instrumentos do dia.
- Card "Treino de intervalos" (`IntervalTrainerModule.vue`, ver `context/27`); afinador com modos Voz, Violão (cordas E2 A2 D3 G3 B3 E4) e Cromático, salvo por instrumento; módulos vocais só em trilhas de Canto.

### Instalação como App (PWA para Celular e Desktop)
- **Instalação Nativa:**
  - Suporte completo a Progressive Web App via `vite-plugin-pwa` e manifest web (`manifest.webmanifest`).
  - Instalável em smartphones (Android e iOS) e computadores (Chrome, Edge, macOS, Windows e Linux).
  - Ícones adaptativos completos (`64x64`, `192x192`, `512x512`, `maskable-icon-512x512`, `apple-touch-icon-180x180`, `favicon.ico` e `icon.svg`), gerados por `npm run icons` a partir de `src/lib/logoArt.ts` (arte do 🎶).
  - **Ícones do dia (v5.1):** o logo do cabeçalho e o favicon acompanham o instrumento do momento (`src/lib/logoState.ts`, `useLogoState`, `useDynamicFavicon`, relógio único `useClock`); `AppLogo.vue` desenha até 2 ícones em profundidade; `LogoFigure.vue` mostra só a figura (cartão da Agenda).
  - **Revisão de design (v5.2):** amarelo só no "agora" e na ação principal (abas, chips e segmentados com seleção neutra); relógio da Agenda em 4 períodos com divisórias; diálogos com foco preso (`useFocusTrap`); avisos com ação (`useUndo().notify`); humor do diário em rostos SVG (`MoodFace.vue`) com escala de cor derivada dos tokens (`lib/moods.ts`). Ver `context/29-agenda-foco-diario.md` e `context/19-recent-updates.md`.
  - Botão e chip de instalação rápida ("📲 Instalar") integrados diretamente no cabeçalho do player e no card expansível, com instruções passo a passo para iOS Safari.
  - Service worker com precache de assets do app shell e cache runtime para fontes e imagens/thumbnails.
  - Nova versão disponível bloqueia o app com a `ForceUpdateScreen` em tela cheia (sem "Depois"), assim que player e metrônomo param; toast em `App.vue` só para aviso de prontidão offline.

### Responsividade Móvel e Bottom Sheet
- **Área de prática (`stage/CardDetail.vue`):** No desktop a etapa cabe na janela sem scroll de página. À esquerda fica o palco fixo (cabeçalho do card com Editar, Praticar e o vídeo/foto); à direita, painéis reordenáveis e recolhíveis (`stage/PanelFrame.vue`): Metrônomo (timer, Cadência, BPM), Anotações (editáveis ali mesmo com `RichTextEditor variant="inline"`, salvamento automático com debounce via `useDebouncedSave.ts` e selo animado "Salvando…"/"Salvo!"), Marcadores, Mídias e Afinador (só nas etapas `vocalizes` e `pratica`, prop `showTuner`). Ordem e recolhidos ficam em `localStorage` (`trilha-canto-practice-panels:v1`, via `usePanelLayout.ts`), um layout para todos os cards. No mobile (≤ 900px) os mesmos painéis aparecem empilhados (Metrônomo incluso), com alça/setas para reordenar e cabeçalho clicável; abrir/fechar é animado. A coluna de painéis rola sem barra visível. Afinador guiado, arpejos e estatística por nota: ver `context/24-modulos-respiracao-e-afinacao.md` e `context/08-store-streak.md`.
- **Trilha da Etapa (`stage/StageMap.vue`):** No desktop, a trilha (mapa animado em `stage/StageMapPath.vue`) pode ser recolhida para um trilho fino de 64px pelo botão "Recolher trilha"; a preferência fica em `localStorage` (`trilha-canto-map-collapsed`, via `useMapCollapsed.ts`). Em ≤ 900px vira uma faixa compacta (setas de etapa + botão "Ver trilha completa") que abre a trilha animada num bottom sheet (Esc/backdrop/escolher etapa fecham). O cabeçalho da etapa (`stage/StageView.vue`) mostra pílulas "‹ etapa anterior" / "próxima etapa ›" (máx. 220px) com título e progresso centralizados; as pílulas somem em ≤ 900px. No desktop o cabeçalho é compacto e a contagem "X de Y concluídos" é um tooltip da barra de progresso (hover/foco); no trilho recolhido cada nó mostra o nome da etapa num tooltip.
- **Bottom Sheet Dinâmico (`App.vue`):** Em telas estreitas (≤ 768px), o layout converte-se para vertical e a sidebar vira um bottom sheet deslizante com alça de toque (`.sheet-handle`). Alterna suavemente entre modo meia-tela (`half`, 58vh) e tela cheia (`full`, 100dvh - 110px) via clique ou swipe vertical.
- **Detecção de Orientação:** Em smartphones em paisagem (landscape), preserva a visualização lado a lado sem distorção.
- **Modo Compacto do Roadmap (`RoadmapScene.vue`):** Em larguras inferiores a 640px (`ResizeObserver`), os nós reduzem para 60px e são ancorados à esquerda da tela, com a lista lateral de exercícios ancorada à direita aproveitando o espaço restante e com rolagem vertical independente (`touch-action: pan-y`). O HUD do metrônomo adapta-se ao canto superior direito respeitando a safe area.
- **Adaptação Touch:** Alvos de toque ampliados (48-64px), prevenção de zoom indesejado no iOS Safari com fonte mínima de 16px para inputs e ocultação automática de atalhos de teclado físicos em telas puramente touch.

### Cena Dinâmica (GSAP + SVG)
- Nós flutuantes animados com curva Bezier fluida conectando o trajeto
- Partículas (estrelas) de fundo com paralaxe
- Câmera centraliza suavemente no exercício ativo via GSAP (eixo Y)
- É possível arrastar para navegar pelo mapa livremente
- Cores dinâmicas: Verde (concluído), Amarelo (em progresso), Opaco (inativo)
- **Etapa selecionada já concluída:** tudo que seria amarelo de "ativo" vira verde mantendo o destaque — nó do mapa (`StageMapPath`), número da etapa, segmento atual, card selecionado (foco do teclado em verde escuro `#15803D`), instrução, título da Dica do dia (popover da lâmpada ao lado do título da etapa), avatar e logo do cabeçalho (`AppLogo` prop `done`). O botão vira "Praticar novamente" em verde. "Editar rotina" e "+ Novo" são neutros; "Pronto" fica amarelo por sinalizar o modo de edição ativo.
- **Modo de edição da rotina** (`playerStore.routineEditing`, botão "Editar rotina" do `CardList`): cabeçalho vira "● Editando rotina", todos os cards mostram ações (↑ ↓ Editar Duplicar Excluir) com borda tracejada, somem os checks de concluir, a Dica do dia e a barra fixa do mobile. O painel de prática (`StageView .col-main`) fica esmaecido/blur, `inert` e coberto por um véu clicável que sai do modo. Ao entrar, a lista abre e rola até ela (no mobile ela passa à frente da prática). Atalhos pausados; `Esc` sai. O modo é desligado ao trocar de etapa (`goTo`).
- **Filtro e biblioteca de itens (v6):** botão Filtrar com ocultar concluídos e só YouTube/só mídia (exclusivos). "Guardar na biblioteca" (modo de edição) tira o card da etapa, com "Desfazer" até Pronto; ele fica em "Meus itens" no Acervo. As etapas persistem só referências (`users/{uid}/items`, `src/lib/items.ts`); o mesmo vídeo do YouTube é o mesmo item em qualquer trilha. A lixeira apaga o item só se não houver outro uso.
- **Etapas editáveis (v6.1):** botão "Editar etapas" no mapa da trilha (`StageMap`) e no menu "..." em Planos (`StagesDialog` + `StageListEditor`) para criar, renomear, reordenar, excluir e marcar o repertório, também nas trilhas padrão. "Criar do zero" e "Criar com IA" definem as etapas e vinculam itens da biblioteca.
- **Formulário de card** (`CardForm`) abre em tela cheia via `Teleport` (dialog modal, trava o scroll do fundo e foca o primeiro campo).
- A cada seção, uma lista contextual (`.exercise-side-list`) é exibida com os exercícios pertencentes

### Gestão de Exercícios (Modo de Edição)
- Acionado via botão ⚙️ ou pelo botão Editar (✏️) nos modais ou atalho `E`
- Permite Adicionar, Editar, Excluir e **Reordenar** exercícios daquela seção
- **Reordenação Flexível:**
  - Drag and Drop nativo (HTML5) através da alça de arrasto `⋮⋮` com feedback visual nos cards (`.is-dragging`, `.drop-target-top`, `.drop-target-bottom`).
  - Botões dedicados de passo a passo (▲ e ▼) em cada card de exercício para mover 1 posição para cima ou para baixo com 1 clique.
  - Badges ordenais `#1`, `#2`, etc. identificando a posição exata.
  - Sincronização automática com a reprodução: preserva o foco do exercício ativo no player mesmo após ser reposicionado.
- Campos Suportados: Nome, Notas (Rich Text Editor Tiptap) e Lista de Mídias (Vídeos de YouTube com duração calculada ou Referências como links externos/PDFs)
- Transforma a Sidebar ou abre edição inline no Modal
- Salvamento automático via Vue Reactivity e `localStorage` (com sincronização em nuvem no Firestore se logado)

### Sidebar Principal (Player Minimalista & Status)
- Disposição responsiva que pode ser redimensionada e trocada de lado (Esquerda/Direita)
- **Cabeçalho Minimalista:** Exibe o título da seção, estatísticas compactas de progresso e barra de progresso ultrafina. Mantém cabeçalho colapsável no topo com Autenticação, instalação PWA, Streak, toggle de voz (🔈 ativa / 🔇 mudo) e Atalhos.
- **Mídia 16:9:** Área dedicada para vídeos do YouTube e visualização limpa de notas/referências.
- **Módulo de Prática (barra do metrônomo):** anel do tempo, BPM −/+, TAP, botão de sincronizar com o vídeo e botão de ajustes, que abre `MetronomeWidget.vue` (lista única de ajustes, sem repetir o que a barra mostra).
- **Controles de Reprodução Minimalistas:**
  - Linha principal unificada:⏮, ▶/⏸, ⏭ e **Checkbox de Conclusão de Aula** lado a lado (`.complete-toggle-pill`).
  - **Checkbox Junto ao Player:** O usuário marca ou desmarca a conclusão do exercício diretamente na barra de transporte com um clique ou via atalho `C`.
  - Linha secundária compacta: Slider discreto de volume, toggle de "Avançar automaticamente" e botão do **Voice Coach** (`🎙️ Voz On/Off`).
- **Atalhos de Teclado Globais:** Space (Play/Pause), Setas Cima/Baixo (card anterior/próximo; na lista aberta, move a seleção), Setas Esquerda/Direita (barra do Foco: trilhas, Foco, Afinador, Metrônomo), C (Concluir), M (Metrônomo), T (Timer), V (Voz on/off — também via botão 🔈/🔇 no header), H (Header), E (Modo de Edição), 1/2/3/4 (Agenda/Foco/Planos/Diário), I (seletor de instrumento), Esc (Sair).
- **Auto-advance:** Avança automaticamente para o próximo exercício ao concluir (via timer ou checkbox).

### Metrônomo e Temporizador Integrados (Web Audio API & Voice Coach)
- `MetronomeWidget.vue` é só o painel de ajustes: Duração (select + reiniciar), Andamento (slider), Compasso e Som (selects), Volume e a chave de tocar com o temporizador.
- **Painel Central do Card Unificado:**
  - **Lado Esquerdo (Metrônomo):** Mostrador de BPM com steppers (-5, +5), botão de **TAP TEMPO**, slider contínuo de andamento e visualizador de batidas (`● ● ○ ○`).
  - **Lado Direito (Temporizador):** Display digital de contagem regressiva `MM:SS` com steppers rápidos (±15s), chips de presets (30s, 1m, 2m, 3m, 5m, ∞) e barra de progresso suave.
- **Módulo Temporizador de Prática (Timer):**
  - Configuração do metrônomo para tocar por X tempo com parada automática.
  - **Presets Rápidos:** 30s, 1m, 2m, 3m, 5m ou modo livre (∞), além de steppers finos (±15s).
  - **Display Digital e Progresso:** Exibição clara de contagem regressiva `MM:SS` com barra de progresso dinâmica.
  - **Sincronização:** chave "Tocar o metrônomo com o temporizador" (`syncWithMetronome`) e botão de vídeo ao lado do TAP (`syncWithVideo`): ligado, play/pausa do vídeo inicia/pausa o metrônomo; desligado, o anel mostra e controla o temporizador e os ajustes abrem sozinhos.
  - **Conclusão e Avanço Automático:** Ao zerar o tempo X, conclui automaticamente o exercício na rotina e avança para o próximo.
- **Cadência (metrônomo de prática por card):** cada card pode guardar BPM, compasso, duração, repetições e modo só visual. Ao abrir o card a Cadência é aplicada ao metrônomo; ao sair, o estado anterior do usuário volta. Badge "Cadência" com tooltip explicativo e contador `rep. N/T` na barra de prática; a instrução do card aparece na primeira linha dessa barra, que fica no topo da coluna principal, sem sticky (no mobile, a barra fixa do rodapé mantém só as setas ‹ ›); o fim da última repetição conclui o card e avança. Substitui o antigo "Timer guiado de respiração" (a fase virou a instrução do card). Na lista de cards, a linha secundária mostra a duração do card (`cardDuration` em `src/lib/media.ts`): duração do vídeo ou, sem ela, a Cadência somada. Glossário em `CONTEXT.md`, detalhes em `context/22-store-metronome.md`.
- **Voz Sintetizada (Voice Coach - Web Speech API pt-BR):**
  - Anuncia verbalmente `"Iniciando"` ao começar o temporizador, metrônomo ou vídeo.
  - Anuncia verbalmente `"Finalizado"` ao término do temporizador de prática ou ao final do vídeo de treino.
  - Chip dedicado para ativar ou silenciar a voz a qualquer momento (`🎙️ Voz On/Off`).
- **Sincronização Visual e no Diagrama:**
  - Visualizador de batidas minimalista (dots pulsantes no nó e na barra).
  - No diagrama 3D (`RoadmapScene.vue`): pulsação elástica no nó ativo com GSAP, sonar waves, trajeto iluminado e Floating HUD.

### Celebração de Conclusão de Treino ("Treino concluído 🎉🎈🎤")
- **Disparo Automático:** Ao concluir todas as seções da rotina diária (`routineStore.isAllCompleted`). Uma seção conta como concluída com **pelo menos 1 card** feito (`isNodeDone`), e seções vazias são ignoradas, um modal animado centralizado (`WorkoutCelebrationModal.vue`) é aberto automaticamente.
- **Efeito Sonoro Festivo:** Síntese em tempo real com Web Audio API (`celebrationSound.ts`) executando fanfarra triunfal com arpeggio harmônico e sinos brilhantes. Se ativado, o Voice Coach anuncia verbalmente "Treino concluído!".
- **Animações Visuais Centralizadas:**
  - Título em destaque: "Treino concluído 🎉🎈🎤" em gradiente dourado e esmeralda.
  - Chuva 360° de confetes coloridos, balões animados flutuando para o topo e emojis voando (🎉, 🎈, 🎤, 🎵, 🎶, ✨, 🌟).
  - Ondas de choque sonar concêntricas e brilho glassmorphism.
  - Resumo de seções concluídas, exercícios feitos (número absoluto, sem total), ofensiva em dias (Streak 🔥), botão "Tocar Som 🔔" e botão "Continuar 🚀" com fechamento automático em 8 segundos.

### Módulo Didático de Respiração e Suporte (`BreathingStepperModule.vue`)
- **Ativação Contextual:** Renderizado automaticamente na sidebar (`PlayerControls.vue`) quando a seção ativa é `respiracao`.
- **Stepper em 4 Fases:** Guia interativo com etapas de **Inspiração** (`inhale`), **Isometria/Sustentação** (`hold`), **Expiração em Staccato** (`staccato` com seleção `'s'`/`'f'`/`'x'` e pulso visual rítmico) e **Expiração Contínua** (`exhale`).
- **Temporizador Circular e Ciclos:** Progresso circular em SVG nativo controlado via `requestAnimationFrame`, ajuste fino de segundos por etapa, contagem de ciclos, integração com Voice Coach (`Iniciando` / `Finalizado`), vídeo de referência inline (`YouTubePlayer.vue`) e conclusão automática do exercício.

### Módulo de Vocalizes e Acompanhador de Afinação (`VocalizePitchModule.vue`)
- **Ativação Contextual:** Renderizado automaticamente na sidebar (`PlayerControls.vue`) quando a seção ativa é `vocalizes`.
- **Referência Sonora (`useAudioSynthesizer.ts` + Tone.js):** Notas individuais, drone sustentado e arpejos maiores (`1-3-5-3-1`) respeitando a faixa do naipe escolhido (padrão Barítono `G2`–`E4`; select "Naipe" no painel).
- **Detecção em Tempo Real (`usePitchTracker.ts` + Web Audio API + Pitchfinder YIN):** Captura o microfone, filtra ruídos de fundo via Noise Gate RMS (`volumeThreshold`), calcula desvio em cents e exibe medidor visual com margem de acerto de `±15 cents` (verde) ou dica direcional (`SUBIR`/`DESCER`), encerrando tracks e `AudioContext` em `onUnmounted`.

### Modos em Tela Cheia: Afinador e Metrônomo (`/afinador`, `/metronomo`)
- **Acesso:** ícones de diapasão e metrônomo na barra do Foco (`components/focus/FocusBar.vue` + `FocusTools.vue`), junto do seletor de instrumento; `App.vue` troca mapa + etapa pela tela do modo conforme a rota. A mesma barra traz, só no Foco, o horário atual/próximo e iniciar/encerrar o treino (`FocusSession.vue`) e "Hoje (n)"/Conectar Google Agenda (`TodayTimeline.vue`). Independentes de card/lição.
- **Afinador (`src/views/TunerFullscreen.vue`):** abas Livre (`FreeTuner.vue`) e Vocalizes (o `VocalizePitchModule` do card, com registro na Ofensiva e selo indicando isso). No Livre: naipe selecionável (baixo, barítono, tenor, contralto, mezzo, soprano — `src/lib/notes.ts`), modo "Notas" (grade) ou "Teclado" (`tuner/PianoKeyboard.vue`), teclado MIDI via Web MIDI (`useMidiInput.ts`), som Sintetizador ou Piano (`useSoundInstrument.ts`, samples Salamander CC-BY 3.0 em `public/audio/piano/`, cache em runtime). Tecla tocada soa e vira a nota-alvo; microfone segue medindo (dica de fone). No modo Teclado o teclado do computador toca notas (A…;, Z/X oitava) e os atalhos globais ficam desativados, com indicativo no botão de atalhos do header (`useKeyboardCapture.ts`). Preferências em `trilha-canto:tuner-prefs`, com o naipe compartilhado pelo afinador do card.
- **Metrônomo (`src/views/MetronomeFullscreen.vue`):** BPM grande, pulsos, TAP e `MetronomeWidget`; mesmo store global, não para ao trocar de tela.
- **Navegação das telas cheias (`FullscreenNav.vue`):** voltar "Lições" + título (+ abas do Afinador). No mobile (≤900px) é um rodapé fixo, para a pessoa sempre saber onde está e voltar.
- **Escolha de microfone (`useMicDevices.ts`, `lib/micDevice.ts`, `tuner/MicSelect.vue`):** com 2+ microfones aparece o seletor no afinador Livre e nos Vocalizes; escolha salva por aparelho, com volta ao padrão se o mic for desconectado.
- **Praticar → vídeo (mobile):** iniciar a prática pela barra inferior rola até o vídeo do card.

### Importar Playlist do YouTube (`PlaylistImportModal.vue`)
- Item **"Importar playlist"** no menu do avatar (`AppHeader.vue`), com escolha do instrumento de destino ("Importar para"). O usuário cola o link (`list=`), o app lê até 200 vídeos pela **YouTube Data API v3** (`src/lib/youtube.ts`, chave gratuita `YOUTUBE_API_KEY` restrita por referrer) e classifica tudo nas 5 etapas com **uma** chamada Gemini em JSON estruturado (`classifyPlaylist` em `src/lib/ai.ts`, respeitando `aiUsageStore`).
- Checkboxes **"Agrupar karaokê + original"** (karaokê = vídeo, original = referência) e **"Renomear com IA"**, ambos marcados por padrão.
- Revisão antes de salvar: checkbox por vídeo, seletor de etapa e nome editável; vídeos já presentes na rotina vêm desmarcados ("já na rotina"). Sem IA/cota → tudo em "Repertório" para distribuir à mão. Bottom sheet no mobile.
- Tela cheia (como "Editar card"), com guia "Como funciona" (etapas e limites) e **status verificado ao abrir** (YouTube configurado/online; IA disponível, limite por minuto com contagem regressiva ou cota diária esgotada), sem gastar cota. Item do menu do avatar com ícones (e-mail, Tema, Importar playlist, Instalar app, Sair).
- Lógica pura e testada em `src/lib/playlistImport.ts` (parse do link, duração ISO 8601, duplicados, validação da resposta da IA, montagem dos exercícios).
- **YouTube além da importação** (spec `docs/superpowers/specs/2026-12-05-youtube-curadoria-design.md`): toda chamada à Data API passa por um orçamento compartilhado `ytQuota/{dia do Pacífico}` (teto **9.000/10.000** un.; `src/lib/ytQuota.ts`), nunca usa `search.list`, e cai para **oEmbed** (sem cota) + **iframe API** (duração e erros 100/101/150) quando não há chave/cota. Metadados ficam em cache em camadas (`localStorage` → `ytVideos/{id}` → API → oEmbed; TTL 30 d metadados / 7 d status) em `src/lib/ytCache.ts`.
  - **CardForm**: ao colar o link preenche título, mostra capa/canal/duração e oferece **importar capítulos** da descrição como marcadores.
  - **CardList**: selo "Vídeo indisponível" (checagem em lote, cache 7 d). **IA** (`analyzeSection`) recebe título — canal (duração) do cache.
  - **Importar playlist** guarda histórico (`yt:playlists`) e oferece **atualizar** trazendo só vídeos novos.
  - **Sugestões diárias**: painel da etapa tem guias **Rotina | Acervo** (`SuggestionsTab.vue`, `useDailySuggestions`). O primeiro cliente do dia faz claim transacional em `ytDaily/{dia}`, lê uploads dos canais curados (1 un./canal), filtra (60 s–30 min, incorporável, sem repetir 7 dias) e o Gemini escolhe até N por etapa (N configurável 1–10 em `ytConfig/settings`, padrão 3; `pickDailyVideos`, validado por `sanitizeDaily`; sem IA, `fallbackDaily` pega os uploads mais recentes). Demais clientes só leem.
  - **Acervo** (`LibraryTab.vue`, `useVideoLibrary`, `ytLibrary/{videoId}`): lista única com **Sugestões de hoje** (`SuggestionsTab.vue`) e **Histórico**; buscar ou ligar **Salvos** (`users/{uid}/favorites` ∪ vídeos dos cards, arquivados inclusive, com "Desarquivar") junta tudo numa lista ("Resultados" na busca, "Salvos" no filtro). Chip "Todas as etapas" no título do Histórico. Card único `VideoCard.vue` (a miniatura toca, um player por vez; compacto no Histórico). O acervo acumula os vídeos sugeridos e os dos cards (comunidade, pendentes até o admin aprovar). A geração diária evita vídeos sugeridos nos últimos 30 dias ou já na rotina. Cache local com sincronização incremental por `updatedAt`. Detalhes: `context/25-biblioteca-videos.md`.
  - **Lista da etapa (`StageView`):** abas + cabeçalho da lista (ou "Canais" na guia Acervo) formam um bloco fixo com blur ao rolar (`<Teleport defer to="#list-sticky-head">`). No desktop a lista tem largura ajustável por alça (300–640px, máx. 50% da área, salva em `stage-list-width`) e os cards se reorganizam em grade. A Dica do dia é um popover (`DailyAdvice.vue`) aberto pela lâmpada ao lado do título, buscada só ao abrir.
  - **Curadoria de canais** (`CuratorPanel.vue`, item abaixo de "Importar playlist"; abas por instrumento Canto/Violão/Teoria, combobox de canais existentes no "Adicionar canal"; etapa sem canal mostra convite na guia Acervo, aberto via `useCuratorRequest`): admin (`ADMIN_UID` em `src/lib/ytCuration.ts`) faz CRUD de `ytChannels`, modera `ytChannelSuggestions`, define sugestões por etapa, vê a cota e regera as sugestões; a guia Acervo mostra os canais da etapa (recolhível, com link); demais usuários veem canais por etapa e sugerem canais.
  - **Regras** versionadas em `firestore.rules` + `firebase.json` (publicar via console/CLI).

### Versão e Novidades (Release Notes)
- **Fonte única:** `src/data/releaseNotes.ts` (`RELEASE_NOTES`, mais recente primeiro). A primeira entrada é sempre a versão do `package.json` (garantido por `src/data/releaseNotes.spec.ts`). Texto voltado ao usuário.
- **Várias versões de uma vez:** o modal automático e a tela de atualização listam tudo desde a versão do aparelho (`notesBetween`; `/version.json` leva `history`).
- **Itens tipados por cor:** cada item é `{ kind: 'feat' | 'fix', text }`. `feat` aparece em verde (etiqueta "Novo") e `fix` em vermelho (etiqueta "Correção"), via `ReleaseNoteItem.vue`, no modal de Novidades e na tela de atualização (`/version.json` leva os itens tipados). O teste exige `kind` em todos os itens.
- **Menu da conta › Novidades** (`ReleaseNotesModal.vue`, antes de "Sair"): histórico completo, versão atual destacada com a tag "Atual".
- **Após atualizar:** na primeira abertura da nova versão o modal abre sozinho em modo `latestOnly` ("O que há de novo", com todas as versões desde a última vista). Ao fechar, grava `trilha-canto-seen-version` no `localStorage` e não abre mais. Não abre na primeira instalação; o item do menu mostra um ponto amarelo até ser visto.
- **Tela de atualização** (`ForceUpdateScreen.vue`): o plugin `appVersionManifest` (`vite.config.ts`) publica em `/version.json` os `notes` da versão nova; `useForceUpdate` expõe `latestNotes` e a tela mostra "O que há de novo" antes do botão Atualizar. Pré-visualização em dev: `/?nova-versao`.

### Streak (Ofensiva)
- Dias consecutivos de prática (current + recorde)
- Botão no header (`AppHeader.vue`): chama SVG acesa e tremulando quando hoje já conta, etapas concluídas em verde e tooltip com recorde/total
- Modal `StreakHistoryModal.vue`: calendário mensal navegável (setas/PageUp/PageDown), detalhe do dia (etapas, cards concluídos por etapa — recolhidos por padrão —, tempo treinado (estimado nos dias antigos) e sequência), frase de incentivo com o nome do usuário (90 frases em `src/data/streakPhrases.ts`, 3 por dia) e rajada de 🔥/🚀 ao passar o mouse na chama
- `DayRecord.cards` guarda os nomes dos cards concluídos por etapa (podados após 90 dias); `totalDuration` é o tempo dos treinos encerrados no dia (`real`); dias anteriores à v6.2 guardam a soma dos vídeos (`durationFromCards`)
- O dia conta assim que **pelo menos 1 etapa** for concluída (`streakStore.syncToday`, observado em `App.vue`); novas etapas atualizam o registro do dia
- Persiste em localStorage e no Firestore; ao logar, `syncFromCloud` **mescla** (dias só locais são preservados e enviados para a nuvem)

### IA Generativa (Firebase AI Logic)
- Modelo: Gemini 3.5 Flash-Lite via `firebase/ai`
- Analisa seção ativa: gera feedback + sugestões
- Rate limiting local: 1500 req/dia, 10 req/min
- Avisos progressivos: 80% (amarelo), 95% (vermelho), 100% (bloqueio)

## Firebase (Plano Spark)
- Config via `.env` com prefixo `VITE_`
- Projeto: `app-trilha-de-canto`
- Limites Spark: 1500 req/dia Gemini Flash, 10 req/min
- Auth: Google Authentication — obrigatória: sem login o app mostra só a `LoginScreen` (logo animado `AppLogo`, compartilhado com o cabeçalho); no F5 o `AppSplash` cobre a sessão e o sync da nuvem (`authStore.ready`), o avatar carrega com fade e o `YouTubePlayer` mostra capa + carregamento/erro e reaproveita o mesmo iframe entre vídeos (mantém a tela cheia)
- Atualização obrigatória: `/version.json` (gerado na build a partir de `minAppVersion` do `package.json`; a versão exibida é o `version` do `package.json`, incrementado em SemVer a cada commit `fix`/`feat` na main) bloqueia versões antigas com a `ForceUpdateScreen` (que também lista as novidades da nova versão), no mesmo visual da tela de login (`mode="required"`; o modo `available` atende ao aviso de nova versão do service worker)
- DB: Firestore para sincronização de rotina e streak entre dispositivos. Estrutura:
  - Coleção `users` -> documento `{uid}` contendo os campos `{ routine, streak }`
  - `users/{uid}/sessions`, `journal`, `stats` (treinos, diário e totais; ver `context/29`)
- Sem Cloud Storage (vídeos por URL externa)

## Design e Estilização
- Fonte da verdade visual: `DESIGN.md` (tokens em `:root` de `src/App.vue`)
- Tema escuro tonal (#080A16, superfícies surface-0/1/2), sem glassmorphism
- Tema claro opcional: seletor Sistema/Claro/Escuro no menu da conta (`composables/useTheme.ts`, `localStorage` `trilha-theme`, `data-theme` no `<html>` aplicado no `index.html` antes do paint); overrides em `:root[data-theme='light']`. Componentes usam tokens de papel (`--accent-ink`, `--on-accent`, `--inverse-bg` etc.), nunca hex fixo
- Amarelo (#FACC15) só para o "agora" e a ação principal (One Light Rule); ações secundárias são neutras
- Verde (#22C55E) para completados e streak
- Roxo (#8B5CF6) para IA
- Escala tipográfica por tokens `--fs-*` (inclui `--fs-display`, `--fs-display-sm`, `--fs-readout` para leituras de prática)
- Native HTML/CSS customizado
- Responsivo (mobile-first)
- **Rolagem no mobile (≤900px):** a página não rola. `App.vue` envolve a `FocusBar` e a rota em `.app-scroll`, única área de rolagem; cabeçalho, `.mobile-bar` e `.app-tabs` ficam fixos (as abas continuam escondidas durante a prática e com painel inferior aberto). Trocar de rota volta ao topo. No desktop o wrapper é `display: contents`. No navegador do celular a barra de endereço não recolhe e o "puxar para atualizar" nativo pode não funcionar. Coberto por `e2e/mobile-layout.spec.ts`.
- **Etapa no mobile (`StageView.vue`, ≤900px):** a barra de progresso vira uma trilha segmentada (um segmento tocável de 40px por exercício: verde = concluído, amarelo = card atual) que navega entre os cards. O detalhe do card vem logo abaixo; a lista completa fica recolhida em "Ver todos os exercícios (N)" e voltam a recolher ao trocar de etapa. Com a lista recolhida, trocar de card não rola a página. No desktop a mesma trilha segmentada aparece mais baixa (20px), ao lado das duas colunas; não há mais barra contínua de %.

## Estrutura de Arquivos
```
├── CLAUDE.md                                # Roteador de contexto e guia operacional (Claude Code)
├── GEMINI.md                                # Visão consolidada do produto e regras globais
├── CONTEXT.md                               # Glossário de domínio (Cadência, Repetição, Instrução do card)
├── context/                                 # Especificações modulares (01..27-*.md)
└── src/
    ├── lib/firebase.ts, ai.ts, trails.ts, trailAi.ts, intervals.ts, guitarTuning.ts, historyKeys.ts, instrumentPicker.ts, nodeMigrations.ts, cadence.ts, celebrationSound.ts, dailyAdvice.ts, date.ts, notes.ts, midi.ts, pianoSamples.ts, tunerPrefs.ts, moods.ts, schedule.ts, agendaAdapter.ts, repertoire.ts, training.ts, trainingSync.ts, outbox.ts, trailLink.ts
    ├── types/index.ts
    ├── data/releaseNotes.ts                  # Notas de versão exibidas no app (Novidades), itens feat (verde) / fix (vermelho)
    ├── stores/trails.ts, routine.ts, player.ts, streak.ts, aiUsage.ts, auth.ts, metronome.ts
    ├── composables/usePwa.ts, useForceUpdate.ts, useMapCollapsed.ts, usePanelLayout.ts, useVoiceCoach.ts, useTheme.ts, useAudioSynthesizer.ts, usePitchTracker.ts, useMicDevices.ts, useSoundInstrument.ts, useMidiInput.ts, useTunerTarget.ts, useFocusTrap.ts, useCardStagger.ts, listMotion.ts
    ├── components/agenda/AgendaCalendar.vue, AgendaClock.vue, AgendaList.vue, EventDetail.vue, EventSongs.vue, SlotForm.vue
    ├── components/training/TrainingPrompt.vue, TrainingForm.vue
    ├── components/AnimatedNumber.vue, stage/SuggestionsTab.vue, stage/LibraryTab.vue, stage/VideoCard.vue
    ├── views/TunerFullscreen.vue, MetronomeFullscreen.vue   # Modos em tela cheia
    ├── components/tuner/PianoKeyboard.vue, VoicePartPicker.vue
    ├── components/TrailLauncher.vue, TrailsPage.vue, TrailCreatePage.vue, TrailAiPage.vue, AiQuotaHint.vue, IntervalTrainerModule.vue, stage/InstrumentPicker.vue, RoadmapScene.vue, ExerciseModal.vue, PlayerControls.vue, StreakHistoryModal.vue, MetronomeWidget.vue, WorkoutCelebrationModal.vue, BreathingStepperModule.vue, VocalizePitchModule.vue, DailyAdvice.vue, RichTextEditor.vue, YouTubePlayer.vue
    ├── App.vue, main.ts, router/index.ts
```

## Plano Futuro (Blaze)
- Migrar para plano Blaze (custo zero dentro dos limites)
- Ativar Cloud Storage para upload de vídeos de prática

## Arquitetura de Informações de Contexto (Progressive Disclosure)
Para atender múltiplos agentes de IA (Gemini/Antigravity e Claude Code) sem inflar o consumo de tokens, a documentação segue uma arquitetura em **4 camadas sob demanda**:

1. **`CLAUDE.md` (Camada 1 — Roteador):** Carregado automaticamente pelo Claude Code. Define comandos, invariantes técnicos e os gatilhos explícitos de quando ler `GEMINI.md` ou consultar cada documento em `context/`. Não usa imports `@arquivo` inline para preservar o carregamento sob demanda.
2. **`GEMINI.md` (Camada 2 — Visão Consolidada):** Carregado automaticamente pelo Gemini/Antigravity e consultado sob demanda pelo Claude em tarefas cross-domain, novas funcionalidades, validação de regras globais de UX/produto e revisão pré-commit.
3. **`context/01..29-*.md` (Camada 3 — Especificação Modular):** Documentação técnica por domínio, lida apenas quando o agente atua no módulo correspondente:
   - **Arquitetura, Config, Types & Layout:** `01-arquitetura.md`, `02-configuracao.md`, `03-types.md`, `15-app-vue.md`, `16-main-ts.md`
   - **Stores Pinia:** `06-store-routine.md`, `07-store-player.md`, `08-store-streak.md`, `09-store-ai-usage.md`, `20-store-auth.md`, `22-store-metronome.md`
   - **Componentes & Design:** `11-component-roadmap-scene.md`, `12-component-exercise-modal.md`, `13-component-player-controls.md`, `14-component-streak-history-modal.md`, `18-design-system.md`
   - **Módulos de Áudio, Respiração & Afinação:** `24-modulos-respiracao-e-afinacao.md`
   - **Firebase & IA:** `04-firebase.md`, `05-firebase-ai.md`
   - **PWA & Responsividade:** `23-pwa-e-responsividade.md`
   - **Histórico & Governança:** `19-recent-updates.md`, `21-agent-workflow.md`
4. **`src/` e `e2e/` (Camada 4 — Fonte da Verdade):** Implementação e testes reais.
   - *Registros históricos/legados (não seguir como padrão ativo):* `context/10-composable-threejs.md` e `context/17-gemini-md.md` pertencem à fase inicial em Three.js; `Objetivo.md` é o briefing inicial dos módulos interativos (menciona Quasar, mas o projeto real utiliza exclusivamente HTML/CSS/SVG nativos).

## Regras de Workflow do Agente (CRITICAL)
- **ATENÇÃO ANTES DE COMMITAR:** Sempre antes de realizar qualquer `git commit` ou criar pull requests, o agente DEVE revisar e atualizar a documentação presente na pasta `/context`, o arquivo `GEMINI.md` e o arquivo `CLAUDE.md`. É responsabilidade do agente garantir que a documentação de arquitetura, estados (stores), componentes, rotas de contexto e regras esteja sempre sincronizada com o código atual antes de persistir as mudanças no repositório.
- **Versão + Release Notes:** em todo commit `feat`/`fix` na main, incrementar a versão (`npm version <patch|minor|major> --no-git-tag-version`) e adicionar a entrada correspondente no topo de `src/data/releaseNotes.ts` com a mesma versão do `package.json`, cada item com `kind: 'feat'` (verde) ou `kind: 'fix'` (vermelho) (ver seção "Versão e Novidades").
- **Apagar branch após merge:** após todo merge de uma branch na `main` (inclusive fast-forward ou PR), conferir que ela entrou por completo (`git branch --merged main`) e então apagá-la: local com `git branch -d <branch>` e, se existir, remota com `git push origin --delete <branch>` (remover antes o worktree, se houver). Nunca usar `-D` para forçar; se o Git recusar, há commits fora da `main` — avisar o usuário. A `main` nunca é apagada.
