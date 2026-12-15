# CLAUDE.md — Guia Operacional e Roteador de Contexto

## 1. Resumo do Projeto
**Trilha de Aprendizado Musical** (`trilha-canto`, curto "Trilha Musical") é um PWA interativo de rotina diária de estudo musical (Canto, Violão, Teoria e Piano) construído em **Vue 3** (`<script setup lang="ts">`), **TypeScript** (`~6.0`), **Pinia**, **Vite**, **GSAP + SVG/DOM**, **Web Audio API**, **Tone.js**, **Pitchfinder (YIN)** e **Firebase** (Auth Google, Firestore e Firebase AI Logic com Gemini 3.5 Flash-Lite no plano Spark).

---

## 2. Comandos de Desenvolvimento (`package.json`)

- `npm run dev` (ou `yarn dev`) — inicia o servidor de desenvolvimento Vite.
- `npm run type-check` — executa checagem estrita de tipos com `vue-tsc --build`.
- `npm run lint` — executa `oxlint . --fix` seguido de `eslint . --fix --cache`.
- `npm run build` — executa `type-check` e `vite build` (gerando bundle de produção + PWA).
- `npm run test:unit` — executa os testes unitários Vitest (`src/**/*.spec.ts`).
- `npm run test:e2e` — executa a suíte de testes end-to-end Playwright (`e2e/*.spec.ts`).
- `npm run format` — formata os arquivos em `src/` com Prettier.

---

## 3. Arquitetura de Informações de Contexto (Progressive Disclosure)

Este repositório usa uma arquitetura de contexto em **4 camadas sob demanda** (*Progressive Disclosure*) para evitar carregar documentação extensa no início de todas as sessões e preservar precisão:

1. **Camada 1 — `CLAUDE.md` (este arquivo):** Índice operacional, comandos, invariantes técnicos e roteador de contexto. É carregado automaticamente pelo Claude Code.
2. **Camada 2 — `GEMINI.md`:** Documento consolidado do produto (visão de negócio, as 5 seções vocais, todas as funcionalidades, UX/UI, atalhos globais, limites Firebase Spark, árvore completa de `src/` e governança). **NÃO use importação inline (`@`) para `GEMINI.md` aqui** — leia-o sob demanda via ferramenta de leitura de arquivo nos gatilhos abaixo.
3. **Camada 3 — `context/01..28-*.md` e `Objetivo.md`:** Especificações modulares detalhadas por domínio, consultadas seletivamente apenas quando a tarefa tocar aquele módulo.
4. **Camada 4 — `src/` e `e2e/`:** Código-fonte e testes reais — **fonte final da verdade** caso algum documento histórico esteja defasado.

### Quando o Claude DEVE ler o `GEMINI.md` (Gatilhos de Uso)

**LER `GEMINI.md` quando:**
1. A tarefa criar uma **nova funcionalidade**, alterar fluxos de usuário ou cruzar **múltiplos domínios** (ex.: integrar Player, Metrônomo, Voice Coach, Roadmap, Celebração ou Firestore).
2. Precisar validar **regras globais de produto ou UX**: estrutura das 5 seções do roadmap, atalhos de teclado globais (`Space`, setas, `C`, `M`, `T`, `V`, `H`, `E`, `I`, `S`, `1`–`4`, `Esc`), comportamento responsivo/Bottom Sheet no mobile, limites de rate-limit da IA no plano Spark (`1500 req/dia`, `10 req/min`) ou paleta visual.
3. Precisar **mapear rapidamente** onde uma funcionalidade vive na arquitetura do projeto antes de sair explorando `src/`.
4. **Antes de executar `git commit` ou abrir Pull Request**, para revisar e garantir que `GEMINI.md` reflita todas as mudanças realizadas.

**NÃO precisa ler `GEMINI.md` inteiro quando:**
1. A tarefa for um **bugfix isolado, ajuste de tipagem, lint ou estilo** restrito a um único componente, composable ou store já identificado — nesse caso, leia diretamente o arquivo em `src/` e apenas o documento modular correspondente em `context/`.

### Mapa de Roteamento Sob Demanda (`context/` — Quando usar cada arquivo)

