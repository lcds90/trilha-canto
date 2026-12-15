# Agenda, Foco, Diário, Perfil e Planos (v5.0 – v5.10)

Spec: `docs/superpowers/specs/2026-12-11-v5-agenda-foco-diario-design.md`. A v5 troca a página inicial (launcher) por abas: **Agenda**, **Foco**, **Planos**, **Diário** e **Perfil**. A agenda de treinos mora no Google Agenda do usuário.

## Rotas e abas

| Rota | Tela | Observação |
|---|---|---|
| `/` | redirect | `resolveInitialRoute` (`src/lib/initialRoute.ts`): `/foco` se há horário agora e `focusOnOpen`, senão `/agenda`. Se os horários chegam depois (cache/primeira leitura), `useFocusOnOpen` confere uma vez e troca para `/foco`, nunca depois que a pessoa navegou |
| `/agenda` | `views/AgendaView.vue` | relógio/grade do dia, semana e mês; detalhe do evento com músicas; criar/mover/editar horários |
| `/foco` | `views/FocusView.vue` | lição (o horário atual, o próximo e a agenda de hoje ficam na `FocusBar`) |
| `/planos` | `views/PlansView.vue` | Minhas trilhas (antes `TrailsPage`); aceita `?instrumento=`. Mantém um `div.plans` como raiz fixa: `TrailsPage` troca de elemento ao criar trilha e a `<Transition>` de rota deixaria o novo em `opacity: 0` |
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
- Avisos: `useUndo().notify(msg, action?)` mostra um aviso sem ação ou com ação (ex.: "Tentar de novo" do treino extra); `offerUndo` é o caso com "Desfazer". Excluir horário avulso oferece desfazer (recria o evento); em série não, porque o escopo já foi confirmado.
- Humor: `MoodFace.vue` + `lib/moods.ts`; a cor é uma escala de dados derivada dos tokens, não um estado de interface.
- Diário: erro de carga tem "Tentar de novo"; vazio por filtro tem "Limpar filtros" (`hasFilters`), distinto do diário vazio.
- Piano na tela (`PianoKeyboard.vue`): além do ponteiro, Enter/Espaço tocam a tecla focada.
- Foco (v5.3): `components/focus/FocusSession.vue`, dentro da `FocusBar`, mostra "Agora HH:mm · título" com "Encerrar treino", ou o `NextSlotCountdown` (só "Começar antes"); `SlotSuggestion` abre abaixo da linha. "Hoje (n)" é uma lista sobreposta (`TodayTimeline`).

## Agenda hoje (v5.10)
- **Entrada:** `useAppPrefs.agendaView` (Perfil › Agenda): Dia Relógio/Grade, Semana ou Mês; sem escolha, Dia · Relógio. O formato do dia fica ao lado de "Hoje" (ícones no desktop, texto no celular).
- **Celular (≤768px):** cabeçalho fixo e só o corpo rola (`.ag-view` ocupa a altura, `App.vue`); "Novo horário" é um "+". Semana e Mês usam `AgendaList` (lista por dia; mês com pontos e lista do dia), sem arrastar; a vue-cal segue montada e oculta para emitir `@range`.
- **Desktop:** o relógio preenche a área livre. A grade rola para as 07:00 também ao voltar a aparecer.
- **Detalhe (`EventDetail`):** qualquer evento, inclusive pessoal ou offline. Horário de treino: "Editar horário" e, em andamento, "Começar/Continuar treino" (`enterSlot`). Tamanho fixo quando há músicas; no desktop, informações à esquerda e músicas à direita.
- **Músicas (`EventSongs`, `lib/repertoire.ts`):** cards da etapa "Repertório" de Canto/Violão, marcados em `Exercise.events` (id da série ou do evento), no próprio documento da trilha; sem coleção nova. Campo único busca ou cria; "Abrir repertório" leva à etapa no Foco. "Novo horário" também marca/cria músicas. `Exercise.loop` repete o vídeo no Foco. Próximo passo (presença): `docs/superpowers/specs/2026-12-12-vinculo-eventos-agenda-design.md`.

## Sessões, Diário e totais

- `src/lib/schedule.ts`: `currentSlot`, `nextSlot`, `todayTimeline` (`done | partial | missed | now | upcoming`), `estimateMinutes` (soma de `exerciseDuration` dos cards não arquivados, arredondada para cima a múltiplos de 5; `30` se 0), `weekWindow`.
- `src/lib/sessions.ts` (puro): `classifySession` (`missed | extra | done | partial`), `statsKeys`, `statsDelta`, `moodDelta`, `missedToBackfill`.
- `src/stores/sessions.ts` (`useSessionsStore`): sessão ativa em `trilha-musical-active-session:v1` (sobrevive a recarga; `finishing` guarda o fim real para retry), `startExtra`, `finish(reason)` com `completed | timeEnded | manual`, entradas de diário (paginadas, 50), backfill de perdidos (no máx. 90 dias, a partir de `trilha-musical-last-open:v1`; só eventos com trilha; `null` quando não deu para ler, e a abertura tenta de novo ao reconectar — `useSessionsOnOpen`).
- Fim real limitado: horário termina no máximo no fim planejado (encerrar tarde não infla os minutos); extra no máximo 3 h após o início (`EXTRA_MAX_MS`), e o evento extra é ajustado até esse teto. Horário vencido com o app fechado é encerrado por tempo na abertura (`finishIfExpired`) e antes de iniciar outra sessão. Sem conta, encerrar limpa a sessão e avisa "Entre na sua conta para salvar o treino". Fechar a celebração só encerra a sessão da trilha celebrada.
- `id` da sessão = `id` da instância do evento no Google: determinístico e idempotente entre aparelhos e no backfill (um documento só; totais incrementados uma vez, via transação).
- Sessão que atravessa a meia-noite ou o fuso entra no dia/mês do **início local**.
- `src/composables/useSessionTracker.ts`: relógio de 30 s; horário atual, próximo, conflito (sessão ativa de outra trilha), fim por tempo, entrada automática e horários dispensados.
- `src/composables/useAppPrefs.ts`: `trilha-musical-auto-enter-slot:v1` (padrão `false`) e `trilha-musical-focus-on-open:v1` (padrão `true`). `trilha-musical-start-last:v1` foi removida junto com o launcher.

Firestore: `users/{uid}/sessions/{eventId}`, `users/{uid}/journal/{id}`, `users/{uid}/stats/{YYYY-MM}` e `users/{uid}/stats/{YYYY}` (`minutes`, contagens por status, `byInstrument`, `byTrail`, `days`, `moodSum`/`moodCount`). Regras em `firestore.rules`.

## Setup do Google Cloud

1. No projeto do Firebase/Google Cloud, ativar a **Google Calendar API**.
2. Em Credenciais, criar um **OAuth Client ID** do tipo *Aplicativo da Web* com as **origens JavaScript autorizadas**: `http://localhost:5173` (dev) e a origem de produção (sem redirect URIs: o fluxo é o token client do GIS).
3. Tela de consentimento OAuth em modo **Teste**, adicionando o(s) usuário(s) de teste (os escopos são sensíveis; publicar exige verificação do Google).
4. Colocar o Client ID em `GOOGLE_CLIENT_ID` (`.env.local`; modelo em `.env.example`; tipagem em `env.d.ts`).
