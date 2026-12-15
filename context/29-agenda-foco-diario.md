# Agenda, Foco, Diário, Perfil e Planos (v5.0 – v5.10)

Spec: `docs/superpowers/specs/2026-12-11-v5-agenda-foco-diario-design.md`. A v5 troca a página inicial (launcher) por abas: **Agenda**, **Foco**, **Planos**, **Diário** e **Perfil**. A agenda de treinos mora no Google Agenda do usuário.

## Rotas e abas

| Rota | Tela | Observação |
|---|---|---|
| `/` | redirect | `resolveInitialRoute` (`src/lib/initialRoute.ts`): `/foco` se há horário agora e `focusOnOpen`, senão `/agenda`. Se os horários chegam depois (cache/primeira leitura), `useFocusOnOpen` confere uma vez e troca para `/foco`, nunca depois que a pessoa navegou |
| `/agenda` | `views/AgendaView.vue` | relógio/grade do dia, semana e mês; detalhe do evento com músicas; criar/mover/editar horários |
| `/foco` | `views/FocusView.vue` | lição (o horário atual, o próximo e a agenda de hoje ficam na `FocusBar`) |
| `/planos` | `views/PlansView.vue` | Minhas trilhas (antes `TrailsPage`); aceita `?instrumento=`. Mantém um `div.plans` como raiz fixa: `TrailsPage` troca de elemento ao criar trilha e a `<Transition>` de rota deixaria o novo em `opacity: 0` Nada ao lado da raiz no `<template>`, nem comentário: em dev ele vira uma segunda raiz e a tela seguinte não monta. |
| `/diario` | `views/DiaryView.vue` | sessões, humor, anotações, totais mensais/anuais |
| `/perfil` | `views/ProfileView.vue` | tema, voz do coach, agenda, preferências, Novidades (substitui o menu do avatar) |
| `/afinador`, `/metronomo` | telas cheias | inalteradas |

`App.vue` não usa `<router-view>`: escolhe a tela por `route.name`. `components/AppTabs.vue` é a barra de abas (rodapé no mobile, topo no desktop). No mobile ela some com `body.sheet-lock` (StageMap) ou `playerStore.isPlaying`.

Atalhos globais (mesmas guardas do `goToModeByKey`: inputs, edição, modificadores, diálogo aberto): `1` Agenda, `2` Foco, `3` Planos, `4` Diário. `← →` (`FocusTools.step`) percorrem, em anel, [botão de trilha, Foco, Afinador, Metrônomo]; com o botão de trilha em foco ele vira split (animação GSAP) e só `↑ ↓` trocam de trilha, sem abrir a lista e parando nas pontas. Fora dele `↑ ↓` trocam de card (`StageView`) e, com o seletor aberto, andam na lista. Dígitos e `← →` valem também no modo Teclado do afinador.

## Google Agenda

