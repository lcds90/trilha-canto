# Trilha recolhível + cabeçalho de etapa simétrico — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tornar a trilha (StageMap) recolhível no desktop, abrir a trilha completa num bottom sheet no mobile, e redesenhar o cabeçalho da etapa com pílulas "‹ etapa anterior" / "próxima etapa ›" e título+progresso centralizados.

**Architecture:** O mapa vertical animado sai de `StageMap.vue` para `StageMapPath.vue` (reutilizado no desktop e no sheet). `StageMap.vue` vira o orquestrador de 3 estados visuais: expandido (desktop), trilho recolhido (desktop), faixa + sheet (≤ 900px). Estado de recolhido em `useMapCollapsed` (localStorage). O cabeçalho em `StageView.vue` vira grid `1fr auto 1fr`.

**Tech Stack:** Vue 3.5 `<script setup>` + TS, Pinia, CSS scoped, Vitest (happy-dom), Playwright.

**Spec:** decisões da sessão de grilling (2026-12-04), resumidas em Global Constraints.

## Global Constraints

- Breakpoint mobile: `@media (max-width: 900px)` (já usado em StageMap/StageView).
- Chave localStorage: `trilha-canto-map-collapsed`, valores `'1'` / `'0'`; ausente = expandido.
- Largura do mapa: expandido `240px`, recolhido `64px`, transição em `flex-basis` .25s.
- Botão recolher: texto `‹` (aberto) / `›` (recolhido) via rotação 180°; `aria-expanded`, `aria-controls="stage-map-panel"`, `title`/`aria-label` = "Recolher trilha" | "Expandir trilha". Só visível no desktop.
- Animações (curva `.flow`, estrelas, glow/drift) só na trilha expandida e no sheet. Trilho recolhido e faixa: sem animação contínua, só `transition` de cor.
- `prefers-reduced-motion: reduce` desliga também a transição de largura e a animação do sheet.
- Sheet mobile: `role="dialog"`, `aria-modal="true"`, `aria-label="Trilha completa"`; fecha com Esc, clique no backdrop, botão "Fechar" e ao tocar numa etapa (após `goTo`).
- Faixa mobile mantém as setas ‹ › de etapa; os nós centrais viram um único botão "Ver trilha completa" que abre o sheet.
- Pílulas do cabeçalho: `max-width: 220px`, nome com ellipsis; `aria-label` = "Etapa anterior: {título}" / "Próxima etapa: {título}". Ausentes na primeira/última etapa, mas a coluna do grid permanece (título não desloca). Ocultas em ≤ 900px (a faixa já navega).
- Preservar seletores usados pelo e2e existente: `h1`, `.stage-map`, `.progress-txt` (texto "X de Y …").
- Copy em pt-BR.
- Regra pré-commit do CLAUDE.md: antes de cada commit, atualizar `context/23-pwa-e-responsividade.md`, `context/19-recent-updates.md` e `GEMINI.md` (novos `StageMapPath.vue`, `useStages.ts`, `useMapCollapsed.ts`) no mesmo commit.
- Seguir paleta de `context/18-design-system.md`; sem libs de UI.

## Review Focus

1. **localStorage indisponível/corrompido** (modo privado, valor `'abc'`): deve cair em expandido sem lançar. → teste em Task 1.
2. **Redimensionar de desktop recolhido para mobile**: a faixa deve aparecer normalmente; recolher não pode esconder a navegação mobile. → e2e em Task 3.
3. **Primeira etapa ativa**: sem pílula anterior e título ainda centralizado (não encostado à esquerda). → e2e em Task 4.
4. **Nome de etapa longo** (> 40 chars): pílula trunca em 220px sem quebrar o grid. → e2e em Task 4.
5. **Sheet aberto + rotação/resize para desktop**: sheet não pode ficar preso aberto sobre o layout desktop. → fechar ao cruzar o breakpoint (matchMedia), e2e em Task 3.

---

### Task 1: `useMapCollapsed` composable

**Files:**
- Create: `src/composables/useMapCollapsed.ts`
- Test: `src/composables/useMapCollapsed.spec.ts`

**Interfaces:**
- Produces: `useMapCollapsed(): { collapsed: Ref<boolean>; toggle(): void }` — estado compartilhado em módulo (singleton), persistido em `trilha-canto-map-collapsed`.

