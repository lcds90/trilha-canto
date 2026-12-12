# Mobile sem rolagem horizontal e com barras fixas: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (ou superpowers:subagent-driven-development) para implementar tarefa a tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** No celular, a tela se adapta à largura, o cabeçalho, a `.mobile-bar` e a `.app-tabs` ficam fixos e só o miolo rola.

**Architecture:** Um container `.app-scroll` em `App.vue` envolve a `FocusBar` e a rota atual. Acima de 900px ele é `display: contents` (o desktop não muda). Até 900px ele é a única área de rolagem. A largura é corrigida na origem: tooltip da ofensiva e cabeçalho da lista.

**Tech Stack:** Vue 3 (`<script setup lang="ts">`), CSS nativo, Playwright.

**Spec:** conversa de 2026-12-12 (investigação e simulação no navegador); não há documento separado.

## Global Constraints

- Sem frameworks de UI; não remover comentários não relacionados (ajustar os que ficarem falsos).
- Breakpoints: rolagem interna em `max-width: 900px`; barra de abas embaixo em `max-width: 768px`.
- As abas continuam escondidas durante a prática e com painel inferior aberto (`AppTabs.vue`, `hidden`): não mexer.
- A `FocusBar` rola junto com o conteúdo.
- A branch já tem alterações não commitadas: não reverter nem commitar. Versão e release notes ficam para o commit.

## Review Focus

- Troca de aba com o miolo rolado: a tela nova deve abrir no topo (hoje o container persistiria a posição). Teste na Tarefa 3.
- Tela baixa (360×640): cabeçalho e barras visíveis e o fim do conteúdo alcançável, sem ficar atrás da `.mobile-bar`. Teste na Tarefa 3.
- Agenda com altura automática: a grade do calendário não pode colapsar. Coberto por `e2e/agenda.spec.ts` + conferência visual na Tarefa 3.
- Seletor de instrumento e folhas inferiores com o miolo rolado: abrem no lugar certo e não rolam o fundo. Conferência manual na Tarefa 3.
- Desktop (≥901px): layout idêntico ao atual. Suíte e2e existente.

---

### Task 1: Tooltip da ofensiva não alarga a página

**Files:**
- Modify: `src/components/stage/AppHeader.vue:284-286`
- Test: `e2e/mobile-layout.spec.ts` (novo)

**Interfaces:**
- Produces: `e2e/mobile-layout.spec.ts`, com o helper `expectNoHScroll(page, width)` (`documentElement.scrollWidth <= width`) e a semente de ofensiva ativa: `localStorage['trilha-canto-streak']` com um `DayRecord` de hoje (`{ date, completedNodes: [], totalDuration: 60 }`).

- [ ] **Step 1: Teste que falha** — `ofensiva ativa não cria rolagem horizontal`: para as larguras 320, 360 e 390, abrir `/foco` com a semente; `.streak-pill` contém `1 dia`; `expectNoHScroll`; `.pill-tip` tem `visibility: hidden`; após focar o botão pelo teclado fica `visible` e sua caixa está dentro de `0..width`.
- [ ] **Step 2:** `npx playwright test e2e/mobile-layout.spec.ts --project=chromium` → FAIL (425 > 390).
- [ ] **Step 3:** Em `.pill-tip`: `right: 0` no lugar de `left: 50%`; `transform: translateY(-4px)` (hover/foco: `translateY(0)`); `visibility: hidden`, com `visibility: visible` no hover e `:focus-visible`; incluir `visibility` na `transition`.
- [ ] **Step 4:** Rodar de novo. Em 390 passa; 320 e 360 ainda falham pela lista (Task 2).

### Task 2: Cabeçalho da lista quebra linha

**Files:**
- Modify: `src/components/stage/CardList.vue` (regra `.head`)
- Test: `e2e/mobile-layout.spec.ts`

- [ ] **Step 1:** Acrescentar o teste `modo de edição também cabe em 320px`: clicar em `Editar rotina` e `expectNoHScroll(page, 320)`.
- [ ] **Step 2:** Rodar → FAIL em 320.
- [ ] **Step 3:** `.head { flex-wrap: wrap; }`. `.head-actions` já tem `margin-left: auto`, então desce alinhado à direita.
- [ ] **Step 4:** Rodar → todos os testes das Tasks 1 e 2 PASS.

### Task 3: Só o miolo rola no mobile

**Files:**
- Modify: `src/App.vue` (template ao redor de `FocusBar` + `Transition name="route"`; estilos `.app-layout`)
- Modify: `src/components/stage/StageView.vue` (`.list-sticky` em `max-width: 900px`)
- Modify: comentários que dizem "a página inteira rola": `AppHeader.vue` (`.app-header`), `StageView.vue`, `FocusBar.vue`
- Test: `e2e/mobile-layout.spec.ts`

**Interfaces:**
- Produces: `<div class="app-scroll" ref="appScroll">` contendo a `FocusBar` e o `Transition` das rotas. `AppTabs`, `UndoToast`, modais e toasts ficam fora.

- [ ] **Step 1: Testes que falham**, em 360×640:
  - `barras ficam fixas e só o miolo rola`: em `/foco`, levar `.app-scroll` ao fim; `documentElement.scrollHeight <= 640`; `.app-header` em `y = 0`; `.mobile-bar` e `.app-tabs.is-bottom` na mesma posição de antes da rolagem; o último elemento de `.stage` termina acima do topo da `.mobile-bar`.
  - `trocar de aba abre no topo`: rolar `/agenda` até o fim, clicar em `Planos`; `.app-scroll.scrollTop === 0`.
- [ ] **Step 2:** Rodar → FAIL (`.app-scroll` não existe).
- [ ] **Step 3: Implementar**
  - Envolver o trecho em `.app-scroll`.
  - CSS base: `.app-scroll { display: contents; }`.
  - Até 900px: remover `.app-layout { height: auto; min-height: 100dvh; overflow: visible; }` e usar em `.app-scroll`: `display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden auto; overscroll-behavior: contain`.
  - Até 900px, filhos: `.app-scroll > :deep(*) { flex: 1 0 auto; min-height: auto; }` e `.app-scroll > :deep(.focus-bar) { flex: none; }`, para não haver rolagem dentro de rolagem.
  - `@before-enter` no `Transition` das rotas zera `appScroll.scrollTop` (roda antes do `scrollIntoView` por hash do Perfil).
  - `StageView.vue`: `.list-sticky { top: 0; }` e atualizar o comentário.
- [ ] **Step 4:** Rodar `e2e/mobile-layout.spec.ts` → PASS.
- [ ] **Step 5: Conferir no navegador** em 390×800 e 360×640: Foco, Agenda (dia, semana e mês), Planos, Diário, Perfil (link com hash), Afinador, Metrônomo, escolha de trilha; seletor de instrumento e folhas com o miolo rolado; player tocando (abas somem, `.mobile-bar` desce).

### Task 4: Verificação e documentação

**Files:**
- Modify: `context/15-app-vue.md`, `context/23-pwa-e-responsividade.md`, `GEMINI.md`

- [ ] **Step 1:** Documentar `.app-scroll`, a regra "no mobile só o miolo rola" e os efeitos (barra de endereço não recolhe; "puxar para atualizar" nativo pode não funcionar).
- [ ] **Step 2:** `npm run type-check && npm run lint && npm run test:unit -- --run` → sem erros. `npm run lint` usa `--fix`: conferir `git diff --stat` depois.
- [ ] **Step 3:** `npx playwright test --project=chromium` → tudo PASS; separar falhas que já existiam antes desta mudança.

**Fica de fora:** teste em celular real e iOS (depende de aparelho).
