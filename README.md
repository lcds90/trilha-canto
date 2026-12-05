# Trilha de Prática de Canto

PWA pessoal que conduz uma rotina diária de prática vocal do começo ao fim. O foco é **constância**: tornar fácil e visível aparecer todo dia. A ofensiva (streak), o progresso por etapa e a celebração de fim de treino importam mais que qualquer ferramenta isolada.

Feito para um único cantor (barítono, tessitura prática G2–E4), praticando sozinho, com o aparelho num suporte a alguns passos de distância. Por isso o app funciona com as mãos livres (voice coach, auto-avanço, Cadência) e tudo que importa durante o exercício é legível de longe.

> Não é um curso de canto genérico nem um app de afinador. Não há usuários, depoimentos ou métricas externas.

## Funcionalidades

- **Trilha de 5 etapas fixas**: Respiração e Suporte, Aquecimento Corporal, Aquecimento Vocal, Vocalizes, Aplicação na Música. Mapa animado (GSAP + SVG), recolhível no desktop e em bottom sheet no mobile.
- **Cards de exercício** editáveis e reordenáveis, com instrução, notas em rich text (Tiptap), vídeos do YouTube e desfazer com toast.
- **Cadência por card**: BPM, compasso, duração e repetições aplicados ao metrônomo global ao abrir o card; ao sair, o metrônomo volta ao estado anterior. Pode rodar só visual. Ao terminar as repetições, o exercício é concluído com auto-avanço. Glossário em [`CONTEXT.md`](CONTEXT.md).
- **Metrônomo e timer livre** em Web Audio com lookahead e tap tempo.
- **Módulos vocais**: stepper de respiração e afinador em tempo real (Pitchfinder YIN, ±15 cents = afinado) com notas de referência Tone.js (G2–E4).
- **Voice coach** (Web Speech API) anuncia início, repetições e fim.
- **Ofensiva** com recorde e calendário de 30 dias; **celebração** animada com fanfarra sintetizada ao concluir o treino.
- **Dica do dia** e **análise de etapa por IA** (Gemini 2.5 Flash via Firebase AI Logic; limites do plano Spark: 1500 req/dia, 10 req/min).
- **Login Google** obrigatório e sync com Firestore; persistência offline-first em localStorage.
- **Tema** Sistema/Claro/Escuro sem flash no carregamento.
- **PWA instalável** (Workbox) com **atualização obrigatória**: `minAppVersion` do `package.json` é publicado em `/version.json`; um app instalado abaixo dela é bloqueado até atualizar (sem rede, segue liberado). Pré-visualização em dev: `/?forcar-atualizacao`.
- **Atalhos de teclado** no desktop: `Space`, `←`/`→`, `C`, `M`, `T`, `V`, `H`, `E`, `Esc`.

## Stack

Vue 3 (`<script setup lang="ts">`) · TypeScript ~6.0 · Pinia · Vite 8 · Vue Router · GSAP · Web Audio API · Tone.js · Pitchfinder · Tiptap · Firebase (Auth, Firestore, AI Logic) · vite-plugin-pwa · Vitest · Playwright · oxlint + ESLint + Prettier.

UI 100% em HTML/CSS/SVG nativos, sem frameworks de UI. Layout mobile-first.

## Estrutura

```
src/
├── components/          # Telas e módulos (login, splash, modais, metrônomo, afinador, ofensiva…)
│   └── stage/           # Etapa: mapa da trilha, lista e detalhe de cards, barra de prática
├── composables/         # Áudio (pitch, síntese, voz), PWA, tema, undo, atualização obrigatória
├── stores/              # Pinia: routine, player, streak, metronome, auth, aiUsage
├── lib/                 # Firebase, IA, Cadência, datas, mídia, versão, som de celebração
├── types/               # Contratos TypeScript
└── router/
e2e/                     # Testes Playwright
context/                 # Especificações por domínio (01–24)
docs/superpowers/plans/  # Planos de implementação
```

## Configuração

Requer Node `^22.18.0` ou `>=24.12.0`.

```sh
yarn                     # ou npm install
cp .env.example .env     # preencha as chaves do Firebase (VITE_FIREBASE_*)
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `yarn dev` | Servidor de desenvolvimento Vite |
| `yarn build` | Type-check + build de produção (com PWA) |
| `yarn preview` | Serve o build |
| `yarn type-check` | `vue-tsc --build` |
| `yarn lint` | oxlint e ESLint com `--fix` |
| `yarn format` | Prettier em `src/` |
| `yarn test:unit` | Vitest (`src/**/*.spec.ts`) |
| `yarn test:e2e` | Playwright (rode `npx playwright install` na primeira vez) |

## Versão e atualização obrigatória

- `version` no `package.json` é a versão do app (`__APP_VERSION__`).
- Para forçar todos os apps instalados a atualizar, suba `minAppVersion` para a versão nova e publique.

## Documentação

Organizada em camadas, consultadas sob demanda:

1. [`CLAUDE.md`](CLAUDE.md): guia operacional, invariantes e roteador de contexto.
2. [`GEMINI.md`](GEMINI.md): documento consolidado do produto.
3. [`context/`](context/): especificações por domínio. Changelog em [`context/19-recent-updates.md`](context/19-recent-updates.md).
4. `src/` e `e2e/`: fonte final da verdade.

Também: [`PRODUCT.md`](PRODUCT.md) (propósito, usuário e princípios), [`DESIGN.md`](DESIGN.md) (design system), [`CONTEXT.md`](CONTEXT.md) (glossário). `Objetivo.md` e `context/10`, `context/17` são registros históricos.

## Princípios

1. Constância acima de intensidade.
2. Mãos livres enquanto canta.
3. Legível à distância.
4. Pessoal, não genérico.

Acessibilidade: operação completa por teclado, alvos de toque grandes, fonte mínima de 16px em inputs e respeito a `prefers-reduced-motion`.

## Regras de código

- Áudio e microfone liberados no `onUnmounted`: parar tracks, cancelar `requestAnimationFrame`, fechar `AudioContext`, `dispose()` do Tone.js.
- Sem Quasar, Vuetify, Tailwind ou similares.
