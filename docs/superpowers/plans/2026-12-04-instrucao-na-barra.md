# Instrução na Barra de Prática (topo) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar a "Instrução" do card para dentro da `PracticeToolbar` e mover a barra para o topo da coluna principal (sticky no desktop), adaptando o mobile.

**Architecture:** `PracticeToolbar` passa a ler `playerStore.activeExercise?.instruction` e renderiza uma linha de cabeçalho. `StageView` reposiciona a toolbar antes do `CardDetail`/`CardForm`; `CardDetail` deixa de renderizar o selo. Só template + CSS scoped; nenhuma store muda.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Pinia, CSS nativo, Playwright (e2e).

**Spec:** decisões Q1–Q11 da sessão de grilling (resumo abaixo).

## Global Constraints

- UI 100% HTML/CSS nativo; tema escuro; amarelo `var(--accent)` para ativo (CLAUDE.md §4).
- Não remover comentários existentes não relacionados.
- Breakpoints existentes: `900px` (StageView mobile) e `640px` (toolbar).
- Manter a classe `toolbar-desktop` no `<PracticeToolbar>` (usada pelos e2e).

## Decisões (spec)

1. Instrução = linha própria (largura total) no topo da toolbar; some sem instrução.
2. Remover `<p class="instruction">` de `CardDetail.vue:133` e a regra `.instruction` (linha 278). `.instructions` (plural) fica.
3. Toolbar no início de `.col-main`, acima de `CardForm`/`CardDetail`.
4. Desktop (>900px): `position: sticky; top: 0` com fundo opaco e `z-index` acima do conteúdo. Mobile: não-sticky.
5. Painel ⚙ (`MetronomeWidget`) continua expandindo dentro da barra.
6. Tooltip da Cadência abre para baixo (`top: calc(100% + 8px)`).
7. "Salvar como cadência do card" continua na barra.
8. ≤640px: 3 linhas — instrução / anel+Cadência+BPM / Praticar(flex)+Concluir.
9. `.mobile-bar`: só setas ‹ › (remover `.mb-play`).

## Review Focus

- Instrução muito longa (ex. 80+ chars) → quebra de linha, sem empurrar controles nem overflow horizontal.
- Troca de card com/sem instrução → linha aparece/some sem "pular" os controles do desktop além da própria linha.
- Painel ⚙ aberto com barra sticky → fechável e rolável; não fica preso fora da viewport em telas baixas.
- Tooltip da Cadência com a barra sticky no topo → visível, não cortado pelo `overflow-y: auto` do `.stage`.
- Mobile com a `.mobile-bar` reduzida → setas ainda centradas/alcançáveis; nada fica escondido atrás dela (padding-bottom 96px do `.stage` ainda suficiente).

---

### Task 1: Instrução na toolbar + toolbar no topo

**Files:**
- Modify: `src/components/stage/PracticeToolbar.vue` (template início do `.toolbar`; CSS `.cadence .tip-pop`, novo `.instruction`, `@media (max-width: 640px)`)
- Modify: `src/components/stage/CardDetail.vue:133` e `:278`
- Modify: `src/components/stage/StageView.vue:192-202` e estilos
- Test: `e2e/vue.spec.ts`

**Interfaces:**
- Consumes: `playerStore.activeExercise?.instruction: string | undefined`.
- Produces: elemento `.toolbar-desktop .instruction` (texto da instrução); toolbar é o primeiro filho de `.col-main`.

- [ ] **Step 1: Escrever os testes e2e que falham** (em `e2e/vue.spec.ts`)

```ts
test('instrução aparece na barra de prática, no topo da coluna', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Com instrução')
  await page.getByLabel('Instrução').fill("⚡ Staccato ('S')")
  await page.getByRole('button', { name: 'Salvar card' }).click()
  await expect(page.locator('.toolbar-desktop .instruction')).toHaveText("⚡ Staccato ('S')")
  await expect(page.locator('.detail .instruction')).toHaveCount(0)
  await expect(page.locator('.col-main > :first-child')).toHaveClass(/toolbar-desktop/)
})

test('card sem instrução não mostra a linha', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '+ Novo card' }).click()
  await page.getByRole('button', { name: 'Sem vídeo · foto e mídias' }).click()
  await page.getByLabel('Título').fill('Sem instrução')
  await page.getByRole('button', { name: 'Salvar card' }).click()
  await expect(page.locator('.toolbar-desktop .instruction')).toHaveCount(0)
})
```

- [ ] **Step 2: Rodar e confirmar falha** — `npx playwright test e2e/vue.spec.ts -g "instrução"` → FAIL (`.instruction` não existe na toolbar).

