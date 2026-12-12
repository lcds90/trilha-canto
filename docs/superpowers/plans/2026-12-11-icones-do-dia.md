# v5.1.0 — Ícones do dia — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O logo do cabeçalho e o favicon mostram o instrumento do momento (sessão → próximo horário de hoje → 🎶). Em horários sobrepostos, os dois ícones aparecem em profundidade e trocam de lugar com o relógio. O 🎶 é exatamente o ícone instalado.

**Architecture:** Os desenhos (moldura 512 + figura cheia + traço 24) ficam num módulo TS puro, `src/lib/logoArt.ts`. Ele é a única fonte: o `AppLogo`, o favicon dinâmico e o script que gera `public/icon.svg` e os PNGs leem dali. O módulo não usa alias `@/`, para o Node 26 conseguir importá-lo direto com type stripping. Uma função pura, `resolveLogoState`, decide o que mostrar. Um relógio compartilhado (`useClock`) alimenta essa função e o `useSessionTracker`, sem um segundo `setInterval`.

**Tech Stack:** Vue 3.5 + Pinia, TypeScript ~6.0, GSAP, Vitest + happy-dom, Playwright (E2E e geração dos PNGs), date-fns `ptBR`, Node 26.

**Spec:** `docs/superpowers/specs/2026-12-11-icones-do-dia-design.md`

**Pré-requisito:** v5.0.0 concluída e na `main` (em especial a v5 Task 10: `useSessionTracker`, `FocusView`; e a Task 9: `AgendaView` com o cartão "Conectar Google Agenda"). Trabalhar numa branch `feat/icones-do-dia` criada a partir da `main`.

## Global Constraints

- Ícones (`LogoIconId`): `'base' | 'canto' | 'violao' | 'teoria' | 'piano' | 'agenda'`. O `base` é o 🎶 (duas colcheias ligadas). `teoria` = clave de sol. `canto` = o microfone atual.
- Nunca emoji renderizado como ícone; tudo em SVG.
- Cor da figura da frente: Trail Yellow `#FACC15` (em componentes, `var(--accent)`; no SVG instalado e no favicon, o literal `#FACC15`). Concluída: `var(--ok)` (`#22C55E`). `#ffe500` não aparece em nenhum arquivo novo nem no `public/icon.svg`.
- Ícone de trás: cor de texto secundário (`var(--text-dim)` ou o token de texto apagado do `App.vue`), nunca amarelo.
- Calendário grande da Agenda: cor de texto, nunca amarelo.
- Favicon: só a figura da frente, sempre `#FACC15`, sem estado de concluído. Só muda o `href` quando o ícone da frente muda.
- Moldura (fundo radial `#1a1a3a → #080816`, 5 estrelas, trilha `M176 440 C176 390, 336 390, 336 340` com o ponto de partida e a etapa) idêntica à atual. Só a figura central muda.
- Figura de cada ícone dentro da zona segura maskable: o retângulo que a envolve cabe no círculo de raio `0.4 × 512 = 204.8` centrado em `(256, 256)`.
- Janela de aproximação: `APPROACH_MS = 600_000` (10 min). `progress = clamp((now − (incoming.start − APPROACH_MS)) / APPROACH_MS, 0, 1)`. Ordem de profundidade troca em `progress = 0.5`.
- Sobreposição só conta quando o próximo começa antes do fim do atual. No máximo 2 ícones.
- Tick do relógio: 30 s (`CLOCK_MS = 30_000`), um único `setInterval` no app.
- Troca simples: ~400 ms, `cubic-bezier(0.16, 1, 0.3, 1)`. `prefers-reduced-motion`: só opacidade e cor.
- Rótulos (pt-BR):
  - `Agora: <Instrumento>`;
  - `Hoje às <hora>: <Instrumento>`;
  - sobreposição: `Agora: <atual> · <hora>: <próximo>`;
  - depois de o próximo começar: `Agora: <próximo> · <atual> até <hora>`.
  - Hora: `19h` quando os minutos são 0, senão `18:45`.
  - Nomes vêm de `INSTRUMENTS` (`Teoria musical` para teoria).
  - 🎶 → sem rótulo.
- Splash, login e tela de atualização: sempre `base`.
- Versão `5.1.0` (`feat:`), entrada no topo de `RELEASE_NOTES`.

