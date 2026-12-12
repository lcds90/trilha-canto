# Contexto 23 — PWA e Responsividade Móvel

Este documento detalha o suporte a Progressive Web App (PWA) e a arquitetura de responsividade móvel introduzidos no aplicativo **Trilha de Canto**.

## 1. Suporte PWA (Instalação no Celular e Desktop)

### Objetivo
Permitir que o aplicativo seja instalado em qualquer dispositivo (Android, iOS, Windows, macOS, Linux) diretamente pelo navegador, com inicialização instantânea, atalho na tela inicial ou na barra de tarefas, e modo standalone sem barra de endereço do navegador.

### Ferramentas e Configuração
- **Dependência:** `vite-plugin-pwa` e `workbox-window`.
- **Configuração no `vite.config.ts`:**
  - Plugin `VitePWA` configurado com `registerType: 'prompt'` e `injectRegister: false`.
  - Manifest Web completo (`manifest.webmanifest`):
    - `id: '/'`, `name: 'Trilha de Prática de Canto'`, `short_name: 'Trilha Canto'`.
    - `theme_color: '#080816'`, `background_color: '#080816'`.
    - `display: 'standalone'`, `display_override: ['standalone', 'minimal-ui']`.
    - Ícones configurados em `public/`:
      - `pwa-64x64.png`, `pwa-192x192.png`, `pwa-512x512.png`.
      - `maskable-icon-512x512.png` com `purpose: 'maskable'`.
      - `icon.svg` com `sizes: 'any'`.
      - Os ícones são gerados por `npm run icons` (`scripts/generate-icons.mjs`) a partir de `src/lib/logoArt.ts`: `public/icon.svg` é exatamente a arte do 🎶 (um teste confere). Não edite os arquivos de `public/` à mão.
  - Workbox configurado para precache de assets do app shell e runtime caching de Google Fonts e thumbnails do YouTube.
- **HTML (`index.html`):**
  - `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">`
  - `<meta name="theme-color" content="#080816">`
  - `<meta name="apple-mobile-web-app-capable" content="yes">`
  - `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`
  - `<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">`

### Composable `src/composables/usePwa.ts`
- Singleton instanciado na inicialização via `initPwa()` em `src/main.ts`.
- Captura o evento nativo `beforeinstallprompt` (Chrome, Edge, Android) para permitir que a interface acione a instalação via botão.
- Detecta modo standalone (`display-mode: standalone` e `navigator.standalone`).
- Detecta dispositivos iOS (onde a instalação é manual via "Compartilhar" -> "Adicionar à Tela de Início").
- Gerencia o ciclo de vida do Service Worker (`registerSW`):
  - `needRefresh`: sinaliza nova versão disponível. **Bloqueia o app** com `ForceUpdateScreen` (`mode="available"`) — sem opção "Depois" —, mas só quando player e metrônomo estão parados (`App.vue`, `blockForNewVersion`). Também checa `registration.update()` ao voltar ao app (`visibilitychange`). Preview em dev: `/?nova-versao`.
  - `offlineReady`: sinaliza que a aplicação está pronta para rodar offline.
  - `applyUpdate()`: recarrega a aplicação aplicando a nova versão do cache (fallback de reload em 4s). A tela de bloqueio usa `applyForcedUpdate()` de `useForceUpdate` (SKIP_WAITING + reload, com erro offline).

---

### Atualização obrigatória (`useForceUpdate.ts` + `ForceUpdateScreen.vue`)
- O `package.json` tem `minAppVersion`. A build (plugin `trilha-app-version` em `vite.config.ts`) emite `/version.json` com `{ version, minVersion }` e injeta `__APP_VERSION__`. A `version` exibida é `<package.json version>+<hash curto do git>` (fallback: data/hora do build), então cada deploy tem identificador próprio; `compareVersions` ignora o sufixo `+...`.
- `initForceUpdate()` (em `main.ts`) busca `/version.json` com `no-store` ao abrir e a cada `visibilitychange`. `.json` fica fora do precache do Workbox.
- Se `__APP_VERSION__ < minVersion` (`src/lib/version.ts`), `App.vue` renderiza só a `ForceUpdateScreen` (antes de splash e login). O botão envia `SKIP_WAITING` ao SW em espera e recarrega.
- Offline ou sem `version.json`: não bloqueia (offline-first).
- Para forçar: suba `version` e iguale `minAppVersion`. Pré-visualização em dev: `/?forcar-atualizacao`.

## 2. Responsividade Móvel (Mobile & Tablet)