- `src/lib/googleAuth.ts`: Google Identity Services (token client, carregado sob demanda). Escopos exatos (`CALENDAR_SCOPES`): `calendar.app.created`, `calendar.calendarlist.readonly`, `calendar.events.readonly`. Escrita só na agenda criada pelo app; as demais são só leitura.
- Token de acesso em memória e em `localStorage` (`trilha-musical-cal-token:v1`, com a validade de ~1 h; apagado ao vencer, desconectar ou sair), além do marcador `trilha-musical-cal-connected:v1` ("já conectou antes"). Reconectar envia o id da agenda principal como `login_hint`. Estados: `disconnected | connected | needsReconnect | unavailable`.
- A janela do Google só abre num toque (sem gesto o navegador bloqueia): ao abrir o app com o marcador e sem token válido o estado é `needsReconnect` e a Agenda mostra o cache; `getToken` nunca pede token sozinho (`CalendarTokenError`). "Conectar" pede o consentimento completo só na primeira vez; "Reconectar agenda" (`reconnect`) usa `prompt: ''`. Conectar/Reconectar atualiza a lista de agendas e reaproveita uma agenda "Trilha Musical" existente.
- Sair da conta (ou trocar de conta) zera token (sem revogar), marcador, agendas, eventos, preferências da agenda e a sessão em curso (`resetForLogout` nos stores `calendar` e `sessions`).
- `unavailable` quando falta `GOOGLE_CLIENT_ID`: a aba Agenda mostra "Agenda indisponível neste ambiente" e o resto do app funciona.
- `src/lib/calendarApi.ts`: cliente REST (`createCalendarApi`), `toGoogleEvent`/`fromGoogleEvent`, escopo de edição `SlotScope = 'one' | 'following'`. "Este e os seguintes" em recorrência: o evento antigo termina antes da ocorrência (`UNTIL`) e um novo começa nela com a nova regra (`src/lib/rrule.ts`). Sem internet lança `CalendarOfflineError`.
- Agenda criada: `Trilha Musical`. Propriedades privadas do evento: `app=trilha`, `trailId=<id>`, opcional `kind=extra`. Lembrete padrão `{ method: 'popup', minutes: 10 }`.
- `src/stores/calendar.ts` (`useCalendarStore`): agendas, visíveis, `trailEvents`, `offline`, `needsReconnect`. Leitura: janela = semana visível −7 dias … +7 dias, `singleEvents=true`, `orderBy=startTime`, sem `syncToken`. Cache por `calendarId+janela`, validade `CACHE_TTL_MS = 300_000` (5 min), persistido em `trilha-musical-cal-cache:v1` (até 6 janelas, carimbado com o uid, junto com a lista de agendas `{id, summary, color, isTrail}` para o Perfil e as cores depois de recarregar) para uso offline. Cor de agenda desconhecida não é gravada (calculada ao mostrar). Sem token válido não busca: serve o cache.
- Falhas: 401 da API tenta uma vez de novo; se falhar, desfaz a mudança otimista e vira `needsReconnect` ("Reconectar agenda"). Falta de token não é repetida; offline mostra o cache com selo "offline" e desabilita criar/mover (`OFFLINE_MSG`); o Foco continua sugerindo o horário a partir do cache.
- Preferências da agenda no doc `users/{uid}`, campo `calendarPrefs: { trailCalendarId, visible: string[] }`.
- Visualização: `vue-cal` via `src/lib/agendaAdapter.ts`; componentes em `src/components/agenda/` (`AgendaCalendar`, `AgendaClock`, `AgendaList`, `AgendaEventCard`, `EventDetail`, `EventSongs`, `SlotForm`, `RecurrenceScopeDialog`). Testes/E2E usam `src/lib/fakeCalendar.ts` (`createFakeCalendarDeps`, `setCalendarDeps`).

## Interface (revisão v5.2)

- Relógio do dia (`AgendaClock.vue`): 4 quadrantes de 6 h com divisórias em 00/06/12/18 (cores só dos tokens), "agora" amarelo, selo/ícone de feito e perdido (arco e lista mobile). Sem preferência, a Agenda abre em Dia · Relógio.
- Diálogos (`SlotForm`, `RecurrenceScopeDialog`, `JournalPromptModal`): Esc, retorno de foco ao abridor e `trapTab` (`composables/useFocusTrap.ts`). O `SlotForm` não prende o foco enquanto o diálogo de escopo está por cima (`suspended`).
- Avisos: `useUndo().notify(msg, action?)` mostra um aviso sem ação ou com ação; `offerUndo` é o caso com "Desfazer". Excluir horário avulso oferece desfazer (recria o evento); em série não, porque o escopo já foi confirmado.
- Humor: `MoodFace.vue` + `lib/moods.ts`; a cor é uma escala de dados derivada dos tokens, não um estado de interface.
- Diário: erro de carga tem "Tentar de novo"; vazio por filtro tem "Limpar filtros" (`hasFilters`), distinto do diário vazio.
- Piano na tela (`PianoKeyboard.vue`): além do ponteiro, Enter/Espaço tocam a tecla focada.
- Foco: `components/focus/FocusSession.vue`, dentro da `FocusBar`. Com treino aberto, "Treinando {trilha} · N min" e "Encerrar treino"; sem treino, o horário atual (ou o `NextSlotCountdown`) e "Iniciar treino de {trilha}" (mais "Iniciar {horário}" quando o horário é de outra trilha). "Hoje (n)" é uma lista sobreposta (`TodayTimeline`).