## Review Focus

1. **Abrir o app no meio da janela de aproximação** → o logo já nasce no `progress` certo, sem tocar a animação do zero. Teste em `AppLogo.spec.ts` (Task 4).
2. **Horário de amanhã ou que já passou** → não conta como "próximo de hoje"; sem horário hoje, 🎶. Teste em `logoState.spec.ts` (Task 3).
3. **Horário cuja trilha foi apagada ou oculta (`trailId` desconhecido)** → 🎶 com o rótulo omitido, sem erro. Teste em `logoState.spec.ts` (Task 3).
4. **Sessão ativa que passou do `plannedEnd` com o app fechado** → não prende o ícone; vale o próximo horário. Teste em `logoState.spec.ts` (Task 3).
5. **Tick de 30 s sem mudança do ícone da frente** → o `href` do favicon não é regravado. Teste em `useDynamicFavicon.spec.ts` (Task 5).

---

### Task 1: Módulo de desenhos `logoArt` e ícones de traço

**Files:**
- Create: `src/lib/logoArt.ts`, `src/lib/logoArt.spec.ts`
- Modify: `src/lib/instrumentIcons.ts` (passa a derivar de `LOGO_FIGURES[i].stroke`; `teoria` vira a clave de sol)

**Interfaces:**
- Produces:
  - `type LogoIconId = 'base' | 'canto' | 'violao' | 'teoria' | 'piano' | 'agenda'`
  - `interface LogoFigure { fill: string /* markup SVG da figura no espaço 512, cores via o token {{color}} */; stroke: string /* atributo d, viewBox 24 */; bbox: [x: number, y: number, w: number, h: number] }`
  - `const LOGO_FIGURES: Record<LogoIconId, LogoFigure>`
  - `const LOGO_FRAME: { defs(idPrefix: string): string; back(idPrefix: string): string /* fundo + estrelas + trilha */; front(color: string): string /* ponto da etapa */ }`
  - `renderLogoSvg(id: LogoIconId, opts: { color: string; idPrefix: string }): string` (SVG 512 completo: moldura + figura)
  - `renderFaviconDataUrl(id: LogoIconId): string` (`data:image/svg+xml,` + `encodeURIComponent(renderLogoSvg(id, { color: '#FACC15', idPrefix: 'fav' }))`)
  - `const INSTALL_ICON_OPTS = { color: '#FACC15', idPrefix: 'icon' } as const`
- Restrição: o arquivo importa só tipos de `../types` (`import type`) e nenhum `@/`, para o Node rodar o script da Task 2.

- [ ] **Step 1: Testes que falham** em `src/lib/logoArt.spec.ts`:

```ts
const IDS: LogoIconId[] = ['base', 'canto', 'violao', 'teoria', 'piano', 'agenda']
it('todo ícone tem figura cheia e traço', () => {
  for (const id of IDS) { expect(LOGO_FIGURES[id].fill.length).toBeGreaterThan(0); expect(LOGO_FIGURES[id].stroke).toMatch(/^M/) }
})
it('figura dentro da zona segura maskable', () => {
  for (const id of IDS) {
    const [x, y, w, h] = LOGO_FIGURES[id].bbox
    for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) expect(Math.hypot(px - 256, py - 256)).toBeLessThanOrEqual(204.8)
  }
})
it('svg usa o token atual e nunca o amarelo antigo', () => {
  const svg = renderLogoSvg('base', INSTALL_ICON_OPTS)
  expect(svg).toContain('#FACC15'); expect(svg.toLowerCase()).not.toContain('#ffe500')
})
it('ids de gradiente prefixados', () => {
  expect(renderLogoSvg('piano', { color: '#FACC15', idPrefix: 'x1' })).toContain('id="x1-bg"')
})
it('favicon é data url de svg', () => expect(renderFaviconDataUrl('violao')).toMatch(/^data:image\/svg\+xml,/))
it('INSTRUMENT_ICONS deriva do traço', () => expect(INSTRUMENT_ICONS.teoria).toBe(LOGO_FIGURES.teoria.stroke))
```

