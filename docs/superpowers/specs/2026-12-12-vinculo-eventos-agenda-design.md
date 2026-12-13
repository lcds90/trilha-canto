# Repertório e músicas nos eventos da Agenda

## Como ficou (v5.10.0)
- O repertório é a etapa **"Repertório"** das trilhas de Canto (antes "Aplicação na Música") e de Violão. Não há aba, trilha nem coleção nova.
- Cada música é um card da etapa: link, anotação, progresso e **arquivar** são os do card, e a separação por instrumento vem da trilha.
- No detalhe de qualquer evento (inclusive pessoal), a seção "Músicas" marca as da aula, cria uma nova (nome e link) e abre o card no Foco.
- O vínculo fica no card (`Exercise.events`: id da série ou do evento) e vale para a série inteira. Nada é gravado no Google Agenda.

## Falta (próximas etapas)
1. **Marcar presença** em evento com música: conta para a ofensiva e entra no Diário. Sem marcar, não conta e não vira "perdido". Marcada até o fim do dia seguinte conta para a ofensiva; depois disso, só entra no Diário. Usa a coleção `sessions` que já existe.
2. Selo na Agenda indicando que o evento tem música.
3. "Só neste dia", para músicas de uma única aula da série.
4. "Começar treino" em evento pessoal com música.