## Agenda hoje (v5.10)
- **Entrada:** `useAppPrefs.agendaView` (Perfil › Agenda): Dia Relógio/Grade, Semana ou Mês; sem escolha, Dia · Relógio. O formato do dia fica ao lado de "Hoje" (ícones no desktop, texto no celular).
- **Celular (≤768px):** cabeçalho fixo e só o corpo rola (`.ag-view` ocupa a altura, `App.vue`); "Novo horário" é um "+". Semana e Mês usam `AgendaList` (lista por dia; mês com pontos e lista do dia), sem arrastar; a vue-cal segue montada e oculta para emitir `@range`.
- **Desktop:** o relógio preenche a área livre. A grade rola para as 07:00 também ao voltar a aparecer.
- **Detalhe (`EventDetail`):** qualquer evento, inclusive pessoal ou offline. Fechar e editar horário são ícones no topo; o rodapé é só das ações do treino. Com treino registrado mostra só o feito ("17:28 – 18:20 · 52 min treinados", cards por etapa com "×2") e "Corrigir treino"; sem registro, em horário de trilha já começado, "Registrar treino" e, em andamento, "Iniciar treino". O trecho do app é retirado da descrição exibida. Músicas numa seção recolhida "Músicas"; aberta, no desktop fica à direita com tamanho fixo.
- **Músicas (`EventSongs`, `lib/repertoire.ts`):** cards da etapa "Repertório" de Canto/Violão, marcados em `Exercise.events` (id da série ou do evento), no próprio documento da trilha; sem coleção nova. Campo único busca ou cria; "Abrir repertório" leva à etapa no Foco. "Novo horário" também marca/cria músicas. `Exercise.loop` repete o vídeo no Foco. Próximo passo (presença): `docs/superpowers/specs/2026-12-12-vinculo-eventos-agenda-design.md`.

## Treino (v6.2)

Spec: `docs/superpowers/specs/2026-12-14-treino-iniciado-pelo-usuario-design.md`. **Nada começa nem termina sozinho**: não há entrada automática, "Começar antes", treino extra ao escolher trilha nem encerramento por fim de horário ou celebração.

- **Cards:** marcar como feito registra o card (`routine.toggleExercise` → `sessions.logCard`). Num card feito o ✓ vira "Repetir exercício" (`repeatExercise`, "×2"); o detalhe do card tem "Desmarcar". `composables/useCardDone.ts` cuida do toque e do "Desfazer".
- **Sem treino aberto** os cards ficam nos marcados do dia (`trilha-musical-marks:v1`) e `components/training/TrainingPrompt.vue` pergunta: "Iniciar treino", "Ver o que marquei (n)", "Agora não" (vale pela trilha até o dia virar). Card de outra trilha com treino aberto: "Encerrar A e iniciar B?".
- **Um treino por vez** (`trilha-musical-active-session:v2`, migra a v1). Aberto há 3 h (`FORGOTTEN_MS`), o mesmo cartão pede a hora de término (sugere a do último card) ou "Ainda estou treinando" (adia 1 h, só nesta abertura). Menos de 1 min (`MIN_TRAINING_MS`) é descartado.
- **Registrar, corrigir e excluir** (`TrainingForm.vue`; `registerTraining`, `editTraining`, `deleteTraining`): horas e exercícios. Excluir devolve o evento ao horário original (e volta o "Perdido" se já passou) ou apaga o evento criado pelo treino; a anotação fica sem vínculo.
- **Registro:** `id` próprio (32 hex, também id válido de evento); `eventId` liga ao horário (`null` enquanto não enviado; ausente em registros antigos, em que o id é o do evento — usar `eventIdOf`). `cards: LoggedCard[]`. O treino cumpre o horário livre da mesma trilha no mesmo dia com início mais próximo (`pickSlot`); senão ganha evento próprio.
- **Fila** (`lib/outbox.ts` + `lib/trainingSync.ts`): grava no Firestore e depois no Google, na ordem; sem rede ou token, espera (reenvia na abertura, ao reconectar e no `online`). Operações `write`, `event`, `restore`, `remove`, `link`. Erros permanentes do Google (400/404/409/410) saem da fila.
- **Google Agenda:** o evento passa ao horário real e a descrição ganha o trecho `— Trilha Musical — … — fim —` (link, horas, minutos, o que foi feito). Só esse trecho é reescrito; o texto da pessoa fica. Em série, só a instância.
- **Link da trilha** (`lib/trailLink.ts`): `/?trilha=<id>` abre o Foco na trilha, com o instrumento. O router guarda a trilha em memória, `App.vue` e `trails.syncFromCloud` aplicam (`applyLinkedTrail`). O link entra em horário novo, troca de trilha, envio de treino e, uma vez por conta, nos horários futuros de 90 dias (`trilha-musical-links:v1:<uid>`; série no evento-mestre). Usa a origem atual (em dev, `localhost`).

