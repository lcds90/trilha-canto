# Afinador guiado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** Reescrever a apresentação do `VocalizePitchModule.vue` como fluxo guiado (mic → ouvir/cantar → segurar no verde).
**Architecture:** Só template/estilo + um `computed` `guideStep`; composables de áudio intactos.
**Tech Stack:** Vue 3 SFC, CSS nativo.
**Spec:** docs/superpowers/specs/2026-12-05-afinador-guiado-design.md

## Global Constraints
- Sem nomes de bibliotecas (Tone.js, YIN, Pitchfinder, RMS) no texto visível.
- Microfone é pré-requisito: com mic desligado, bloco de ativação vem antes dos controles de nota.
- Mantém limpeza de áudio no `onUnmounted` existente.

## Review Focus
- Erro de permissão do microfone continua visível no passo 1.
- Mic ativo + meta 100% → passo 3 e botão de concluir aparece.
- Largura 360px sem overflow.

### Task 1: guideStep + guia de 3 passos + bloco de pré-requisito do mic
- `const guideStep = computed<1|2|3>(() => !isListening.value ? 1 : inTuneStreakPercent.value >= 100 ? 3 : 2)`
- `<ol class="guide">` com 3 itens, `.current`/`.done` por `guideStep`.
- Mic off: card "Comece ativando o microfone" + botão; demais blocos com `.locked` (opacidade reduzida, ainda clicáveis).

### Task 2: textos em linguagem de cantor + ajustes recolhidos
- Rótulos: "Nota que você vai cantar", "½ tom ↓/↑", "Referência", "Sua voz", "Desvio (0 = afinado)".
- Filtro de ruído em `<details class="mic-settings"><summary>Ajustes do microfone</summary>`.
- `<details class="how-it-works"><summary>Como funciona?</summary>` com explicação por parte.

### Verificação
`npm run type-check`, eslint no arquivo, `npm run test:unit`.