| Domínio | Arquivo | Escopo Técnico | Quando Consultar |
| :--- | :--- | :--- | :--- |
| **Fundação & Config** | `context/01-arquitetura.md` | Visão geral, stack, árvore `src/` e grafo de dependências | Ao precisar entender conexões entre módulos ou adicionar arquivos novos |
| **Fundação & Config** | `context/02-configuracao.md` | Setup de Vite, TypeScript e variáveis de ambiente | Ao alterar `vite.config.ts`, `tsconfig*.json` ou `.env*` |
| **Fundação & Config** | `context/03-types.md` | Interfaces TypeScript centrais | Ao modificar ou criar contratos em `src/types/index.ts` |
| **Fundação & Config** | `context/15-app-vue.md` | Layout raiz, sidebar redimensionável, bottom sheet e toast PWA | Ao alterar `src/App.vue` |
| **Fundação & Config** | `context/16-main-ts.md` | Bootstrap do app, Pinia e inicialização PWA | Ao alterar `src/main.ts` |
| **Estado (Pinia)** | `context/06-store-routine.md` | Seções, exercícios, reordenação, sync Firestore e celebração | Ao mexer em `src/stores/routine.ts` |
| **Estado (Pinia)** | `context/07-store-player.md` | Navegação entre nós/exercícios, reprodução e auto-advance | Ao mexer em `src/stores/player.ts` |
| **Estado (Pinia)** | `context/08-store-streak.md` | Ofensiva diária, recorde e histórico de 30 dias | Ao mexer em `src/stores/streak.ts` |
| **Estado (Pinia)** | `context/09-store-ai-usage.md` | Controle local de cota/rate-limit da IA | Ao mexer em `src/stores/aiUsage.ts` |
| **Estado (Pinia)** | `context/20-store-auth.md` | Autenticação Google e orquestração de sync ao logar | Ao mexer em `src/stores/auth.ts` |
| **Estado (Pinia)** | `context/22-store-metronome.md` | Lookahead Web Audio, BPM, tap tempo, timer, Cadência por card e `MetronomeWidget` | Ao mexer em `src/stores/metronome.ts` ou `src/components/MetronomeWidget.vue` |
| **Cena, UI & Design** | `context/11-component-roadmap-scene.md` | Mapa interativo GSAP + SVG Bezier, lista lateral e modo compacto | Ao mexer em `src/components/RoadmapScene.vue` |
| **Cena, UI & Design** | `context/12-component-exercise-modal.md` | Modal de exercícios, mídias e análise com IA | Ao mexer em `src/components/ExerciseModal.vue` |
| **Cena, UI & Design** | `context/13-component-player-controls.md` | Sidebar do player, modo de edição, atalhos e transporte | Ao mexer em `src/components/PlayerControls.vue` |
| **Cena, UI & Design** | `context/14-component-streak-history-modal.md` | Modal de ofensiva: calendário mensal, detalhe do dia, frases de incentivo | Ao mexer em `src/components/StreakHistoryModal.vue`, `src/data/streakPhrases.ts` ou no botão de ofensiva do `AppHeader` |
| **Cena, UI & Design** | `DESIGN.md` (seção *Logo and Icon Family*) + `src/lib/logoArt.ts` | Logo, ícones do dia, favicon e ícone instalado (`npm run icons`) | Ao mexer em `AppLogo.vue`, `logoArt.ts`, `logoState.ts` ou nos ícones de `public/` |
| **Cena, UI & Design** | `context/18-design-system.md` | Paleta dark (`#080816`), glassmorphism, cores de estado e CSS | Antes de estilizar ou criar qualquer componente visual |
| **Estado (Pinia)** | `context/29-agenda-foco-diario.md` | Abas Agenda/Foco/Planos/Diário/Perfil, Google Agenda (escopos, cache, offline), visões e detalhe do evento, músicas da aula, treino (iniciar/encerrar, registrar, link da trilha), sessões, totais e setup do Google Cloud | Ao mexer em `src/stores/calendar.ts`, `sessions.ts`, `src/lib/googleAuth.ts`, `calendarApi.ts`, `schedule.ts`, `training.ts`, `trainingSync.ts`, `outbox.ts`, `trailLink.ts`, `components/training/`, `useSessionTracker.ts`, `useAppPrefs.ts`, `AppTabs.vue`, `src/components/agenda/`, `src/lib/repertoire.ts` ou nas views Agenda/Foco/Diário/Perfil/Planos |
| **Estado (Pinia)** | `context/26-trilhas-e-instrumentos.md` | Instrumentos, múltiplas trilhas (`users/{uid}/trails`), migração, Minhas trilhas, criar com IA, afinador por instrumento | Ao mexer em `src/stores/trails.ts`, `src/lib/trails.ts`, `trailAi.ts`, `guitarTuning.ts`, `TrailsPage.vue`, `TrailAiPage.vue`, `InstrumentPicker.vue` ou no atalho `I` |
| **Áudio & Módulos Vocais** | `context/27-treino-intervalos.md` | Treino de intervalos de ouvido (rodadas, desbloqueio) | Ao mexer em `IntervalTrainerModule.vue` ou `src/lib/intervals.ts` |
| **Áudio & Módulos Vocais** | `context/28-teclado-midi.md` | Cards de teclado MIDI (modos, entrada MIDI/tela/microfone, acorde pendente) | Ao mexer em `MidiPracticeModule.vue`, `PianoKeyboard.vue`, `src/lib/midiExercise.ts` ou `midiPractice.ts` |
| **Áudio & Módulos Vocais** | `context/24-modulos-respiracao-e-afinacao.md` | Stepper de respiração, síntese Tone.js (G2–E4) e Pitchfinder YIN | Ao mexer em `BreathingStepperModule.vue`, `VocalizePitchModule.vue`, `useAudioSynthesizer.ts` ou `usePitchTracker.ts` |
| **YouTube & Biblioteca** | `context/25-biblioteca-videos.md` | Biblioteca de vídeos por etapa (`ytLibrary`), busca sem acento, favoritos, moderação e filtro anti-repetição | Ao mexer em `useVideoLibrary.ts`, `libraryPure.ts`, `librarySearch.ts`, `ytLibrary.ts`, `LibraryTab.vue` ou em `ensureDaily` |
| **Firebase & IA** | `context/04-firebase.md` | Inicialização Firebase App, Auth, Firestore e env `VITE_` | Ao mexer em `src/lib/firebase.ts` ou regras de conexão |
| **Firebase & IA** | `context/05-firebase-ai.md` | Integração Firebase AI Logic + Gemini 3.5 Flash-Lite | Ao mexer em `src/lib/ai.ts` ou prompts de análise |
| **PWA & Mobile** | `context/23-pwa-e-responsividade.md` | Manifest, Workbox, `usePwa.ts`, Bottom Sheet e touch UX | Ao mexer em `vite.config.ts` (PWA), `usePwa.ts` ou responsividade mobile |
| **Versão & Release Notes** | `context/19-recent-updates.md` (seção *Release notes no app*) + `src/data/releaseNotes.ts` | Notas de versão no app ("Novidades", modal pós-atualização, `notes` no `/version.json` da tela de atualização) | Ao incrementar a versão, mexer em `ReleaseNotesModal.vue`, `ForceUpdateScreen.vue`, `useForceUpdate.ts` ou no plugin `appVersionManifest` |
| **Histórico & Governança** | `context/19-recent-updates.md` | Changelog técnico (para devs) das evoluções recentes de UI/UX | Para entender o racional por trás das últimas mudanças |
| **Histórico & Governança** | `context/21-agent-workflow.md` | Política multi-agente de contexto e regras pré-commit | Antes de commitar ou atualizar a documentação |