- [ ] **Step 2:** `npx vitest run src/lib/logoArt.spec.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `logoArt.ts`.
  - Moldura copiada do `public/icon.svg` atual.
  - Figura do `canto` = o microfone atual.
  - As demais desenhadas na mesma escala do microfone, com o traço 24 como "esqueleto" da figura cheia.
  - `bbox` declarado à mão para cada figura.
  - `instrumentIcons.ts` vira `Object.fromEntries` dos quatro instrumentos a partir de `LOGO_FIGURES`. Os traços atuais de canto, violão e piano continuam iguais.
- [ ] **Step 4:** Mesmo comando → PASS; `npm run type-check` → sem erros.
- [ ] **Step 5:** Conferir a legibilidade: abrir num HTML de rascunho (`scratch/`) os 6 SVGs em 16, 32, 64 e 512 px e os 6 traços em 20 px. Ajustar até cada figura ser reconhecível em 32 px. Fazer screenshot com Playwright.
- [ ] **Step 6:** `git commit -m "feat(logo): desenhos dos ícones do dia numa fonte única"`

---

### Task 2: Ícone instalado gerado da arte do 🎶

**Files:**
- Modify: `scripts/generate-icons.mjs` (importa `../src/lib/logoArt.ts`; escreve `public/icon.svg`; gera os PNGs como hoje; gera `public/favicon.ico`)
- Modify: `package.json` (`"icons": "node scripts/generate-icons.mjs"`)
- Modify (gerados): `public/icon.svg`, `public/pwa-64x64.png`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/maskable-icon-512x512.png`, `public/apple-touch-icon-180x180.png`, `public/favicon.ico`
- Test: `src/lib/logoArt.spec.ts` (novo caso)

**Interfaces:**
- Consumes: `renderLogoSvg`, `INSTALL_ICON_OPTS` (Task 1).

- [ ] **Step 1: Teste que falha:**

```ts
it('public/icon.svg é exatamente a arte do 🎶', () => {
  const file = readFileSync(resolve(__dirname, '../../public/icon.svg'), 'utf8')
  expect(file.trim()).toBe(renderLogoSvg('base', INSTALL_ICON_OPTS).trim())
})
```

- [ ] **Step 2:** `npx vitest run src/lib/logoArt.spec.ts` → FAIL (o `icon.svg` ainda é o microfone).
- [ ] **Step 3:** Mudar o script.
  - `writeFile('public/icon.svg', renderLogoSvg('base', INSTALL_ICON_OPTS))` antes dos screenshots.
  - O fundo da página do screenshot passa de `#080816` para o fundo da moldura.
  - `favicon.ico`: screenshot 48×48 empacotado como ICO com payload PNG. O cabeçalho é `ICONDIR` de 6 bytes (`0,1,1`) mais `ICONDIRENTRY` de 16 bytes (`48,48,0,0,1,32,size,offset=22`), seguido dos bytes do PNG.
- [ ] **Step 4:** `npm run icons` → imprime `✔` para os 6 arquivos. Abrir `public/pwa-512x512.png` e `public/maskable-icon-512x512.png` e conferir que as notas ficam dentro do círculo central de 80%.
- [ ] **Step 5:** `npx vitest run src/lib/logoArt.spec.ts` → PASS.
- [ ] **Step 6:** `git commit -m "feat(pwa): ícone instalado passa a ser o 🎶 gerado da arte do logo"`

---

### Task 3: Decisão do ícone — `resolveLogoState`

**Files:**
- Create: `src/lib/logoState.ts`, `src/lib/logoState.spec.ts`

**Interfaces:**
- Consumes: `AgendaEvent`, `Trail`, `INSTRUMENTS` (`src/types`); `ActiveSession` (`src/stores/sessions.ts`, só `import type`); `currentSlot`/`nextSlot` (`src/lib/schedule.ts`); `LogoIconId` (Task 1).
- Produces:
  - `const APPROACH_MS = 600_000`
  - `interface LogoState { current: LogoIconId; incoming: LogoIconId | null; progress: number /* 0..1; ≥ 0.5 = incoming na frente */; label: string | null }`
  - `const BASE_LOGO_STATE: LogoState = { current: 'base', incoming: null, progress: 0, label: null }`
  - `resolveLogoState(input: { active: ActiveSession | null; events: AgendaEvent[]; trails: Trail[]; now: Date }): LogoState`
  - `frontIcon(s: LogoState): LogoIconId` (`progress >= 0.5 && incoming ? incoming : current`)
