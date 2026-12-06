# Praticar → vídeo, footer fixo e escolha de microfone — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No mobile, "Praticar" rola até o vídeo; Afinador/Metrônomo ganham footer fixo com voltar; o usuário escolhe o microfone usado pela afinação.

**Architecture:** Três mudanças independentes. (1) Scroll em `practiceFromBar`. (2) Componente `FullscreenNav.vue` usado pelas duas views em tela cheia, posicionado como header no desktop e footer fixo ≤900px. (3) Lógica pura de escolha de mic em `src/lib/micDevice.ts` + composable `useMicDevices.ts` + `deviceId` em `usePitchTracker` + componente `MicSelect.vue`.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, Vitest, Playwright, Web Audio/`mediaDevices`.

**Spec:** `docs/superpowers/specs/2026-12-06-mobile-praticar-footer-mic-design.md`

## Global Constraints
- Breakpoint mobile: `(max-width: 900px)` (mesmo do `StageView`).
- UI nativa (sem frameworks), tokens CSS existentes (`--surface-*`, `--line-*`, `--accent`).
- Chave localStorage: `mic-device-id`.
- Limpeza de áudio: ao trocar mic, `stopListening()` (que já faz `track.stop()`, fecha `AudioContext`, cancela rAF) antes de `startListening()`; listener `devicechange` removido em `onUnmounted`.
- Respeitar `prefers-reduced-motion` (scroll `auto` em vez de `smooth`).
- Commit final: `feat:` → `npm version minor --no-git-tag-version` + entrada em `RELEASE_NOTES` com a mesma versão.

## Review Focus
- Mic salvo desconectado → cai para o padrão sem erro visível (teste em Task 3: `resolveDeviceId` + fallback em `OverconstrainedError`).
- Rótulos vazios antes da permissão → "Microfone 1/2…" (teste `labelFor` em Task 3).
- Um único mic → seletor oculto (teste `MicSelect` em Task 4).
- Card sem vídeo ao tocar Praticar → nenhum scroll, nenhuma exceção (Task 1: guarda `null`).
- Conteúdo da tela cheia escondido atrás do footer / home indicator do iOS → `padding-bottom` + `env(safe-area-inset-bottom)` (verificação E2E em Task 2).

---

### Task 1: Praticar rola até o vídeo

**Files:**
- Modify: `src/components/stage/StageView.vue:32-35` (`practiceFromBar`)
- Modify: `src/components/stage/CardDetail.vue:347` (adicionar `data-practice-video` no `.video-box`)

**Interfaces:** Produces: atributo `data-practice-video` no contêiner do vídeo.

- [ ] **Step 1:** Em `practiceFromBar`, após `togglePractice()`, se `practicing.value` virou `true`: `document.querySelector('[data-practice-video]')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })`, com `reduced = matchMedia('(prefers-reduced-motion: reduce)').matches`. Pausar não rola.
- [ ] **Step 2:** `.video-box` recebe `scroll-margin-top: 12px`.
- [ ] **Step 3:** Manual em viewport 390×844: rolar até o fim, tocar Praticar → vídeo no topo; pausar → sem movimento; card sem vídeo → nada.
- [ ] **Step 4:** `npm run type-check && npm run lint` limpos. Commit `feat(prática): Praticar rola até o vídeo no mobile`.

### Task 2: `FullscreenNav` — footer fixo no mobile

**Files:**
- Create: `src/components/FullscreenNav.vue`
- Modify: `src/views/TunerFullscreen.vue:23-` (substituir `header.top`), `src/views/MetronomeFullscreen.vue:36-` (idem; mover estilos `.back`)
- Test: `e2e/vue.spec.ts` (novo caso)

**Interfaces:** Produces: `<FullscreenNav title="Afinador">` com props `{ title: string }`, slot default para controles extras (seletor Livre|Vocalizes do Afinador). Botão voltar: `aria-label="Voltar às lições"`, texto "Lições", `router.push('/')`.

- [ ] **Step 1: Teste E2E falhando** — viewport 390×844, abrir `/afinador` (rota real do `TunerFullscreen`): `nav.fs-nav` tem `position: fixed` e `bottom` ≈ 0; clicar "Voltar às lições" → URL `/`. Mesmo para metrônomo. Desktop 1280: `position` ≠ `fixed`.
- [ ] **Step 2:** Rodar `npm run test:e2e -- -g "FullscreenNav"` → FAIL.
- [ ] **Step 3:** Implementar o componente: `<nav class="fs-nav">` com voltar + `<h1>` título + slot. CSS ≤900px: `position: fixed; inset: auto 0 0 0; padding-bottom: calc(10px + env(safe-area-inset-bottom)); z-index` acima do conteúdo; visual da `.mobile-bar` (`StageView.vue:586`). Nas views, o container recebe `padding-bottom: calc(80px + env(safe-area-inset-bottom))` ≤900px.
- [ ] **Step 4:** E2E PASS; conferir manualmente que o último controle de cada tela fica visível acima do footer.
- [ ] **Step 5:** Commit `feat(mobile): footer fixo com voltar no afinador e metrônomo`.