> **Registros Históricos / Legados (NÃO seguir como especificação ativa):**
> - `context/10-composable-threejs.md` e `context/17-gemini-md.md`: registros históricos antigos da fase inicial em Three.js (a cena atual usa **GSAP + SVG/DOM** em `src/components/RoadmapScene.vue`).
> - `Objetivo.md`: briefing original dos módulos de respiração e afinação. Ele cita Quasar (`QStepper`/`QCircularProgress`), porém a implementação real e obrigatória do projeto usa **HTML/CSS/SVG nativos** (nunca instale Quasar).

---

## 4. Padrões e Invariantes de Código

- **Vue 3 & TypeScript:** Usar Composition API com `<script setup lang="ts">` e tipagem estrita (`~6.0`).
- **UI Nativa (Sem UI Frameworks):** 100% HTML/CSS/SVG nativos seguindo o tema escuro (`#080816`) com glassmorphism, amarelo Trail Yellow (`#FACC15`, `var(--accent)`; o `#ffe500` é legado) para ativo, verde (`#22c55e`) para concluído/afinado e roxo (`#8b5cf6`) para IA. Não introduzir Quasar, Vuetify, Tailwind ou similares sem solicitação explícita.
- **Limpeza de Áudio e Microfone:** Em qualquer componente ou composable usando Web Audio API, `getUserMedia`, `requestAnimationFrame` ou `Tone.js`, é obrigatório parar todas as `MediaStreamTrack` (`track.stop()`), cancelar `requestAnimationFrame`, fechar `AudioContext` e executar `dispose()`/`stopAllAudio()` dentro de `onUnmounted`.
- **Preservar Comentários/Docstrings:** Não remover comentários ou docstrings existentes não relacionados à sua alteração.