- [ ] **Step 3: Implementar**
  - `PracticeToolbar.vue`: `const instruction = computed(() => playerStore.activeExercise?.instruction)`; primeiro filho do `.toolbar`: `<p v-if="instruction" class="instruction">{{ instruction }}</p>`. CSS `.instruction`: `flex-basis: 100%; margin: 0;` + selo idêntico ao antigo de `CardDetail.vue:278` (pill, borda/cor `var(--accent)`, 14px, bold), `overflow-wrap: anywhere`, `justify-self`/`align-self: flex-start` (pill não estica: envolver em `width: fit-content; max-width: 100%`).
  - Tooltip: `.cadence .tip-pop` → trocar `bottom: calc(100% + 8px)` por `top: calc(100% + 8px)`.
  - `CardDetail.vue`: remover linha 133 e a regra `.instruction` (278).
  - `StageView.vue`: mover `<PracticeToolbar class="toolbar-desktop" …/>` para ser o primeiro filho de `.col-main`. CSS: `.toolbar-desktop { position: sticky; top: 0; z-index: 30; }` (fundo já é `var(--surface-0)`, opaco); no `@media (max-width: 900px)`: `.toolbar-desktop { position: static; }`. Nota: `:deep` não é necessário — a classe é aplicada no root do componente filho.

- [ ] **Step 4: Rodar e confirmar** — `npx playwright test e2e/vue.spec.ts` → todos PASS (incluindo o teste de Cadência/tooltip existente).

- [ ] **Step 5: Commit**

```bash
git add src/components/stage/PracticeToolbar.vue src/components/stage/CardDetail.vue src/components/stage/StageView.vue e2e/vue.spec.ts
git commit -m "feat(stage): instrução na barra de prática e barra no topo"
```

### Task 2: Layout mobile (3 linhas + mobile-bar só com setas)

**Files:**
- Modify: `src/components/stage/PracticeToolbar.vue` (`@media (max-width: 640px)`)
- Modify: `src/components/stage/StageView.vue:207-211` e estilos `.mb-play`
- Test: `e2e/vue.spec.ts`

**Interfaces:**
- Consumes: estrutura da Task 1 (`.instruction` primeiro filho do `.toolbar`).
- Produces: `.mobile-bar` contém apenas dois `.mb-arrow`.

- [ ] **Step 1: Teste e2e que falha**

```ts
test('mobile: barra no topo e mobile-bar só com setas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('.col-main > :first-child')).toHaveClass(/toolbar-desktop/)
  await expect(page.locator('.mobile-bar button')).toHaveCount(2)
  await expect(page.locator('.mobile-bar')).not.toContainText('Praticar')
})
```

- [ ] **Step 2: Rodar** — `npx playwright test -g "mobile"` → FAIL (3 botões).

- [ ] **Step 3: Implementar**
  - `StageView.vue`: remover o `<button class="mb-play">` e a regra `.mb-play`; `.mobile-bar` com `justify-content: space-between` (setas nas pontas). Se `onPractice` ficar sem uso no template, manter — ainda é usado pela toolbar.
  - `PracticeToolbar.vue` `@media (max-width: 640px)`: linha 2 = `.ring`, `.cadence`, `.bpm` (já `flex: 1; justify-content: flex-end`); linha 3 = `.practice { flex: 1 1 auto }` + `.complete { flex: 0 0 auto }`. A quebra acontece porque `.bpm { flex: 1 }` consome o resto da linha 2; `.save-cadence` e `.settings` ficam com `flex-basis: 100%`. Validar visualmente em 390px e 320px; se a linha 2 estourar em 320px, permitir `.cadence` quebrar abaixo do anel.

- [ ] **Step 4: Rodar tudo** — `npm run type-check && npm run lint && npm run test:unit && npm run test:e2e` → PASS. Conferência visual em 1280px e 390px: card com instrução, sem instrução, com Cadência, painel ⚙ aberto, instrução longa.

- [ ] **Step 5: Docs + commit**
  - Atualizar `context/19-recent-updates.md` (nova entrada), `context/22-store-metronome.md` (posição da toolbar, tooltip para baixo), `context/13-component-player-controls.md` se citar a barra, e `GEMINI.md` (UX mobile: mobile-bar só navegação).

```bash
git add src/components/stage/PracticeToolbar.vue src/components/stage/StageView.vue e2e/vue.spec.ts context/ GEMINI.md
git commit -m "feat(stage): barra de prática em 3 linhas no mobile e mobile-bar só navegação"
```
