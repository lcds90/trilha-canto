# Etapa concluída com ≥1 card — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma etapa passa a contar como concluída quando tem pelo menos 1 card concluído, e a UI deixa de sugerir que é preciso completar todos os cards.

**Architecture:** Uma única função pura `isNodeDone(node)` em `src/stores/routine.ts` passa a ser a fonte da verdade de `node.completed`, aplicada em toda mutação e ao carregar dados (localStorage e Firestore). `isAllCompleted` ignora etapas vazias. Os componentes deixam de mostrar a fração "x de y" e o %.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Pinia, Vitest (happy-dom).

**Spec:** decisões da sessão de grilling de 2026-12-05 (Q1–Q14), resumidas em Global Constraints.

## Global Constraints

- `node.completed = node.exercises.some(e => e.completed)`. Etapa vazia → `false`. Sempre derivado, nunca "preso" (desmarcar o único card reabre a etapa).
- `isAllCompleted` = existe ≥1 etapa não vazia, e todas as etapas não vazias estão `completed`. Etapas vazias são ignoradas.
- O ✓ do mapa, o "hoje x/y" do header, a celebração, a ofensiva (`App.vue:33`) e o `DailyAdvice` usam `node.completed` / `isAllCompleted` sem lógica própria.
- `completeNode` continua marcando todos os cards. O Desfazer (`restoreCompletion`) segue funcionando.
- Não existe avanço automático entre etapas, e nada disso muda.
- Copy: "X concluídos" (StageView e ExerciseModal), sem total e sem %. A celebração mantém "n / n" de etapas (n = etapas não vazias) e troca "100% Progresso Geral" por "N exercícios feitos".
- UI nativa, sem libs novas. Preservar comentários existentes.

## Review Focus

- Dados salvos pela regra antiga (etapa com 2/5 feitos e `completed: false` no localStorage) → ao abrir o app, a etapa já aparece ✓. Teste na Task 1.
- Dados do Firestore do mesmo dia com `completed` antigo → recalculados em `syncFromCloud`. Teste na Task 1 (mock de `getDoc`).
- Rotina com uma etapa esvaziada e as demais com ≥1 card → `isAllCompleted === true` e a celebração dispara. Teste na Task 1.
- Desmarcar o último card feito de uma etapa → a etapa volta a `false`, e `isAllCompleted` volta a `false`. Teste na Task 1.
- Excluir o único card concluído (`removeExercise`) → a etapa reabre. Teste na Task 1.

---

### Task 1: Regra no store `routine`

**Files:**
- Modify: `src/stores/routine.ts` (toggleExercise ~269, removeExercise ~286, restoreExercise ~376, restoreCompletion ~385, completeNode ~394, isAllCompleted ~237, loadFromStorage ~167, syncFromCloud ~188)
- Test: `src/stores/routine.spec.ts` (novo `describe('routine — etapa concluída com ≥1 card')`)

**Interfaces:**
- Produces: `export function isNodeDone(node: Pick<RoadmapNode, 'exercises'>): boolean` em `src/stores/routine.ts`. `node.completed` passa a ser sempre consistente com ela.

- [ ] **Step 1: Escrever os testes que falham** (mesmo setup de mocks do arquivo, com `localStorage.clear()` e `setActivePinia` no `beforeEach`):
  - `isNodeDone`: `[]` → false; `[{completed:false}]` → false; `[{completed:true},{completed:false}]` → true.
  - `toggleExercise('respiracao','resp-1')` → `nodes[0].completed === true`; toggle de novo → `false`.
  - `removeExercise` do único card concluído → `completed === false`.
  - `isAllCompleted`: marcar 1 card em cada etapa → `true`; com `nodes[4].exercises` esvaziado e 1 card feito nas outras 4 → `true`; com todas as etapas vazias → `false`.
  - Celebração: depois de marcar 1 card por etapa e aguardar `await nextTick()`, `showCompletionCelebration === true`.
  - Migração local: salvar no localStorage uma etapa com `completed:false` e 1 de 2 cards feitos → após carregar o store, `nodes[0].completed === true`.
  - Migração nuvem: `getDoc` mockado retornando `{ exists: () => true, data: () => ({ routine: [...mesma etapa...], lastActiveDate: getLocalDayISO() }) }` e `auth.currentUser = { uid: 'u' }` → após `await syncFromCloud()`, `nodes[0].completed === true`.
  - `completeNode('respiracao')` marca todos os cards e deixa `completed === true`.