### Trilha recolhível e sheet da trilha (`stage/StageMap.vue`)
- Desktop: botão "Recolher trilha"/"Expandir trilha" (`aria-expanded`) alterna o mapa animado (`StageMapPath.vue`, 240px) e um trilho de bolinhas (64px). Estado em `useMapCollapsed()` → `localStorage['trilha-canto-map-collapsed']` (`'1'`/`'0'`; erro de storage cai em expandido).
- ≤ 900px: faixa compacta com setas de etapa e botão "Ver trilha completa" que abre um bottom sheet (`role="dialog"`, `Teleport` para `body`) com a trilha animada. Fecha com Esc, backdrop, botão "Fechar", ao escolher etapa e ao cruzar para desktop (`matchMedia`). Com o sheet aberto, o teclado é capturado na `window`: Esc fecha, Tab fica preso no sheet e nenhuma tecla dispara atalhos globais.
- Animações contínuas só na trilha expandida/sheet; `prefers-reduced-motion` desliga transições de largura e do sheet.
- Cabeçalho da etapa (`stage/StageView.vue`): grid `1fr minmax(0,420px) 1fr` com pílulas de etapa anterior/próxima (máx. 220px, ellipsis) e título/progresso centralizados; em ≤ 900px vira coluna única sem pílulas.

### Bottom Sheet Dinâmico (`App.vue`)
- Em telas ≤ 768px (`max-width: 768px`), o layout de desktop de colunas horizontais (`app-layout`) converte-se em layout vertical móvel.
- O resizer de redimensionamento desktop é ocultado e a barra lateral transforma-se em um **Bottom Sheet** animado (`.sidebar`):
  - Alça tátil superior (`.sheet-handle` e `.sheet-grabber`) para interação por toque.
  - Dois estados de altura:
    - **`half`**: 58vh/58dvh, permitindo visualizar a rota/mapa acima enquanto se opera o player.
    - **`full`**: `calc(100dvh - 110px)`, proporcionando tela cheia para gerenciar exercícios, editar seções e configurar o metrônomo.
  - Gestos de swipe vertical na alça (arraste para cima expande para `full`, arraste para baixo recolhe para `half`).
  - Suporte a orientação horizontal em celulares (`max-height: 500px` em landscape), preservando divisão lado a lado 50/50.
  - Respeito integral à safe area do iOS (`env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`).

### Roadmap Compacto e Responsivo (`RoadmapScene.vue`)
- Utiliza `ResizeObserver` no container principal para reagir a redimensionamentos da tela e expansão do bottom sheet sem depender apenas de `window.resize`.
- Em larguras menores que 640px (`isCompact`):
  - Nós do roadmap diminuem de 80px para 60px com espaçamento Y reduzido para 200px.
  - Curva Bezier e trajeto luminoso são ancorados no lado esquerdo da tela (`trackLeft: 50px`).
  - A lista contextual de exercícios é ancorada à direita ocupando a largura restante da tela, com rolagem vertical independente e sem interferir no drag do mapa (`touch-action: pan-y`).
  - HUD flutuante do metrônomo move-se para o canto superior direito com paddings adaptados à safe area.

### Controles Touch-Friendly (`PlayerControls.vue`)
- Em dispositivos móveis, o cabeçalho expansível inicia recolhido para priorizar o player e os exercícios.
- Ao entrar no modo de edição em mobile, o bottom sheet expande automaticamente para `full`.
- Botões de reprodução e navegação com áreas mínimas de toque ampliadas (48px a 64px).
- Atalhos de teclado são ocultados em telas exclusivamente touch (`pointer: coarse`).
- Campos de texto e inputs evitam zoom involuntário no iOS Safari mantendo fonte mínima de 16px.
- Botão "📲 Instalar" visível no cabeçalho e card com instruções detalhadas para iOS dentro das opções.

## Etapa no mobile: trilha segmentada e lista recolhida

- **Etapa no mobile (`StageView.vue`, ≤900px):** a barra de progresso vira uma trilha segmentada (um segmento tocável de 40px por exercício: verde = concluído, amarelo = card atual) que navega entre os cards. O detalhe do card vem logo abaixo; a lista completa e a Dica do dia ficam recolhidas em "Ver todos os exercícios (N)" e voltam a recolher ao trocar de etapa. Com a lista recolhida, trocar de card não rola a página. No desktop seguem a barra contínua e as duas colunas.

## Cache dos samples de piano (v2.0.0)
`runtimeCaching` com `CacheFirst` em `/audio/piano/` (cache `piano-samples`, até 40 entradas). Os `.mp3` ficam fora do precache (`globPatterns` não inclui mp3): baixados no primeiro uso do Piano e disponíveis offline depois.

### Rodapé das telas cheias (v2.2.0)
`FullscreenNav.vue` (Afinador e Metrônomo) vira rodapé fixo em `max-width: 900px`, no estilo da `.mobile-bar` da prática, com "‹ Lições", título da tela e (no Afinador) Livre | Vocalizes. As views reservam `padding-bottom: calc(88px + env(safe-area-inset-bottom))`. Na prática, tocar em Praticar no mobile rola até o vídeo do card, descontando o header sticky.

## Rolagem no mobile
**Rolagem no mobile (≤900px):** a página não rola. `App.vue` envolve a `FocusBar` e a rota em `.app-scroll`, única área de rolagem; cabeçalho, `.mobile-bar` e `.app-tabs` ficam fixos (as abas continuam escondidas durante a prática e com painel inferior aberto). Trocar de rota volta ao topo. No desktop o wrapper é `display: contents`. No navegador do celular a barra de endereço não recolhe e o "puxar para atualizar" nativo pode não funcionar. Coberto por `e2e/mobile-layout.spec.ts`.
