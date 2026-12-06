# Design — Praticar rola até o vídeo, footer fixo nas telas cheias e escolha de microfone

Origem: pedidos do Léo (05/12/2026). Três mudanças pequenas e independentes, numa só branch (`feat/mobile-praticar-footer-mic`).

## 1. "Praticar" rola até o vídeo
- **Por quê:** no mobile, quem toca em Praticar quer ver o vídeo do exercício e não deveria precisar procurá-lo.
- **Como:** em `practiceFromBar` (`StageView.vue`), quando a prática **inicia**, fazer `scrollIntoView({ behavior: 'smooth', block: 'start' })` no player do card ativo. Pausar não rola a tela. Se o card não tiver vídeo, nada acontece. Com `prefers-reduced-motion`, a rolagem é instantânea.
- **Fora do escopo:** dar autoplay no vídeo.

## 2. Footer fixo no Afinador e no Metrônomo (mobile)
- **Por quê:** a pessoa precisa sempre saber em que tela está e conseguir voltar para a tela principal.
- **Como (≤ breakpoint mobile, o mesmo da `.mobile-bar`):** o `header.top` de `TunerFullscreen.vue` e `MetronomeFullscreen.vue` vira um rodapé fixo no estilo da `.mobile-bar`, respeitando `env(safe-area-inset-bottom)`. Ele contém:
  - o botão "‹ Lições", que leva para `/`;
  - o nome da tela (Afinador / Metrônomo);
  - no Afinador, o seletor Livre | Vocalizes.
- O conteúdo ganha um `padding-bottom` para não ficar escondido atrás do rodapé. No desktop, o header continua no topo como hoje.
- Proposta de implementação: extrair um componente `FullscreenNav.vue` (slot para os controles extras) usado pelas duas telas.
- **Decisão minha:** sem atalho entre Afinador e Metrônomo por enquanto (não foi pedido).

## 3. Escolha de microfone (web e mobile)
- **Por quê:** quem usa um mic externo (USB, fone) precisa escolher qual microfone o afinador escuta.
- **Como:**
  - `usePitchTracker` aceita um `deviceId` opcional e passa `deviceId: { exact }` para o `getUserMedia`. Se o dispositivo sumiu (`OverconstrainedError`), cai para o mic padrão.
  - Um composable `useMicDevices` lista as entradas via `enumerateDevices` (`kind === 'audioinput'`), atualiza a lista no evento `devicechange` e guarda a escolha em `localStorage` (`mic-device-id`).
  - UI: um `<select>` "Microfone" que só aparece quando há mais de um mic. Ele fica no `FreeTuner` e no `VocalizePitchModule`. Antes da permissão os rótulos vêm vazios, então mostra "Microfone 1, 2…" e preenche os nomes depois que a escuta começa.
  - Trocar de mic durante a escuta reinicia a captura (`stop` + `start`), seguindo a regra de limpeza de áudio: `track.stop()`, fechar o `AudioContext` e cancelar o `requestAnimationFrame`.
- **Decisão minha:** a escolha é por aparelho (`localStorage`), sem sincronizar no Firestore, porque os IDs de dispositivo são diferentes em cada aparelho.

## Testes
- Unitário: a lógica de escolha/fallback do `useMicDevices` com `navigator.mediaDevices` mockado.
- Manual/E2E: footer no viewport mobile; rolagem ao tocar em Praticar.

## Release
`feat:` → minor, com entrada em `releaseNotes.ts`. Atualizar `context/24` (mic), `context/23` (footer mobile), `GEMINI.md` e `context/19`.