---

## 5. Regra Crítica Pré-Commit (CRITICAL)

Sempre antes de executar `git commit`, `git push` ou abrir Pull Request:
1. Revisar e atualizar os documentos afetados em `context/`.
2. Sincronizar `GEMINI.md` com novas funcionalidades, stores, componentes, composables ou mudanças estruturais.
3. **Versionamento (SemVer) em commits na `main`:** antes de commitar, incrementar `version` no `package.json` (e no `package-lock.json`, via `npm version <tipo> --no-git-tag-version`) conforme o tipo do commit (Conventional Commits):
   - `fix:` → **patch** (`1.2.3` → `1.2.4`)
   - `feat:` → **minor** (`1.2.3` → `1.3.0`)
   - `BREAKING CHANGE` ou `feat!:`/`fix!:` → **major** (`1.2.3` → `2.0.0`)
   - Demais tipos (`docs`, `chore`, `refactor`, `style`, `test`, `ci`) → não alteram a versão.
   - A versão exibida no app (`__APP_VERSION__` em `vite.config.ts`) vem direto desse campo. Só alterar `minAppVersion` quando a mudança exigir bloquear versões antigas.
4. **Release notes (obrigatório junto com o passo 3):** adicionar no topo de `RELEASE_NOTES` em `src/data/releaseNotes.ts` uma entrada com **exatamente a mesma `version` do `package.json`**, a data (`YYYY-MM-DD`) e itens em linguagem de usuário (o que mudou para ele, sem jargão técnico). Vários commits até a próxima versão podem somar itens na mesma entrada.
   - **Cada item é tipado pelo tipo do commit:** `{ kind: 'feat', text: '...' }` (exibido em **verde**, com a etiqueta "Novo") ou `{ kind: 'fix', text: '...' }` (exibido em **vermelho**, etiqueta "Correção"). Uma mesma entrada pode misturar os dois. `docs`/`chore`/etc. não geram item. O componente `src/components/ReleaseNoteItem.vue` aplica as cores no modal de Novidades e na tela de atualização.
   - O teste `src/data/releaseNotes.spec.ts` falha se a primeira entrada não for a versão do `package.json`, se a ordem não for decrescente ou se algum item não tiver `kind` (`feat`/`fix`).
   - Sem entrada para a versão, o modal pós-atualização não abre e a tela de atualização não lista novidades.
   - `context/19-recent-updates.md` continua sendo o changelog técnico (para devs); `releaseNotes.ts` é o que o usuário vê.
5. Atualizar este `CLAUDE.md` caso haja novos arquivos em `context/`, novos domínios, mudança nos comandos de build/test/lint ou novos invariantes arquiteturais.

---

## 6. Regra Crítica Pós-Merge (CRITICAL)

**Apagar a branch mergeada:** após todo merge de uma branch na `main` (inclusive fast-forward ou PR), conferir que ela entrou por completo (`git branch --merged main`) e então apagá-la: local com `git branch -d <branch>` e, se existir, remota com `git push origin --delete <branch>` (remover antes o worktree, se houver). Nunca usar `-D` para forçar; se o Git recusar, há commits fora da `main` — avisar o usuário. A `main` nunca é apagada.
