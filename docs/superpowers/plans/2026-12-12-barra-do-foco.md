# Barra do Foco Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tirar Instrumento, Afinador e Metrônomo do cabeçalho e juntá-los, com o próximo horário e a Google Agenda, em uma barra da aba Foco.

**Architecture:** `FocusBar` é renderizada pelo `App.vue`, fora da transição de rota, em `foco`, `afinador` e `metronomo`. Ela compõe `FocusTools` (sempre) e `FocusSession` (só em `foco`, com o launcher fechado). `FocusSession` assume tudo que hoje está no bloco `.top` do `FocusView`, inclusive o `useSessionTracker`.

**Tech Stack:** Vue 3 (`<script setup lang="ts">`), Pinia, vue-router, Vitest (happy-dom por arquivo), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-barra-do-foco-design.md`

## Global Constraints

- CSS nativo com os tokens do `App.vue`; sem framework de UI. Ícones em SVG `currentColor`, sem glifos Unicode (o "▾" é SVG).
- Amarelo (`--accent`) só na ação principal ("Começar antes") e no "agora"; "Continuar" e "Outra trilha" são neutros.
- Alvos de toque de 40px ou mais; respeitar `prefers-reduced-motion`.
- Manter as classes `.mode-nav`, `.mode-btn`, `.instrument-btn` e os rótulos "Afinador em tela cheia", "Metrônomo em tela cheia", "Foco".
- Manter comentários existentes ao mover código.
- Trabalhar na branch `feat/barra-do-foco`. Nunca incluir em commit `src/views/AgendaView.vue`, `vite.config.ts` (mudanças anteriores não relacionadas) nem `.codegraph/`.

## Review Focus

1. Título de horário ou nome de trilha longo em 390px: trunca ou quebra, sem rolagem horizontal (Task 2).
2. `1`/`2`/`3`/`I` digitando em campo, editando card, no modo Teclado ou com diálogo aberto: ignorados (Task 1).
3. `Esc` com a lista "Hoje" aberta: fecha só a lista, sem fechar a edição atrás (Task 3).
4. Launcher aberto: ferramentas ficam, sessão some (Task 2).
5. Sessão ativa sem horário em andamento (começou antes ou treino extra): "Encerrar treino" continua visível (Task 2).

---

### Task 1: Ferramentas saem do cabeçalho

**Files:**
- Create: `src/lib/shortcuts.ts`, `src/lib/shortcuts.spec.ts`, `src/components/focus/FocusTools.vue`, `src/components/focus/FocusBar.vue`, `e2e/barra-foco.spec.ts`
- Modify: `src/App.vue`, `src/components/stage/AppHeader.vue`, `src/components/stage/InstrumentPicker.vue`

**Interfaces:**
- Produces:
  - `isFocusArea(name: unknown): boolean` (`'foco' | 'afinador' | 'metronomo'`)
  - `shortcutBlocked(e: KeyboardEvent, ctx: { captured: boolean; editing: boolean }): boolean`
  - `FocusBar.vue`: sem props; raiz `<div class="focus-bar">` em flex com `flex-wrap: wrap`, com `<FocusTools />` como primeiro filho.

- [ ] **Step 1: Branch** `git switch -c feat/barra-do-foco`

- [ ] **Step 2: Testes que falham**

`src/lib/shortcuts.spec.ts` (`// @vitest-environment happy-dom`), com `ev(target, init)` montando um `KeyboardEvent` despachado no alvo:

```ts
it('reconhece as três telas do Foco', () => {
  expect(['foco', 'afinador', 'metronomo'].every(isFocusArea)).toBe(true)
  expect(isFocusArea('agenda')).toBe(false)
})
it('libera a tecla solta no corpo', () => expect(shortcutBlocked(ev(document.body), off)).toBe(false))
it.each(['input', 'textarea', 'select'])('bloqueia em %s', /* true */)
it('bloqueia com Ctrl, Meta, Alt e repetição', /* true nos quatro */)
it('bloqueia no modo Teclado e durante edição', /* captured: true e editing: true → true */)
```