- Regra (na ordem):
  1. O **primário** é:
     - a `active` com `now < plannedEnd`;
     - senão o `currentSlot(events, now)`;
     - senão o `nextSlot(events, now)`, se começar no mesmo dia local de `now`;
     - senão nada.
  2. O ícone do primário é o instrumento da trilha (`trailId` → `trails`). `trailId` vazio ou desconhecido → `'base'`.
  3. O **incoming** é o evento editável de início mais cedo com `primário.start < start < primário.end`, dentro de `APPROACH_MS` ou já começado. O `progress` usa a fórmula das Global Constraints.
  4. O rótulo segue as Global Constraints. É `null` quando `current` e `incoming` são `'base'` ou ausentes.

- [ ] **Step 1: Testes que falham** em `src/lib/logoState.spec.ts`. Fixtures: trilhas `t-vio` (violao) e `t-pia` (piano); `ev(trailId, 'HH:mm', 'HH:mm', dia?)` monta `AgendaEvent` editável.

| Caso | Entrada | Esperado |
|---|---|---|
| sem nada | `active: null, events: []` | `BASE_LOGO_STATE` |
| sessão | active de `t-vio` 18:00–19:00, now 18:10 | `current 'violao'`, `incoming null`, `label 'Agora: Violão'` |
| próximo de hoje | só `ev(t-pia, 19:00, 20:00)`, now 15:00 | `current 'piano'`, `label 'Hoje às 19h: Piano'` |
| próximo é amanhã (RF2) | `ev(t-pia, 09:00, 10:00, amanhã)`, now 22:00 | `BASE_LOGO_STATE` |
| trilha desconhecida (RF3) | `ev('apagada', 19:00, 20:00)` | `current 'base'`, `label null` |
| treino sem trilha | active com `trailId ''` | `current 'base'` |
| sessão vencida (RF4) | active 18:00–19:00, now 19:20, `ev(t-pia, 20:00, 21:00)` | `current 'piano'`, `label 'Hoje às 20h: Piano'` |
| antes da janela | active `t-vio` 18:00–19:00 + `ev(t-pia, 18:45, 19:45)`, now 18:30 | `incoming null` |
| meio da janela | mesmo, now 18:40 | `incoming 'piano'`, `progress 0.5`, `label 'Agora: Violão · 18:45: Piano'` |
| depois do início | mesmo, now 18:50 | `progress 1`, `frontIcon = 'piano'`, `label 'Agora: Piano · Violão até 19h'` |
| fim do atual | mesmo, now 19:00 | `current 'piano'`, `incoming null` |
| sem sobreposição | active até 19:00 + `ev(t-pia, 19:10, 20:00)`, now 18:55 | `incoming null` |
| três sobrepostos | + `ev(t-x, 18:50, ...)` | `incoming` é o de 18:45 |

- [ ] **Step 2:** `npx vitest run src/lib/logoState.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar. A hora no rótulo usa date-fns `format(d, d.getMinutes() ? 'HH:mm' : "H'h'")`.
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(logo): regra do ícone do momento com sobreposição de horários"`

---

### Task 4: `AppLogo` com dois ícones em profundidade e gestos por ícone

**Files:**
- Modify: `src/components/AppLogo.vue`
- Create: `src/components/AppLogo.spec.ts`

