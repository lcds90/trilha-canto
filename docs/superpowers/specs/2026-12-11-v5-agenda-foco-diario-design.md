# v5.0.0 — Agenda (Google Agenda), Foco, Planos, Diário e Perfil — Design

Origem: entrevista (grilling) de 2026-12-11, decisões Q1–Q25. Este documento é a fonte das decisões; o plano em `docs/superpowers/plans/2026-12-11-v5-agenda-foco-diario.md` implementa.

## Objetivo

Acompanhar os treinos em sincronia com o Google Agenda, ver a rotina pessoal junto, praticar a trilha do horário no **Foco**, anotar cada sessão no **Diário** e guardar desde já os dados para uma retrospectiva mensal/anual, sem custo e com pouco uso da API.

## Navegação (Q3, Q16, Q20, Q21)

- 4 abas com rota própria: **Agenda** `/agenda` (inicial), **Foco** `/foco`, **Planos** `/planos` (a antiga "Minhas trilhas"), **Diário** `/diario`. Botão voltar funciona entre elas.
- **Perfil** `/perfil`: aberto pelo avatar do header; o menu suspenso do avatar é removido.
- Atalhos globais novos: `A` Agenda, `F` Foco, `P` Planos, `D` Diário (letras livres hoje). Os atuais seguem; `1` passa a ir para o Foco (antigo "Lições").
- Mobile: barra de abas fixa embaixo; some (com animação) enquanto o bottom sheet do exercício está aberto ou um exercício está tocando. Desktop: abas no `AppHeader`.
- Ao abrir o app (rota `/`): se há um horário agendado em andamento e a preferência "Abrir no Foco durante um horário" está ligada (padrão **ligada**), vai para `/foco`; senão `/agenda`.
- Afinador e metrônomo em tela cheia continuam como rotas à parte.

## Google Agenda (Q1, Q2, Q6, Q10, Q11, custo)

- **Direção:** lê as agendas pessoais escolhidas (só leitura) e escreve só numa agenda secundária criada pelo app, **"Trilha Musical"**.
- **Escopos mínimos:** `calendar.app.created` (criar a agenda "Trilha Musical" e gerenciar só os eventos dela), `calendar.calendarlist.readonly`, `calendar.events.readonly`. O app não consegue alterar as agendas pessoais.
- **Token:** Google Identity Services (token client) no navegador; renovação silenciosa; se falhar, aviso "Reconectar agenda". Token só em memória. Continua no plano Spark (sem Cloud Functions). Client ID restrito às origens do app.
- **Consentimento:** modo Teste (usuário de teste), com o aviso de "app não verificado" exibido no Perfil.
- **Custo:** Calendar API sem cobrança; Firestore dentro da cota Spark.
- **Fonte da verdade do plano:** o Google Agenda. Cada horário de treino é um evento da "Trilha Musical" com `extendedProperties.private.trailId`. Repetição via RRULE do Google. Evento sem `trailId` = "Treino sem trilha" (o Foco pede para escolher).
- **Leitura econômica:** janela curta (semana visível ± 1 semana) + sincronização incremental (`syncToken`) na agenda "Trilha Musical"; última leitura em cache local para uso offline.
- Agendas visíveis: lista do Google com as cores dele, liga/desliga, salvo no Firestore; padrão = principal + "Trilha Musical".
- Quem não conecta usa o app como hoje; a Agenda mostra "Conectar Google Agenda".

## Agenda (Q4, Q12)

- **vue-cal v5 + date-fns (pt-BR) + GSAP.** Eventos renderizados por slot com componentes próprios, animados ao criar, mover, concluir e excluir.
- Padrão: Semana no desktop, Dia no mobile; alterna Dia/Semana/Mês.
- Clicar/arrastar no vazio cria horário: trilha, início, duração, repetição (nenhuma / dias da semana / diária). Lembrete popup de 10 min no evento.
- Arrastar move; puxar a borda muda a duração; grava no Google. Evento recorrente: "Só este" / "Este e os seguintes".
- Eventos pessoais: só leitura (não arrastam).
- Engrenagem leva a `Perfil → Agenda`.

## Foco (Q7, Q9, Q13, Q19)

- **Durante um horário:** cartão de sugestão "Seu horário agora: <trilha> — Entrar". Preferência "Entrar sozinho na trilha do horário" (padrão **desligada**, `localStorage`), com link "Entrar sempre sozinho" no cartão. Se já estiver em outra trilha: "Trocar a trilha deste horário" ou "Treino extra".
- **Sem horário agora:** próximo horário com contagem regressiva e "Começar antes"; botão "Continuar <última trilha>"; linha do tempo de hoje (concluído / parcial / perdido / próximos); "Treinar outra trilha" abre o `TrailLauncher`.
- **Treino fora do horário:** ao começar, cria evento "agora → agora + estimativa" (soma dos vídeos da trilha; 30 min sem vídeos); ao encerrar, ajusta o fim para o real.
- `StageMap`/`StageView` passam a viver dentro do Foco.
- A opção "Sempre abrir na última trilha" e o item "Página inicial" saem; a chave `trilha-musical-start-last:v1` é apagada na migração.

## Sessões e Diário (Q5, Q8, Q14, Q22–Q24)

- **Sessão** (`users/{uid}/sessions/{id}`): data, `trailId`, instrumento, início/fim planejados e reais, situação (`done` / `partial` / `missed` / `extra`), minutos, quantidade e ids curtos dos cards concluídos, humor, `journalId`. < 1 KB.
- **Fim da sessão** (pede o diário uma vez por sessão, pulável): trilha concluída (junto da celebração), horário termina com o app aberto, ou botão "Encerrar treino".
- **Diário** (`users/{uid}/journal/{id}`): texto + humor 1–5, ligado à sessão/trilha. Não é copiado para o Google.
- **Aba Diário:** lista por data (recente primeiro), filtro por instrumento/trilha, busca sem acento, editar/excluir com desfazer, horários sem anotação como "Adicionar anotação", tocar leva ao dia na Agenda.
- **Perdidos com o app fechado:** ao abrir, uma consulta ao Google desde a última abertura (máx. 90 dias), só "Trilha Musical" com `trailId`, cria as sessões `missed` que faltam.

## Totais para retrospectiva (Q23, Q25)

- `users/{uid}/stats/{YYYY-MM}` e `users/{uid}/stats/{YYYY}` com incremento atômico a cada sessão encerrada: minutos por instrumento e por trilha, sessões feitas/parciais/perdidas/extras, soma e contagem de humor, dias praticados.
- Telas de resumo mensal/anual ficam para depois; os dados começam a ser gravados na 5.0.0.
- A ofensiva (`streak`) continua separada e sem mudança. Horário perdido não pune a ofensiva (Q15).

## Perfil (Q18)

Seções: Conta (foto, nome, e-mail, Sair) · Aparência (Tema) · Prática (Voz do coach `V`) · Agenda (conexão, agendas visíveis, aviso de app não verificado, link para a "Trilha Musical" no Google) · Foco (as duas preferências) · Conteúdo (Importar playlist, Curadoria com a regra atual) · Sobre (Novidades, versão). É a única fonte das preferências; o resto do app só tem atalhos para cá.

## Versão (Q17)

`feat!:` → **5.0.0**, com entrada em `src/data/releaseNotes.ts`. Docs: `GEMINI.md`, novo `context/29-agenda-foco-diario.md`, `CLAUDE.md` (roteador), `context/19-recent-updates.md`.