- **6.2.1:** encerrar com menos de 1 min devolve os cards aos pendentes e avisa; encerrar um treino esquecido pergunta a hora do fim; o cartão de perguntas fica no topo.

## Sessões, Diário e totais

- `src/lib/schedule.ts`: `currentSlot`, `nextSlot`, `todayTimeline` (`done | missed | now | upcoming`), `weekWindow`.
- `src/lib/sessions.ts` (puro): `statsKeys`, `statsDelta`, `statsChange`, `moodDelta`, `missedRecord`, `missedToBackfill`.
- `src/lib/training.ts` (puro): cards do treino, `pickSlot`, `appBlock`/`withAppBlock`, `validateTimes`, `timeAfter`.
- `src/stores/sessions.ts` (`useSessionsStore`): marcados, treino aberto, envio, registrar/corrigir/excluir, `revision` (as telas recarregam), `todaySeconds`/`refreshDay` (tempo da ofensiva), diário (paginado, 50) e backfill de "Perdido" (máx. 90 dias, a partir de `trilha-musical-last-open:v1`; a fila é enviada antes — `useSessionsOnOpen`).
- Só "Feito" e "Perdido" (status antigos `partial`/`extra` contam como feito).
- Treino que atravessa a meia-noite entra no dia/mês do **início local**.
- `src/composables/useSessionTracker.ts`: relógio de 30 s; horário atual, próximo e treino esquecido.
- `src/composables/useAppPrefs.ts`: `trilha-musical-focus-on-open:v1` (padrão `true`). As chaves antigas `start-last` e `auto-enter-slot` são apagadas.

Firestore: `users/{uid}/sessions/{id}`, `users/{uid}/journal/{id}`, `users/{uid}/stats/{YYYY-MM}` e `users/{uid}/stats/{YYYY}` (`minutes`, contagens por status, `byInstrument`, `byTrail`, `days`, `moodSum`/`moodCount`). Regras em `firestore.rules`.

## Setup do Google Cloud

1. No projeto do Firebase/Google Cloud, ativar a **Google Calendar API**.
2. Em Credenciais, criar um **OAuth Client ID** do tipo *Aplicativo da Web* com as **origens JavaScript autorizadas**: `http://localhost:5173` (dev) e a origem de produção (sem redirect URIs: o fluxo é o token client do GIS).
3. Tela de consentimento OAuth em modo **Teste**, adicionando o(s) usuário(s) de teste (os escopos são sensíveis; publicar exige verificação do Google).
4. Colocar o Client ID em `GOOGLE_CLIENT_ID` (`.env.local`; modelo em `.env.example`; tipagem em `env.d.ts`).
