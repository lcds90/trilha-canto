# Vínculo de conteúdo a eventos da Agenda (plano, não implementado)

## Objetivo
No detalhe de um evento (inclusive pessoal, como "Curso de Violão"), anexar o que preparar para ele: repertório, cards e anotações.

## Proposta
- Detalhe do evento ganha a seção "Preparar": lista do que já está vinculado e o botão "Adicionar".
- Tipos de item: card de uma trilha (abre no Foco), link (vídeo, cifra, partitura) com título, e anotação curta.
- Vínculo por série (`recurringEventId`), valendo para todas as aulas; opção "só neste dia" (id da instância).
- Trilha opcional no vínculo: com ela, o horário passa a oferecer "Começar treino", mesmo sendo evento pessoal.
- Na lista e no relógio, um selo discreto indica que há material.

## Dados
`users/{uid}/eventLinks/{chave}`: `{ trailId?, items: [{ id, kind: 'card'|'link'|'note', title, ref?, url? }], updatedAt }`.
Nada é gravado no Google Agenda: o app só lê os eventos pessoais. Exige regra nova em `firestore.rules`.

## Etapas
1. Store `eventLinks` + regra do Firestore, com testes.
2. Seção "Preparar" no `EventDetail` (links e anotações).
3. Vincular cards de trilha e abrir no Foco.
4. Selo na Agenda e "Começar treino" para eventos com trilha vinculada.

## A decidir
- "Repertório" é uma lista de músicas reutilizável em vários eventos, ou itens soltos por evento (proposta atual)?
- O horário vinculado deve contar para sessões e ofensiva?
