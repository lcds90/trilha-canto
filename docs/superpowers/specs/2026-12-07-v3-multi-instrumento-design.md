# Design — v3.0.0 · Trilha de Aprendizado Musical (multi-instrumento)

Data: 2026-12-07 · Status: aprovado em conversa, aguardando revisão do documento

## 1. Intenção e porquê

O usuário (dono do app, uso pessoal) já estuda canto e violão e quer começar teoria musical. O app deixa de ser só de canto e passa a sustentar **várias trilhas pessoais por instrumento**, mantendo uma **ofensiva única**: o que importa é ter praticado música hoje. Teoria deve combinar aulas em vídeo com **exercícios de ouvido dentro do app**, intuitivos e animados.

Layout de referência: canvas "Trilhas multi-instrumento" (https://claude.ai/artifact/2NBbDq8KTF956aKvtPB8Kr). Telas: Home, Seletor de instrumento, Minhas trilhas, Teoria Musical, Criar com IA, Criar do zero. A tela **Comunidade e a opção "Pública" ficam fora** desta versão.

## 2. Objetivos

1. Renomear: nome completo "Trilha de Aprendizado Musical", nome curto "Trilha Musical" (manifest PWA, login, splash, `<title>`). "SUA TRILHA" no mapa passa a mostrar o nome da trilha ativa.
2. Seletor de instrumento (Canto · Violão · Teoria) ao lado do avatar no `AppHeader`. Ele mostra o instrumento ativo e abre também pelo atalho `I` (setas + Enter dentro).
3. Várias trilhas por usuário. Escolher um instrumento ativa a **última trilha usada daquele instrumento**. A troca entre trilhas do mesmo instrumento acontece em "Minhas trilhas".
4. Trilhas padrão: **Canto Essencial** (rotina atual migrada), **Violão Essencial** e **Teoria Musical**. Editáveis e com "Restaurar padrão". Não podem ser apagadas, só ocultadas.
5. Criar trilha **do zero** (reutiliza o modo de edição atual) e **com IA**.
6. Ofensiva global: qualquer card concluído em qualquer trilha conta. O "x/y" do header mostra o progresso do dia da trilha ativa.
7. Calendário da ofensiva: ícones dos instrumentos praticados em cada dia. O detalhe do dia agrupa os cards por trilha.
8. Novo tipo de card **Treino de intervalos** (ver §6).
9. Afinador com modos **Violão** (cordas E2 A2 D3 G3 B3 E4) e **Cromático**. Fora de Canto, o modo padrão é Cromático. Os módulos de respiração e vocalize só aparecem em trilhas de Canto.

## 3. Não-objetivos

- Comunidade: trilhas públicas, publicar, copiar trilha de outra pessoa. O modelo de dados não deve impedir isso depois (publicar = copiar para `publicTrails`).
- Outros treinos de ouvido (acordes, escalas, leitura de pauta), previstos para 3.2+.
- Instrumentos além de Canto/Violão/Teoria (o modelo aceita, mas a UI só oferece esses três).

## 4. Anti-objetivos (seria falha mesmo funcionando)

- **Qualquer chamada de IA que possa gerar cobrança.** O plano Spark tem limites (1500 req/dia, 10 req/min). A cota precisa estar sempre visível onde houver ação de IA. Perto do limite (ou nele), as ações de IA ficam **desabilitadas temporariamente**, com tooltip/hint dizendo o motivo e quando voltam.
- Perder ou divergir a rotina atual do usuário na migração.
- Quebrar a ofensiva existente (sequência atual e recorde precisam continuar).
- Introduzir framework de UI. Continua 100% HTML/CSS/SVG nativo, tema escuro com amarelo ativo, verde concluído e roxo IA.

## 5. Abordagens consideradas

| | Abordagem | Trade-off |
|---|---|---|
| **A (escolhida)** | Subcoleção `users/{uid}/trails/{trailId}` | Exige migração e novas regras do Firestore. Cada trilha é salva isoladamente e fica fácil publicar depois via cópia |
| B | Mapa `trails` dentro de `users/{uid}` | Menor esforço, mas tem o limite de 1 MB, regrava tudo a cada save e exigiria uma segunda migração para a comunidade |
| C | Coleção global `trails` com `ownerId`/`visibility` | Já pronta para a comunidade, mas traz regras e consultas complexas sem uso agora |

## 6. Decisões de como construir

### 6.1 Dados (Firestore)
- `users/{uid}/trails/{trailId}`: `{ id, name, instrument: 'canto'|'violao'|'teoria', origin: 'default'|'manual'|'ai', defaultKey?: 'canto-essencial'|'violao-essencial'|'teoria-musical', hidden: boolean, nodes: RoadmapNode[], createdAt, updatedAt, aiPrompt? }`.
- `users/{uid}` passa a guardar: `activeInstrument`, `lastTrailByInstrument: Record<Instrument, trailId>`, mais o que já existe (ofensiva, `tunerStats`, …).
- Histórico do dia (`DayRecord` / `DayCards`): passa a registrar os cards **por trilha** (`trailId` → ids de card) e os instrumentos praticados, para o calendário.
- Regras: apenas o dono lê e escreve `users/{uid}/trails/*`.
- **Migração** (uma vez, ao logar na 3.0.0): se não existe nenhuma trilha, criar "Canto Essencial" a partir da rotina atual em `users/{uid}` e criar Violão Essencial e Teoria Musical a partir dos templates. O campo antigo **não é apagado** por enquanto, para garantir volta segura. A operação é idempotente.
- `minAppVersion` = `3.0.0`, forçando a atualização de clientes 2.x, que continuariam escrevendo no campo antigo.

### 6.2 Estado
- `routine` store passa a operar sobre a **trilha ativa** (mesma API para Player/Roadmap sempre que possível).
- Novo store (ou extensão) `trails`: lista, ativa, troca de instrumento, CRUD, ocultar, restaurar padrão.
- A ofensiva continua global em `streak`.

### 6.3 IA (Firebase AI Logic, Gemini 3.5 Flash-Lite)
- Entrada: foco (instrumento ativo ou Teoria), texto da necessidade, nível e tempo por dia.
- Saída: JSON estruturado com etapas → cards (título, instruções, termo de busca de vídeo e, opcionalmente, um card de intervalos já configurado).
- O app preenche o vídeo de cada card pela biblioteca existente (`ytLibrary`/busca). Você revisa na prévia, pode regenerar (conta na cota) ou ajustar manualmente, e só então salva e ativa.
- Uma geração equivale a ~1 chamada. Passa por `aiUsage` (contador visível, bloqueio + hint).

### 6.4 Treino de intervalos (novo `CardKind`)
- Rodada de 10 perguntas: o app toca duas notas (Tone.js, timbre de piano), você escolhe o intervalo entre botões animados e há um "ouvir de novo".
- Começa com intervalos ascendentes 2ª, 3ª, 5ª e 8ª. Outros intervalos e direções vão sendo liberados conforme a taxa de acerto. O progresso é salvo por usuário.
- O card conta como concluído ao fim de uma rodada com ≥70% de acerto (dá para refazer).
- Pode estar em qualquer trilha. Segue o invariante de limpeza de áudio (`dispose`/`stopAllAudio` em `onUnmounted`).

### 6.5 Afinador
- Modos "Violão" (alvo = corda mais próxima) e "Cromático" (nota mais próxima). Fora de Canto, o modo padrão é Cromático. O modo atual de barítono continua para Canto.

## 7. Decisões do builder (marcadas como escolha do Claude)

- Ações sobre trilhas no menu "⋯": renomear, duplicar, ocultar (padrão) ou excluir (próprias, com desfazer via `UndoToast`).
- Necessidade para a IA limitada a ~500 caracteres.
- Estado vazio: se você ocultar todas as trilhas de um instrumento, o seletor leva a "Minhas trilhas" com os atalhos "Criar com IA" / "Criar do zero" / "Mostrar ocultas".
- Nome do novo store, formato exato do prompt/JSON da IA, layout interno do componente de intervalos (seguindo o canvas e o design system).
- `useInstrument.ts` (som do teclado) será renomeado para evitar confusão com o "instrumento do usuário".

### 7.1 Decisões após a revisão do builder (escolha do Claude)
- **Dados locais e conflito**: a migração roda também no estado local (pré-login), gerando a trilha "Canto Essencial" a partir da rotina local. Ao logar, vale a mesma regra de sync que existe hoje (Firestore é a fonte quando existe dado remoto). A migração remota usa o `routine` remoto.
- **Histórico antigo**: os `DayCards` sem `trailId` são lidos como pertencentes a `canto-essencial` (conversão na leitura, sem reescrever o passado). A sequência e o recorde da ofensiva não mudam de fórmula: continuam contando "dias com ≥1 card concluído".
- **Conclusões por trilha**: a chave da conclusão é `trailId + cardId`. Duplicar uma trilha gera ids novos de card. Trocar de trilha não zera nada: cada trilha tem seu próprio "x/y" do dia, e a celebração dispara ao fechar o dia da trilha ativa.
- **Cadência, timestamps e mídias** continuam dentro do card (já vivem em `Exercise`), então seguem com a trilha. `ytLibrary` (biblioteca por etapa) segue global e é consultada por termo/etapa.
- **Cota de IA**: usa os limites que `aiUsage` já tem. "Perto do limite" = ≥90% do dia ou sem margem no minuto. O progresso dos intervalos fica em `users/{uid}.earStats` (mesmo padrão de `tunerStats`).

- **Restaurar padrão (decisão do usuário)**: a trilha padrão guarda uma cópia. Ela **não** se atualiza sozinha quando o template muda. "Restaurar padrão" sobrescreve os `nodes` com o template atual, com confirmação e desfazer (`UndoToast`). Sem versionamento de template na 3.0.0.

## 8. Fora do escopo do documento, deixado ao builder
- Conteúdo das trilhas Violão Essencial e Teoria Musical: estrutura inicial no template, vídeos curados depois pelo usuário via CuratorPanel.
- Atualização de `GEMINI.md`, `context/*`, release notes 3.0.0 e versão (regras do `CLAUDE.md`).