**Interfaces:**
- Consumes: `LOGO_FIGURES`, `LOGO_FRAME`, `LogoIconId` (Task 1); `LogoState`, `BASE_LOGO_STATE`, `frontIcon` (Task 3).
- Produces: `<AppLogo :size? :play? :done? :state?="LogoState" />`. Sem `state`, usa `BASE_LOGO_STATE`. As props atuais continuam (`size` 32, `play`, `done`), e `done` pinta só o ícone da frente.
- Estrutura:
  - **Camadas:** a moldura vem do `LOGO_FRAME`. Por cima, duas camadas de figura, `.fig-current` e `.fig-incoming`, a segunda só quando há `incoming`. A figura entra com `v-html` de `LOGO_FIGURES[id].fill`, trocando `{{color}}` pela cor.
  - **Timeline GSAP pausada:** do estado "só atual na frente" para "incoming na frente". Atual: `scale 1 → 0.78`, desloca para cima/direita, opacidade `1 → 0.45`, cor → texto apagado. Incoming: o inverso. A ordem de profundidade (ordem no DOM) troca em 0.5.
  - **Mudança de `progress`:** `gsap.to(tl, { progress, duration: 0.6 })`. Na montagem, `tl.progress(progress)` direto, sem animar.
  - **Troca de `current` sem incoming:** o antigo sai (`scale 0.8`, `opacity 0`) e o novo entra, 400 ms.
  - **Gestos de `play`:** keyframes CSS por `data-icon`:
    - `canto`: o balanço e as ondas atuais;
    - `violao`: corda vibra (`scaleY` rápido na corda);
    - `piano`: tecla afunda;
    - `teoria`: desenha o traço (`stroke-dashoffset`);
    - `base`: notas sobem;
    - `agenda`: folha vira.
  - **`prefers-reduced-motion`:** timeline só de opacidade e cor, sem gestos de movimento.
  - **Limpeza:** `tl.kill()` no `onUnmounted`.

- [ ] **Step 1: Testes que falham** (`@vue/test-utils` + happy-dom):

```ts
it('em repouso o 🎶 é idêntico à arte instalada', () => {
  const w = mount(AppLogo, { props: { size: 32 } })
  expect(w.find('.fig-current').html()).toContain(LOGO_FIGURES.base.fill.replaceAll('{{color}}', 'var(--accent)').slice(0, 40))
  expect(w.find('.fig-incoming').exists()).toBe(false)
})
it('abre no meio da janela já com incoming na frente (RF1)', () => {
  const w = mount(AppLogo, { props: { state: { current: 'violao', incoming: 'piano', progress: 0.6, label: 'x' } } })
  const figs = w.findAll('[data-icon]').map(f => f.attributes('data-icon'))
  expect(figs.at(-1)).toBe('piano')   // último no DOM = na frente
})
it('done pinta só a frente de verde', () => { /* state com progress 1 e done → .fig-incoming usa var(--ok), .fig-current não */ })
```

- [ ] **Step 2:** `npx vitest run src/components/AppLogo.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mesmo comando → PASS; `npm run type-check` → sem erros.
- [ ] **Step 5:** Conferir no tamanho real: uma página de rascunho com o `AppLogo` em 32 e 64 px nos estados (só `base`; `violao`; `violao`+`piano` em `progress` 0.25, 0.5, 0.75, 1). Fazer screenshot (`impeccable shot`) em viewport 390×844 e 1280×800, com tema escuro e claro. Ajustar escala e deslocamento até o de trás ser reconhecível e não brigar com o da frente.
- [ ] **Step 6:** `git commit -m "feat(logo): logo com dois ícones em profundidade e gesto por instrumento"`

---

### Task 5: Relógio compartilhado, estado ao vivo, cabeçalho e favicon

**Files:**
- Create: `src/composables/useClock.ts`, `src/composables/useClock.spec.ts`, `src/composables/useLogoState.ts`, `src/composables/useDynamicFavicon.ts`, `src/composables/useDynamicFavicon.spec.ts`, `e2e/logo.spec.ts`
- Modify: `src/composables/useSessionTracker.ts` (troca o `setInterval` próprio por `useClock()`), `src/components/stage/AppHeader.vue:236-237`, `src/App.vue` (chama `useDynamicFavicon` uma vez)

**Interfaces:**
- Consumes: `resolveLogoState`, `frontIcon` (Task 3); `renderFaviconDataUrl` (Task 1); `useSessionsStore().active`, `useCalendarStore().events`, `useTrailsStore().trails`.
- Produces:
  - `CLOCK_MS = 30_000`; `useClock(): Readonly<Ref<Date>>`. Singleton com contagem de consumidores: o primeiro cria o intervalo, o último a desmontar limpa.
  - `useLogoState(): ComputedRef<LogoState>`
  - `useDynamicFavicon(icon: Ref<LogoIconId>): void`. Altera o `<link rel="icon" type="image/svg+xml">` do `index.html` e mantém o `.ico` como fallback.
- Cabeçalho: `<AppLogo :state="logo" ... />`. O `.brand` ganha `:title="logo.label ?? undefined"` e `:aria-label="logo.label ?? undefined"`, mais `role="img"` quando há rótulo. Sem rótulo, o logo continua `aria-hidden`.

- [ ] **Step 1: Testes que falham:**
  - `useClock.spec.ts` (fake timers): dois consumidores → `vi.getTimerCount() === 1`; avança 30 s → `now` muda; desmontar os dois → `vi.getTimerCount() === 0`.
  - `useDynamicFavicon.spec.ts`: ref `'base'` → `href` começa com `data:image/svg+xml`; trocar para `'piano'` → `href` muda; atribuir `'piano'` de novo (simulando um tick) → um spy no setter de `href` é chamado 0 vezes a mais (RF5).
  - `e2e/logo.spec.ts`, com `window.__E2E_CALENDAR__` contendo um horário de piano começando em 2 h e o relógio fixado por `page.clock`:
    - `.brand` com `aria-label` = `Hoje às <h>: Piano`;
    - favicon `href` contendo `data:image/svg+xml`;
    - avançar o relógio até o início e entrar no horário pelo Foco → `aria-label` `Agora: Piano`.
- [ ] **Step 2:** `npx vitest run src/composables/useClock.spec.ts src/composables/useDynamicFavicon.spec.ts && npx playwright test e2e/logo.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar. `useSessionTracker.spec.ts` (v5) continua passando sem mudar as asserções.
- [ ] **Step 4:** Mesmos comandos + `npx vitest run src/composables/useSessionTracker.spec.ts` → PASS.
- [ ] **Step 5:** `git commit -m "feat(logo): cabeçalho e favicon acompanham a sessão do Foco"`

