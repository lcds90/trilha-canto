# Repertório e vínculo com eventos da Agenda (plano, não implementado)

## Objetivo
Preparar cada aula (inclusive evento pessoal, como "Curso de Violão") com músicas e materiais, e contar a aula na ofensiva quando houver presença.

## Repertório
- Lista reutilizável de músicas, **separada por instrumento** (Canto, Violão e os demais): uma música de Violão não aparece em Canto.
- Cada música: título, artista, links (vídeo, cifra, partitura, playback) e anotação.
- Música aprendida ou parada é **arquivada**: sai da lista e da escolha, continua no histórico das aulas e pode ser desarquivada.
- A mesma música nos dois instrumentos são duas entradas (anotações e andamento são diferentes).
- Onde fica: em Planos, numa área "Repertório" com o filtro de instrumento que já existe, e a visão de arquivadas.

## Vínculo com o evento
- Detalhe do evento ganha a seção "Preparar": escolher o instrumento, depois músicas do repertório dele (ou criar na hora), cards da trilha, link ou anotação.
- O instrumento vem preenchido quando o evento tem trilha ou o título permite sugerir; dá para trocar.
- Vale para a série inteira (`recurringEventId`), com a opção "só neste dia".
- Trilha opcional no vínculo: com ela o horário também oferece "Começar treino".
- Na lista e no relógio, um selo indica que há material.

## Presença e ofensiva
- Em evento vinculado, o detalhe oferece **"Marcar presença"** a partir do início (e depois, para marcar atrasado), com "Desfazer".
- Presença marcada **conta para a ofensiva** do dia da aula e entra no Diário como sessão concluída, com o instrumento e as músicas.
- Sem marcar, não conta e não aparece como "perdido" (evento pessoal não é cobrança).
- Hoje a ofensiva conta por etapas concluídas: a presença passa a ser uma segunda forma de contar o dia.

## Dados (Firestore; nada é gravado no Google Agenda)
- `users/{uid}/repertoire/{songId}`: `{ instrument, title, artist?, links[], notes?, archived, updatedAt }`
- `users/{uid}/eventLinks/{chave}`: `{ instrument, trailId?, songIds[], items[], updatedAt }`
- Presença: registro em `users/{uid}/sessions/{instanceId}` (um por aula, não por série).
- Regras novas em `firestore.rules` para `repertoire` e `eventLinks`.

## Etapas
1. Repertório por instrumento, com arquivar (store, regra, tela em Planos).
2. Seção "Preparar" no `EventDetail` (músicas, links, anotações).
3. Marcar presença, com ofensiva e Diário.
4. Cards da trilha no vínculo, selo na Agenda e "Começar treino".

## Decidido
- Presença atrasada só conta para a ofensiva se marcada até o fim do dia seguinte à aula. Depois disso, ainda entra no Diário, sem contar.
