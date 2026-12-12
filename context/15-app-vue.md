# Contexto 15 — App.vue (Layout Principal e Responsividade)

Este documento documenta o componente raiz `src/App.vue`, responsável pelo gerenciamento de layout (Desktop e Mobile/Bottom Sheet), redimensionamento dinâmico e integração com o PWA.

## Portão de autenticação
O layout só é montado com usuário logado; sem sessão o `App.vue` renderiza `LoginScreen` (ver `20-store-auth.md`). Antes de tudo, se `useForceUpdate().mustUpdate` estiver ativo, renderiza apenas `ForceUpdateScreen` (ver `23-pwa-e-responsividade.md`).

## Arquitetura de Layout

- **Desktop (telas > 768px):**
  - Layout flex horizontal composto por `RoadmapScene.vue` na área principal (`.main-content`) e `PlayerControls.vue` na barra lateral (`.sidebar`).
  - Barra divisória redimensionável (`.resizer`) com suporte a Pointer Events (`@pointerdown`), `setPointerCapture` e persistência de largura no `localStorage` (`trilha-canto-sidebar-width`).
  - Alternância de posição da barra lateral (Esquerda / Direita) via `provide('toggleSidebarPosition')` e persistência em `trilha-canto-sidebar-pos`.

- **Mobile (telas ≤ 768px):**
  - Layout flex vertical (`flex-direction: column !important`).
  - O resizer desktop é ocultado.
  - A barra lateral transforma-se em um **Bottom Sheet** nativo:
    - Alça de arraste superior (`.sheet-handle` com `.sheet-grabber`).
    - Dois estados de altura (`sheetState`):
      - `'half'` (58dvh): permite visualizar a trilha 3D e operar o player simultaneamente.
      - `'full'` (`calc(100dvh - 110px)`): expande o painel para edição de exercícios e configuração do metrônomo.
    - Suporte a toque e gestos de swipe (arraste vertical para expandir ou recolher).
    - Modo paisagem (landscape em celulares): preserva divisão horizontal lado a lado sem esmagamento.
    - Safe-area insets (`env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`).

- **PWA (Ciclo de Vida e Atualizações):**
  - Integração com `usePwa()`:
    - Nova versão (`needRefresh`) abre `ForceUpdateScreen` em tela cheia (`mode="available"`, como o login), esperando player/metrônomo pararem; versão abaixo da mínima (`mustUpdate`) usa `mode="required"`. O toast `.pwa-toast` ficou só para "Pronto para usar offline".
    - Notificação temporária de disponibilidade offline (`offlineReady`).

- **Reset Diário de Rotina:**
  - Verifica no `onMounted` a data atual via `getLocalDayISO()` contra `localStorage.getItem('trilha-canto-last-active')`. Caso o dia tenha virado, aciona `routineStore.resetDaily()` preservando o progresso da sessão até o dia seguinte.

- **Modal de Celebração de Treino Concluído (`WorkoutCelebrationModal.vue`):**
  - Renderizado no nível raiz de `App.vue` (`z-index: 12000`) sob condição `v-if="routineStore.showCompletionCelebration"`.
  - Exibe animação centralizada com som de efeito festivo Web Audio API, chuva de confetes, balões animados, pulso sonar concêntrico e mensagem "Treino concluído 🎉🎈🎤".
  - Fecha ao clicar em "Continuar", no backdrop, no botão fechar (✕), tecla `Escape` ou automaticamente após 8 segundos.

## Rotas dos modos em tela cheia (v2.0.0)
**v5:** o `/` redireciona para `/foco` ou `/agenda` e há as rotas `agenda`, `foco`, `planos`, `diario` e `perfil`; `App.vue` renderiza `AgendaView`/`FocusView`/`PlansView`/`DiaryView`/`ProfileView` por `route.name` e a barra `AppTabs`. Ver `context/29-agenda-foco-diario.md`.

`router/index.ts` ganhou `afinador` (`/afinador`) e `metronomo` (`/metronomo`) antes do catch-all `home`. `App.vue` não usa `<router-view>`: mantém o `AppHeader` e a `FocusBar` (rotas da área do Foco) e troca `.app-body` (mapa + etapa) por `TunerFullscreen`/`MetronomeFullscreen` (`defineAsyncComponent`) conforme `route.name`. Os atalhos globais do `StageView` ficam inativos nessas telas. O `AppHeader` tem dois botões `.mode-btn` ("Afinador em tela cheia", "Metrônomo em tela cheia"), amarelos na rota ativa.

## Rolagem no mobile
**Rolagem no mobile (≤900px):** a página não rola. `App.vue` envolve a `FocusBar` e a rota em `.app-scroll`, única área de rolagem; cabeçalho, `.mobile-bar` e `.app-tabs` ficam fixos (as abas continuam escondidas durante a prática e com painel inferior aberto). Trocar de rota volta ao topo. No desktop o wrapper é `display: contents`. No navegador do celular a barra de endereço não recolhe e o "puxar para atualizar" nativo pode não funcionar. Coberto por `e2e/mobile-layout.spec.ts`.