- [ ] **Step 1: Write failing tests** (`// @vitest-environment happy-dom`)
  - `começa expandido sem chave salva` → `collapsed.value === false`
  - `toggle persiste '1' e depois '0'` → `localStorage.getItem(KEY)` igual a `'1'`, depois `'0'`
  - `lê '1' salvo como recolhido` (usar `vi.resetModules()` + import dinâmico para reler)
  - `valor inválido cai em expandido` (`'abc'` → `false`)
  - `getItem lançando não quebra` (`vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error()})` → `false`)
- [ ] **Step 2:** `npx vitest run src/composables/useMapCollapsed.spec.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar: ler com try/catch na inicialização do módulo, `watch(collapsed, v => setItem(KEY, v ? '1' : '0'))` em try/catch.
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(trilha): composable de estado recolhido da trilha"`

### Task 2: Extrair `StageMapPath.vue`

**Files:**
- Create: `src/components/stage/StageMapPath.vue`
- Modify: `src/components/stage/StageMap.vue` (mover script de `stages`/paths/STARS e o bloco `.map-col` + estilos correspondentes)

**Interfaces:**
- Produces: `<StageMapPath @select="(index: number) => void" />` — renderiza o mapa vertical animado (título "Sua trilha", estrelas, curva, nós). Não chama `goTo` sozinho; emite `select` e o pai chama `playerStore.goTo(index)`.
- Produces (para Task 3): exportar de `StageMapPath.vue` nada além do componente; o cálculo de `stages` fica num helper `useStages()` em `src/components/stage/useStages.ts` retornando `ComputedRef<Stage[]>` (`{ id, title, index, pct, completed, active, x, y }`), consumido por StageMapPath e pelo trilho recolhido.

- [ ] **Step 1:** Mover código sem mudar comportamento; `StageMap` usa `<StageMapPath @select="playerStore.goTo" />`.
- [ ] **Step 2:** `npm run type-check && npx playwright test e2e/vue.spec.ts` → PASS (regressão zero).
- [ ] **Step 3:** `git commit -m "refactor(trilha): extrai mapa animado para StageMapPath"`

### Task 3: Recolher no desktop + sheet no mobile

**Files:**
- Modify: `src/components/stage/StageMap.vue`
- Test: `e2e/trilha.spec.ts`

**Interfaces:**
- Consumes: `useMapCollapsed()` (Task 1), `<StageMapPath @select>` e `useStages()` (Task 2).

- [ ] **Step 1: Write failing e2e** (`e2e/trilha.spec.ts`)
  - desktop 1280×800 `recolhe e mantém após reload`: clicar `getByRole('button',{name:'Recolher trilha'})` → botão vira "Expandir trilha" com `aria-expanded="false"`; `.stage-map` com largura ≈ 64 (`boundingBox().width < 80`); `page.reload()` → continua "Expandir trilha".
  - desktop `trilho recolhido navega`: recolhido, clicar `getByRole('button',{name:/Etapa 2:/})` → `h1` muda para o título da etapa 2.
  - mobile 390×844 `sheet abre e fecha ao escolher etapa`: botão "Recolher trilha" não visível; clicar "Ver trilha completa" → `getByRole('dialog',{name:'Trilha completa'})` visível; clicar nó da etapa 2 → dialog oculto e `h1` = etapa 2.
  - mobile `Esc fecha o sheet`.
  - `recolhido no desktop não afeta mobile`: recolher em 1280, `setViewportSize(390×844)` → faixa visível com "Ver trilha completa".
  - `sheet fecha ao cruzar para desktop`: abrir sheet em 390, `setViewportSize(1280×800)` → dialog oculto.
