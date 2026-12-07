# Contexto 27 — Treino de Intervalos

Card de Teoria musical que treina percepção de intervalos de ouvido.

- Componente: `src/components/IntervalTrainerModule.vue`; lógica pura em `src/lib/intervals.ts` (com testes).
- `INTERVALS` (id, semitons, rótulo); conjunto inicial `STARTER_SET` = 2M, 3M, 5J, 8J; ordem de desbloqueio `UNLOCK_ORDER` = 4J, 6M, 3m, 6m, 2m, 7m, 7M, 4A.
- Direções (`EarDirection`): `asc`, `desc`, `harmonic`.
- Rodada: `ROUND_SIZE = 10` perguntas (`makeQuestion`, máx. `MAX_OPTIONS = 6` alternativas); `scoreRound` aprova com `PASS_PERCENT = 70`; `nextProgress` desbloqueia o próximo intervalo com `UNLOCK_PERCENT = 85`.
- Progresso (`EarProgress`: `unlocked`, `directions`, `stats`) persistido e mesclado com `mergeEarProgress` (sync local/nuvem).
- Áudio via Tone.js (`useAudioSynthesizer`); obrigatório `dispose()` no `onUnmounted`. Registra prática na ofensiva.