`e2e/barra-foco.spec.ts` (importa de `./fixtures`):

```ts
test('ferramentas ficam na barra do Foco, não no cabeçalho', async ({ page }) => {
  await page.goto('/foco')
  await expect(page.locator('.app-header .instrument-btn, .app-header .mode-nav')).toHaveCount(0)
  await expect(page.locator('.focus-bar .instrument-btn')).toContainText('Canto')
  await expect(page.locator('.focus-bar a.mode-btn')).toHaveCount(3)
  await page.keyboard.press('2')
  await expect(page).toHaveURL(/\/afinador$/)
  await expect(page.locator('.focus-bar .mode-nav')).toBeVisible()
  await page.keyboard.press('a')
  await expect(page.locator('.focus-bar')).toHaveCount(0)
})
test('celular: o seletor de instrumento abre logo abaixo da barra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/foco')
  await page.locator('.instrument-btn').click()
  const bar = await page.locator('.focus-bar').boundingBox()
  const list = await page.getByRole('listbox').boundingBox()
  expect(Math.abs(list!.y - (bar!.y + bar!.height))).toBeLessThan(2)
})
```

- [ ] **Step 3: Rodar e ver falhar** — `npx vitest run src/lib/shortcuts.spec.ts` (módulo inexistente) e `npm run test:e2e -- barra-foco.spec.ts` (`.focus-bar` não existe).

- [ ] **Step 4: Implementar `src/lib/shortcuts.ts`** com as duas funções; a regra de alvo é a de `goToModeByKey` em `AppHeader.vue` (inclui `isContentEditable`).

- [ ] **Step 5: Criar `FocusTools.vue`**, movendo do `AppHeader.vue`: `MODE_LINKS`, o `nav.mode-nav`, o `.instrument-wrap` com o `InstrumentPicker`, `chooseInstrument` e os estilos `.mode-*`, `.instrument-*`, `.icon-btn`, `kbd`.
  - Os três links aparecem sempre (acaba o filtro que escondia "Foco" em `/foco`); a ordem visual é instrumento e depois telas.
  - Rótulo do instrumento visível também no celular (tirar `hide-sm`), seguido de um chevron SVG; o botão vira pílula inteira.
  - Listener próprio de `keydown`: `I` abre o seletor, `1`/`2`/`3` navegam. Sair se `shortcutBlocked(...)`; `I` também sai se existir `[role="dialog"][aria-modal="true"]` no documento.

- [ ] **Step 6: Criar `FocusBar.vue` e ligar no `App.vue`** logo depois do `AppHeader`, com `v-if="isFocusArea(route.name)"`. Estilo: `position: relative; z-index: 20; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 8px 12px; border-bottom: 1px solid var(--line)`. Não é `sticky`. Com o seletor aberto, `.focus-bar:has(.picker) { z-index: 45 }`.

- [ ] **Step 7: Limpar o `AppHeader.vue`**
  - Remover o que foi movido, a regra `.picker-open`, `.mode-fade-*` e, em `goToModeByKey`, `byDigit` e o ramo do `I` (mantendo `close()` para `i` na área do Foco).
  - `watch(() => route.path)`: fecha o painel aberto e emite `update:showShortcuts` `false` (cobre a navegação por `1`/`2`/`3`).
  - Usar `isFocusArea` no `inFocusArea`.
  - Remover a regra de `max-width: 420px` que escondia `.brand`; em `max-width: 640px`, trocar `.actions { margin-inline: auto }` por `margin-left: auto`.

- [ ] **Step 8: Ajustar o `InstrumentPicker.vue`** — medir `closest('.focus-bar')` em vez de `closest('header')`, com `Math.max(0, bottom)`; no desktop, `.picker` ancora em `left: 0` (era `right: 0`).

- [ ] **Step 9: Rodar** `npx vitest run src/lib && npm run type-check && npm run test:e2e -- barra-foco.spec.ts modos-tela-cheia.spec.ts vue.spec.ts piano-midi.spec.ts` — Expected: PASS.