- [ ] **Step 2:** `npx playwright test e2e/trilha.spec.ts` → FAIL.
- [ ] **Step 3: Implementar em `StageMap.vue`:**
  - `<nav class="stage-map" :class="{ collapsed }">` com `id="stage-map-panel"`; botão `.collapse-btn` no topo (Global Constraints).
  - Desktop expandido: `<StageMapPath>`; recolhido: `.map-rail` — coluna de botões 32px com `aria-label="Etapa N: título"`, `aria-current`, linhas verticais entre eles, sem animação.
  - Faixa mobile: setas ‹ › mantidas; centro = botão "Ver trilha completa" mostrando "Etapa N de M" + mini-pontos (puramente decorativos, `aria-hidden`).
  - Sheet: `<Teleport to="body">` + `<Transition name="sheet">`, backdrop, painel com altura máx. 85vh e `overflow-y:auto`, botão "Fechar"; `@select` → `goTo` + fechar. Listener `keydown` Esc só enquanto aberto; `matchMedia('(max-width: 900px)')` change → fechar quando deixar de casar. Focar o botão "Fechar" ao abrir e devolver foco ao botão de abrir ao fechar.
  - CSS: `.stage-map { flex: 0 0 240px; transition: flex-basis .25s }`, `.collapsed { flex-basis: 64px }`; em ≤ 900px ignorar `.collapsed` e esconder `.collapse-btn`/rail/path; reduced-motion cobre `transition` e `.sheet-*`.
- [ ] **Step 4:** `npx playwright test e2e/trilha.spec.ts e2e/vue.spec.ts` → PASS.
- [ ] **Step 5:** `git commit -m "feat(trilha): recolher no desktop e trilha completa em sheet no mobile"`

### Task 4: Cabeçalho da etapa simétrico

**Files:**
- Modify: `src/components/stage/StageView.vue:160-172` (template) e estilos `.stage-head`…`.chev` + bloco `@media (max-width: 900px)`
- Test: `e2e/trilha.spec.ts`

**Interfaces:**
- Consumes: `playerStore.prevNode()`, `nextNode()`, `routineStore.nodes`, `nodeIndex`.
- Produces: `const prevNodeItem = computed(() => routineStore.nodes[nodeIndex.value - 1] ?? null)` (nome distinto de `playerStore.prevNode`).

- [ ] **Step 1: Write failing e2e**
  - desktop `pílula anterior mostra nome da etapa anterior`: ir à etapa 2 → `getByRole('button',{name:'Etapa anterior: <título etapa 1>'})` visível e contém o título; clicar → `h1` = etapa 1.
  - desktop `primeira etapa centraliza título sem pílula anterior`: na etapa 1, sem botão "Etapa anterior:"; centro do `h1` dentro de ±40px do centro de `.stage-head`.
  - desktop `nome longo trunca`: `page.evaluate` não é viável no store; em vez disso checar `boundingBox().width <= 220` das duas pílulas em todas as etapas (loop clicando próxima).
  - mobile 390 `pílulas ocultas e progresso visível`: pílulas não visíveis; `.progress-txt` visível.
- [ ] **Step 2:** `npx playwright test e2e/trilha.spec.ts -g "pílula|primeira|trunca|ocultas"` → FAIL.
- [ ] **Step 3: Implementar:**
  - Template: `.stage-head` = `[slot-esq][.head-center][slot-dir]`; slot-esq contém `<button v-if="prevNodeItem" class="step-pill prev-pill">‹ <span class="pill-name">…</span></button>`; `.head-center` = `.titles` (kicker, h1) + `.progress` abaixo; remover `.round`.
  - Progresso centralizado: barra com largura 100% do centro; `.progress-txt` mantém "X de Y concluídos" + `%`.
  - CSS: `.stage-head { display:grid; grid-template-columns: 1fr minmax(0,420px) 1fr; align-items:center; gap:16px }`; `.head-center { text-align:center }`; slot-esq `justify-self:start`, slot-dir `justify-self:end`; `.step-pill` herda o visual atual de `.next-pill` com `max-width:220px`.
  - ≤ 900px: `grid-template-columns: 1fr`, slots laterais `display:none`.
- [ ] **Step 4:** `npx playwright test` (suíte inteira) → PASS.
- [ ] **Step 5:** `git commit -m "feat(etapa): pílulas de etapa anterior/próxima e título centralizado"`

### Task 5: Verificação final

- [ ] `npm run type-check && npm run lint && npm run test:unit && npm run build-only` → tudo verde.
- [ ] `npx playwright test` → verde.
- [ ] Conferência visual (screenshots Playwright em 1280 e 390, trilha aberta, recolhida e sheet) anexadas ao resumo.