### Task 3: Lógica de microfone (`micDevice.ts`, `useMicDevices`, `usePitchTracker`)

**Files:**
- Create: `src/lib/micDevice.ts`, `src/lib/micDevice.spec.ts`, `src/composables/useMicDevices.ts`
- Modify: `src/composables/usePitchTracker.ts:14-19` (option), `:232` (`getUserMedia`)

**Interfaces:**
- Produces (`micDevice.ts`):
  - `type MicOption = { id: string; label: string }`
  - `toMicOptions(devices: MediaDeviceInfo[]): MicOption[]` — só `kind === 'audioinput'`, remove `deviceId` `'default'`/`'communications'` duplicados, rótulo vazio → `Microfone ${i+1}`.
  - `resolveDeviceId(saved: string | null, options: MicOption[]): string | null` — `saved` se presente na lista, senão `null` (padrão).
- Produces (`useMicDevices()`): `{ options: Ref<MicOption[]>, selectedId: Ref<string | null>, refresh(): Promise<void> }`; `selectedId` persiste em `localStorage['mic-device-id']`; escuta `devicechange` (remove no unmount).
- Produces (`usePitchTracker`): `UsePitchTrackerOptions.deviceId?: Ref<string | null>`; com valor, `audio.deviceId = { exact }`; em `OverconstrainedError`/`NotFoundError` refaz sem `deviceId`. `watch(deviceId)` durante escuta → `stopListening(); await startListening()`.

- [ ] **Step 1: Testes falhando** em `micDevice.spec.ts`:
  - `toMicOptions` ignora `videoinput`/`audiooutput`; rótulos vazios viram `'Microfone 1'`, `'Microfone 2'`; mantém `label` real quando existe.
  - `resolveDeviceId('abc', [{id:'abc',...}]) === 'abc'`; `resolveDeviceId('sumiu', [...]) === null`; `resolveDeviceId(null, [...]) === null`.
- [ ] **Step 2:** `npm run test:unit -- micDevice` → FAIL.
- [ ] **Step 3:** Implementar `micDevice.ts`, depois `useMicDevices.ts` e a opção em `usePitchTracker` (fallback com um retry só).
- [ ] **Step 4:** `npm run test:unit` todo verde; `npm run type-check`.
- [ ] **Step 5:** Commit `feat(afinação): escolha do microfone na captura`.

### Task 4: `MicSelect.vue` no FreeTuner e VocalizePitchModule

**Files:**
- Create: `src/components/tuner/MicSelect.vue`, `src/components/tuner/MicSelect.spec.ts`
- Modify: `src/components/tuner/FreeTuner.vue:95`, `src/components/VocalizePitchModule.vue:76`

**Interfaces:** Consumes `useMicDevices()` (Task 3). `MicSelect` props `{ options: MicOption[] }`, `v-model: string | null` (`null` = "Padrão do sistema"). Cada tela cria `useMicDevices()` e passa `selectedId` como `deviceId` ao `usePitchTracker`; após `startListening` bem-sucedido chama `refresh()` (rótulos reais).

- [ ] **Step 1: Teste falhando** (`@vue/test-utils`): com 1 opção não renderiza `<select>`; com 2 renderiza `<label>Microfone</label>` + opções "Padrão do sistema", "Microfone 1", "Microfone 2"; trocar emite `update:modelValue` com o id.
- [ ] **Step 2:** FAIL → implementar (estilo do `.seg`/inputs existentes, alvo ≥44px) → PASS.
- [ ] **Step 3:** Integrar nas duas telas. Manual: com fone/USB, trocar mic durante a escuta reinicia e a nota continua sendo detectada; desconectar o mic escolhido → volta ao padrão.
- [ ] **Step 4:** Commit `feat(afinação): seletor de microfone no afinador e vocalizes`.

### Task 5: Docs, versão e release notes

**Files:** `context/24-modulos-respiracao-e-afinacao.md`, `context/23-pwa-e-responsividade.md`, `context/19-recent-updates.md`, `GEMINI.md`, `src/data/releaseNotes.ts`, `package.json`/`package-lock.json`

- [ ] **Step 1:** Documentar `useMicDevices`/`MicSelect`/`deviceId` (24), `FullscreenNav` e footer (23), changelog (19), árvore e funcionalidades (`GEMINI.md`).
- [ ] **Step 2:** `npm version minor --no-git-tag-version`; entrada no topo de `RELEASE_NOTES` com a nova versão, data `2026-12-06` e itens: "Ao tocar em Praticar, a tela vai direto para o vídeo", "No celular, Afinador e Metrônomo têm uma barra fixa embaixo para voltar às lições", "Agora dá para escolher qual microfone o afinador usa".
- [ ] **Step 3:** `npm run test:unit && npm run build` verdes.
- [ ] **Step 4:** Commit `chore(release): <versão> — praticar, footer mobile e microfone`.
