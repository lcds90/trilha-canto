# Duração no card da lista (no lugar de "N mídias")

## Contexto
A linha secundária dos cards em `CardList.vue` (`meta()`) mostra "Foto + N mídias" nos cards do tipo `media`, o que não informa nada útil. Queremos exibir a **duração** do exercício.

O campo `durationLabel` (duração digitada, input "Duração" do `CardForm`) **não é usado na prática** e será removido do código.

## Regra de duração (segundos)
1. Card `video`: `mainVideo(c)?.duration` (se > 0).
2. Caso contrário: Cadência somada `cadence.seconds * cadence.repetitions`.
3. Nada disponível → `null` (linha sem duração).

## Tarefas
1. **Teste primeiro** — `src/lib/media.spec.ts`: vídeo com duração; vídeo com duração 0 + cadência (cai na cadência); card `media` só com cadência (30 s × 4 → 120); card sem nada → `null`.
2. **`src/lib/media.ts`** — `export function cardDuration(ex: Exercise): number | null`.
3. **`CardList.vue` → `meta()`**
   - Usar `cardDuration` + `formatTime`.
   - Vídeo: `dur · N trechos marcados` (como hoje).
   - Mídia: só a duração (remove contagem de mídias e "Foto +").
   - Remover imports que ficarem sem uso (`extraMedia`, se for o caso).
4. **Remover `durationLabel`**
   - `src/types/index.ts`: campo `durationLabel` em `Exercise`.
   - `src/components/stage/CardForm.vue`: estado do form (l.27), save (l.67), input "Duração" (l.133–135) e o CSS `.dur`/layout `.two` se ficar órfão.
   - Dados antigos no Firestore/localStorage com o campo: inofensivo (ignorado); sem migração.
5. **Docs** — `context/03-types.md`, contexto do CardList/CardForm, `context/19-recent-updates.md`, `GEMINI.md`.
6. **Verificação** — `npm run test:unit`, `npm run type-check`, `npm run lint`.

## Adendo: Cadência sempre visível no CardForm
- Os campos da Cadência (BPM, Compasso, Duração, Repetições, Só visual) ficam **sempre visíveis**.
- Com o checkbox "Cadência" desmarcado, os inputs ficam **disabled** exibindo `-` (`<fieldset :disabled>`, opacidade reduzida); o card é salvo sem `cadence`.

## Em aberto
- Prefixo `~` para duração vinda da Cadência? (padrão: não)