- [ ] **Step 2: Rodar** `npx vitest run src/stores/routine.spec.ts`. Esperado: FAIL (`isNodeDone` não exportada, asserts de `completed`).

- [ ] **Step 3: Implementar.** Criar `isNodeDone` (`exercises.some(e => e.completed)`). Substituir todas as expressões `node.completed = ...every...` / `length > 0 && every` / `length > 0` por `node.completed = isNodeDone(node)`. Em `createCard`/`addExercise`/duplicate, também usar `isNodeDone(node)` no lugar de `node.completed = false`, já que adicionar um card não reabre a etapa. Criar um helper interno `recomputeCompletion(list: RoadmapNode[])` e chamá-lo em `loadFromStorage` (antes do `return parsed`) e em `syncFromCloud` (logo após `nodes.value = data.routine`). `isAllCompleted`: `const filled = nodes.value.filter(n => n.exercises.length > 0); return filled.length > 0 && filled.every(n => n.completed)`.

- [ ] **Step 4: Rodar** `npx vitest run src/stores/routine.spec.ts`. Esperado: PASS.

- [ ] **Step 5: Commit** `feat(routine): etapa concluída com pelo menos 1 card`.

### Task 2: UI sem fração de cards

**Files:**
- Modify: `src/components/stage/StageView.vue:36-38,245` (remover `pct` e o `<strong>{{ pct }}%</strong>`. Texto: `{{ done }} concluídos`. Barra segmentada `.segs` intacta. Manter `total`, que é usado em navegação e "Ver todos")
- Modify: `src/components/stage/useStages.ts` (remover `pct` de `Stage` e do map, porque não há consumidor em `.vue`. Confirmar com `npm run type-check`)
- Modify: `src/components/ExerciseModal.vue:173` → `{{ completedCount }} concluídos`
- Modify: `src/components/WorkoutCelebrationModal.vue:245-254`: "Seções Concluídas" com valor `filled / filled` (etapas com cards). O card "100% / Progresso Geral" vira `{{ doneExercises }}` / label `exercícios feitos`, com `doneExercises = computed(() => routineStore.nodes.flatMap(n => n.exercises).filter(e => e.completed).length)`.

**Interfaces:**
- Consumes: `node.completed` / `isAllCompleted` da Task 1 (sem mudança de assinatura).

- [ ] **Step 1: Aplicar as mudanças acima.**
- [ ] **Step 2: Rodar** `npm run type-check && npm run lint && npm run test:unit`. Esperado: tudo verde.
- [ ] **Step 3: Verificar manualmente** (`npm run dev`): marcar 1 card na 1ª etapa → ✓ no mapa (desktop e faixa mobile), header "hoje 1/5", texto "1 concluídos" sem %. Desmarcar → ✓ some. Marcar 1 card em cada etapa → celebração com "5 / 5" e "5 exercícios feitos".
- [ ] **Step 4: Commit** `feat(ui): progresso da etapa sem fração de cards`.

### Task 3: Documentação (regra pré-commit do CLAUDE.md)

**Files:**
- Modify: `context/06-store-routine.md` (regra `isNodeDone`, `isAllCompleted` ignora vazias, recálculo ao carregar)
- Modify: `context/19-recent-updates.md` (entrada de 2026-12-05 com o racional: não induzir a obrigação de fazer todos os cards)
- Modify: `GEMINI.md` (seção de roadmap/progresso, se descrever "todos os exercícios")
- Modify: `context/11-component-roadmap-scene.md` / `context/14-*` somente se citarem a fração ou o %

- [ ] **Step 1: Atualizar os docs.** Procurar com `grep -rn "todos os exercícios\|de .* concluídos\|every" context GEMINI.md` e corrigir as menções da regra antiga.
- [ ] **Step 2: Commit** `docs: regra de etapa concluída com ≥1 card`.
