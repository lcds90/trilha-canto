# Modos tela cheia: Afinador e Metrônomo

Data: 2026-12-05

## Intenção

Dar ao usuário dois modos de prática livres, **sem depender de card ou lição**: um Afinador em tela cheia e um Metrônomo em tela cheia, acessados por ícones no header. O Afinador novo serve qualquer naipe de voz (não só barítono), aceita teclado MIDI físico e tem um modo "teclado" (piano na tela) com som de piano digital além do sintetizador.

## Objetivos

- Ícone no header (ao lado de "Mudo" e do atalho "H") para cada modo; clicar redireciona para o modo em tela cheia.
- Rotas próprias: `/afinador` e `/metronomo`. Botão voltar do navegador (e um botão "voltar" na tela) retornam às lições.
- Afinador tela cheia:
  - Seletor de **naipe**: baixo, barítono, tenor, contralto, mezzo, soprano. Define a faixa de notas exibida. Escolha persistida em `localStorage`.
  - Dois modos de seleção de nota: **grade de notas** (como hoje) e **teclado** (piano na tela). Tocar uma tecla toca o som e define a nota-alvo.
  - **MIDI**: Web MIDI API nativa. Note-on de qualquer dispositivo conectado toca o som e vira a nota-alvo (mesmo comportamento do teclado na tela). Sem suporte (Safari/Firefox antigo) → aviso discreto, resto funciona.
  - **Som**: escolha entre "Sintetizador" (atual) e "Piano" (samples). Persistido.
  - Medidor de afinação (voz vs nota-alvo) igual ao do módulo atual.
- Metrônomo tela cheia: mesmo `useMetronomeStore`, layout ampliado (BPM grande, TAP, compasso, som, volume, timer).

## Não-objetivos

- O módulo "Afinador e vocalizes" dentro do card **não muda** visivelmente: continua barítono, sem teclado, sem MIDI.
- Sem gravação, sem histórico/pontuação nos modos novos.
- Sem saída MIDI, sem velocity/sustain pedal (pode vir depois).

## Anti-objetivos

- Quebrar o afinador do card ao generalizar o código de áudio.
- Piano que só funciona online (o app é PWA e mostra "Pronto para usar offline").

## Restrições e estado atual

- Vue 3 + Pinia + Tone.js + pitchfinder. Mobile-first (estilos base mobile, `min-width` para crescer).
- `router/index.ts` tem uma rota catch-all e `App.vue` **não usa `<router-view>`**: renderiza `AppHeader` + `StageMap` + `StageView` direto. Precisa passar a escolher a tela pela rota.
- `useAudioSynthesizer` fixa `BARITONE_NOTES` (G2–E4) e `PolySynth triangle8`.
- Header: `src/components/stage/AppHeader.vue`.

## Abordagens (som de piano)

- **A) `Tone.Sampler` com samples Salamander Grand Piano versionados em `public/audio/piano/`** — ESCOLHIDA. Sem dependência nova, offline, ~30 samples (a cada terça menor) ≈ 1,5–3 MB, carregados só quando o usuário escolhe Piano.
- B) Pacote `smplr` (SplendidGrand) — som um pouco mais rico, mas baixa de CDN externo e adiciona outro motor de áudio.
- C) `Tone.Sampler` apontando para o CDN do Tone.js — sem peso no repo, mas dependente de rede sem ganho sobre A.

Escolha do usuário: A.

## Decisões de como (do usuário)

- Modos totalmente novos, separados do card.
- Naipe selecionável; faixa ampliada.
- MIDI e teclado: toca o som **e** vira nota-alvo.
- Piano via opção A.

- Microfone continua medindo enquanto a nota soa (cantar junto); a tela mostra a dica "use fone de ouvido" para evitar que o afinador meça o piano/synth.

## Decisões minhas (corrigíveis)

- Rotas `/afinador` e `/metronomo`; `App.vue` passa a usar `<router-view>` (ou `v-if` por `route.name`), mantendo `AppHeader` em todas.
- Dois ícones no header (um por modo).
- Generalizar áudio: extrair tabela de notas cromática (C1–C6) com MIDI/frequência, e `VOICE_RANGES` por naipe (faixas padrão de referência, ex.: baixo E2–E4, barítono G2–E4 (mantém o atual), tenor C3–C5, contralto F3–F5, mezzo A3–A5, soprano C4–C6). `useAudioSynthesizer` aceita faixa e instrumento como opções; default = barítono + sintetizador, para o card não mudar.
- Teclado na tela mostra a faixa do naipe (+ margem de algumas teclas), com rolagem horizontal no mobile.
- Notas MIDI fora da faixa do naipe: tocam e viram alvo mesmo assim (o usuário escolheu a tecla).
- Samples do piano entram no precache do PWA só se o tamanho total couber; senão cache em runtime ao primeiro uso.
- Duração da nota: MIDI e teclado na tela **sustentam enquanto a tecla está pressionada** (note-on/note-off; pointerdown/pointerup), como um piano. A grade de notas mantém o toque de duração fixa de hoje. `useAudioSynthesizer` ganha `noteOn(note)`/`noteOff(note)`.
- Acordes: todas as notas soam (polifônico); a **última nota-on** vira a nota-alvo.
- Contexto de áudio: o contexto global do Tone é compartilhado e nunca fechado; cada tela descarta (`dispose`) só os próprios synths/sampler e para o próprio microfone no `onUnmounted`.
- Metrônomo continua tocando ao trocar de rota (o store já é global); a tela cheia só reflete o estado.
- Samples do piano: cache em runtime (Workbox CacheFirst) no primeiro uso do Piano, sem entrar no precache.
- Registro vocal (`registerZone`) passa a ser derivado por naipe ou omitido nos modos novos.

## Deixado ao implementador

- Layout exato das telas (seguir DESIGN.md e mobile-first).
- Organização de componentes (reaproveitar partes do `VocalizePitchModule` vs componente novo).
- Conversão/compressão dos samples (mp3/ogg).