- [ ] **Step 10: Commit** `refactor(foco): ferramentas saem do cabeçalho para a barra do Foco` (só os arquivos desta task).

---

### Task 2: Sessão na mesma linha

**Files:**
- Create: `src/components/focus/FocusSession.vue`, `src/components/focus/FocusSession.spec.ts`
- Modify: `src/components/focus/FocusBar.vue`, `src/components/focus/NextSlotCountdown.vue`, `src/views/FocusView.vue`, `e2e/foco.spec.ts`, `e2e/barra-foco.spec.ts`
- Delete: `src/views/FocusView.spec.ts` (o caso dele vai para `FocusSession.spec.ts`)

**Interfaces:**
- Consumes: `FocusBar` (Task 1); `useSessionTracker()` e `useStartScreen()` sem mudanças.
- Produces: `FocusSession.vue`, sem props, raiz `<div class="focus-session">` com `display: contents`. Filhos: `.session` (linha, `flex: 1 1 auto; min-width: 0`), `<TodayTimeline :now="now" />` e `.extra` (`flex-basis: 100%`, só quando há `SlotSuggestion` ou erro).

- [ ] **Step 1: Testes que falham** — `FocusSession.spec.ts`, partindo dos mocks de `FocusView.spec.ts`, com `slot`, `active` e `next` controláveis por teste:

```ts
it('"Começar antes" que falha mostra o erro')            // caso atual, sem mudança
it('horário em andamento: "Agora 19:00 · Violão", "Outra trilha" e sem contagem', ...)
it('sessão ativa sem horário: "Treino em andamento" e "Encerrar treino"', ...)
  // slot=null, active={eventId:'x'}, calendar.events=[] → textContent contém os dois; NextSlotCountdown não montado
it('sessão começada antes usa o título e a hora do evento', ...)
  // calendar.events=[{id:'x', title:'Canto', start: 19:00}] → 'Agora 19:00 · Canto'
```

Em `e2e/barra-foco.spec.ts`, com `test.use({ calendar })` (horário daqui a 60 min, como `seedWith` de `foco.spec.ts`, título com 80 caracteres):

```ts
test('launcher aberto: ferramentas ficam e a sessão some', async ({ page }) => {
  await page.goto('/foco')
  await page.getByRole('button', { name: 'Outra trilha', exact: true }).click()
  await expect(page.locator('.focus-bar .instrument-btn')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Próximo horário' })).toHaveCount(0)
})
test('título longo em 390px não cria rolagem horizontal', async ({ page }) => {
  // viewport 390x844
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/components/focus/FocusSession.spec.ts`.

- [ ] **Step 3: Criar `FocusSession.vue`** movendo de `FocusView.vue` o script e o conteúdo de `.top`. Regras da linha:
  - `slot || sessions.active`: "Agora HH:mm · título" (evento = `slot`, senão `calendar.events` pelo `sessions.active.eventId`, senão o texto "Treino em andamento"); "Encerrar treino" só com `sessions.active`; "Outra trilha" só com `slot`.
  - Senão, `NextSlotCountdown` enquanto `!idleHidden`.
  - `SlotSuggestion` e `.err` vão em `.extra`.

- [ ] **Step 4: Ajustar `NextSlotCountdown.vue`** — tirar borda, fundo e padding de `.idle`; `.when` com `flex: 0 1 auto` (no celular, `flex-basis: 100%`); ações logo após a frase; rótulo "Outra trilha". Ordem: Começar antes, Continuar {trilha}, Outra trilha.

- [ ] **Step 5: Ligar** — `FocusBar` renderiza `<FocusSession v-if="route.name !== 'afinador' && route.name !== 'metronomo' && !launcherOpen" />` após `FocusTools`, com um separador vertical de 1px (`var(--line-2)`) escondido até 640px. `FocusView.vue` fica só com `TrailLauncher` / `.app-body`.

- [ ] **Step 6: Atualizar `e2e/foco.spec.ts`** — os dois cliques em `'Treinar outra trilha'` viram `{ name: 'Outra trilha', exact: true }`; o título do teste acompanha.