---

### Task 6: Agenda na família de ícones

**Files:**
- Modify: `src/components/AppTabs.vue:11` (`icon` da Agenda = `LOGO_FIGURES.agenda.stroke`)
- Create: `src/components/LogoFigure.vue` (só a figura cheia, sem moldura, cor `currentColor`, prop `icon: LogoIconId`, `size`)
- Modify: `src/views/AgendaView.vue` (cartão "Conectar Google Agenda" e estado vazio ganham `<LogoFigure icon="agenda" :size="96" />` em `color: var(--text-dim)`)
- Test: `e2e/abas.spec.ts` (caso novo)

**Interfaces:**
- Consumes: `LOGO_FIGURES` (Task 1).

- [ ] **Step 1: E2E que falha:** sem agenda conectada, `/agenda` → o cartão de conexão contém `svg[data-icon="agenda"]`, e a cor calculada dele não é a do `--accent`.
- [ ] **Step 2:** `npx playwright test e2e/abas.spec.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mesmo comando → PASS. Fazer screenshot do cartão em 390×844.
- [ ] **Step 5:** `git commit -m "feat(agenda): calendário na família de ícones"`

---

### Task 7: Versão 5.1.0, notas e documentação

**Files:**
- Modify: `package.json`/`package-lock.json` (`npm version minor --no-git-tag-version` → `5.1.0`), `src/data/releaseNotes.ts`
- Modify: `GEMINI.md`, `context/19-recent-updates.md`, `context/23-pwa-e-responsividade.md` (`npm run icons` e a regra "icon.svg = arte do 🎶"), `DESIGN.md` (seção de logo/ícones: família, cores, sobreposição), `CLAUDE.md` (seção 4: trocar `#ffe500` pelos tokens atuais e apontar para o DESIGN.md)

- [ ] **Step 1:** Entrada `5.1.0` no topo de `RELEASE_NOTES` com itens `kind: 'feat'`, em linguagem de usuário:
  - "O ícone do app muda conforme o seu treino: mostra o instrumento do horário de agora ou do próximo de hoje."
  - "Quando dois horários se cruzam, os dois ícones aparecem e o próximo vai chegando na frente."
  - "Novo ícone do app 🎶. Se já instalou, o celular pode levar um tempo para mostrar o novo ícone (no iPhone, só reinstalando)."
- [ ] **Step 2:** Atualizar os documentos listados.
- [ ] **Step 3:** `npm run lint && npm run type-check && npm run test:unit && npm run build && npx playwright test` → tudo passa (inclui `releaseNotes.spec.ts`).
- [ ] **Step 4:** `git commit -m "feat: ícones do dia (v5.1.0)"`
