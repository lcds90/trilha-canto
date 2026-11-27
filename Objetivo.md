# Objetivo

Criar um módulo interativo de exercícios de canto para um PWA. O módulo deve guiar o usuário didaticamente em exercícios de respiração e fornecer feedback visual em tempo real da afinação durante os vocalises.

# Stack Técnica

- Vue 3 (Composition API) com `<script setup>` e contexto do projeto atual
- Pinia (para controle de estado do exercício atual)
- Web Audio API + Pitchfinder (para detecção de afinação)
- Tone.js (para tocar a referência das notas)
 
# Requisitos do Módulo 1: Respiração e Apoio (Didático)

1. Crie um componente de UI baseado em 'Steps' (usando QStepper do Quasar).
2. O passo a passo deve incluir temporizadores visuais (QCircularProgress) para exercícios de inspiração, isometria (sustentação) e expiração (ex: sons de 's' e 'f' em staccato).
3. Integre suporte para exibição de vídeos de referência incorporados junto às notas textuais.

# Requisitos do Módulo 2: Vocalises e Acompanhador de Afinação

1. Solicitar permissão de microfone usando Web Audio API.
2. Usar Tone.js para tocar uma nota alvo ou arpejo (respeitando a tessitura de Barítono, focando inicialmente entre G2 e E4).
3. Capturar o input do usuário e processar com Pitchfinder (algoritmo YIN) em um requestAnimationFrame loop.
4. Comparar a frequência (Hz) cantada com a frequência da nota alvo gerada pelo Tone.js.
5. Criar um feedback visual:
   - Se a nota cantada estiver dentro de uma margem de +- 15 cents da nota alvo, indicar acerto (cor verde).
   - Se estiver fora, indicar visualmente se o usuário precisa subir ou descer a afinação (cor vermelha/amarela).
6. O sistema deve ignorar ruídos de fundo (implementar um threshold de volume básico no AnalyserNode).

# Diretrizes de Código

- Escreva o código separando a lógica de áudio em composables (`usePitchTracker.ts`, `useAudioSynthesizer.ts`).
- Garanta que o uso do microfone seja encerrado (tracks paradas) no `onUnmounted` do componente para evitar vazamento de memória.
- Tipagem estrita no TypeScript para os retornos das bibliotecas de áudio.