- [ ] **Step 7: Rodar** `npm run test:unit -- --run && npm run type-check && npm run test:e2e -- foco.spec.ts barra-foco.spec.ts` — Expected: PASS.

- [ ] **Step 8: Commit** `refactor(foco): próximo horário na mesma linha das ferramentas`.

---

### Task 3: "Hoje (n)" por cima do palco

**Files:**
- Modify: `src/components/focus/TodayTimeline.vue`
- Create: `src/components/focus/TodayTimeline.spec.ts`

**Interfaces:**
- Consumes: props `{ now: Date }` (sem mudança).

- [ ] **Step 1: Testes que falham** (happy-dom; mocks de `useCalendarStore` com `tokenState: 'connected'` e um evento hoje, `useSessionsStore` com `sessionsForRange` vazio):

```ts
it('começa fechada', /* .head tem aria-expanded="false" e texto 'Hoje (1)'; .list ausente */)
it('clique fora fecha', /* abre; pointerdown em document.body → .list ausente */)
it('Esc fecha só a lista', /* abre; listener espião em document; dispatch Escape → .list ausente e espião não chamado */)
it('desconectada e sem eventos mostra "Conectar Google Agenda"', ...)
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/components/focus/TodayTimeline.spec.ts`.

- [ ] **Step 3: Implementar** — `open = ref(false)` (sai a consulta `matchMedia`); botão "Hoje (n)" com chevron; `.tl { position: relative }`; `.list` absoluta (`top: calc(100% + 6px); left: 0; width: min(360px, calc(100vw - 24px)); max-height: 50dvh; overflow-y: auto; z-index: 25`, fundo `--surface-1`, borda `--line-2`, `--shadow-pop`). `keydown` em captura no `document` com `stopPropagation` só quando aberta; `pointerdown` fora fecha; remover os listeners em `onUnmounted`. No celular a lista ancora na largura da barra (`.tl { position: static }` até 640px).

- [ ] **Step 4: Rodar** o spec e `npm run test:e2e -- foco.spec.ts agenda.spec.ts barra-foco.spec.ts` — Expected: PASS.

- [ ] **Step 5: Commit** `refactor(foco): agenda de hoje abre por cima do palco`.

---

### Task 4: Conferência visual, documentos e versão 5.3.0

**Files:**
- Modify: `package.json`, `package-lock.json`, `src/data/releaseNotes.ts`, `context/15-app-vue.md`, `context/24-modulos-respiracao-e-afinacao.md`, `context/26-trilhas-e-instrumentos.md`, `context/29-agenda-foco-diario.md`, `context/19-recent-updates.md`, `GEMINI.md`

- [ ] **Step 1: Capturas** em 390, 900, 1100 e 1600px de `/foco` (sem horário, próximo horário, em andamento, "Hoje" aberta, seletor aberto), `/afinador` e `/metronomo`, tema escuro e claro. Conferir: uma linha em 1600px; sessão desce inteira quando não cabe; nada cortado; palco e telas cheias sem sobra nem rolagem dupla. Corrigir e recapturar uma vez.

- [ ] **Step 2: Versão** — `npm version minor --no-git-tag-version` (esperado: `5.3.0`) e, no topo de `RELEASE_NOTES`, entrada `5.3.0` com a data do dia:

```ts
{ kind: 'feat', text: 'Afinador, Metrônomo e Instrumento agora ficam na aba Foco, na mesma linha do seu próximo horário e da Google Agenda.' }
```

- [ ] **Step 3: Documentos** — registrar `FocusBar`/`FocusTools`/`FocusSession`, onde ficam os atalhos `1`/`2`/`3`/`I` e a lista "Hoje" sobreposta, nos arquivos listados (inclui a linha "Acesso" do `GEMINI.md`, que ainda cita o `AppHeader`).

- [ ] **Step 4: Verificação completa** — `npm run lint && npm run test:unit -- --run && npm run build && npm run test:e2e` — Expected: tudo PASS.

- [ ] **Step 5: Commit** `feat(foco): barra do Foco com ferramentas, horário e agenda (v5.3.0)`.
