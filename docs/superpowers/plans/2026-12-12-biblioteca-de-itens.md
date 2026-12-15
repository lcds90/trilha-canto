# Biblioteca de itens e edição de etapas — plano

Decisões fechadas na entrevista de 2026-12-12. Execução nativa (sem subagentes).

## Versão 1 — Biblioteca de itens (6.0.0)

- Item = conteúdo do card (nome, anotações, mídia, marcações, cadência). Coleção privada `users/{uid}/items`.
- A etapa persiste só referências `{ id, itemId, completed, events }`. Em memória o card continua completo,
  então player, progresso e sessões não mudam.
- Mesmo vídeo do YouTube (card com uma única mídia de vídeo) = mesmo item. Na migração, anotações são
  concatenadas e marcações somadas; o nome é o da trilha ativa.
- Biblioteca = itens que nenhuma trilha referencia. Fim do `archived` (migra para a biblioteca).
- "Guardar na biblioteca": fica esmaecido com "Desfazer" até Pronto (a gravação é imediata).
- Lixeira: se o item está em outro lugar, avisa e só tira desta etapa; senão apaga o item, com "Desfazer".
- Acervo ganha "Meus itens" (por instrumento; etapa de mesmo nome, ou todas).
- Segurança: cópia local das trilhas antes de migrar; se a gravação dos itens falhar na nuvem, a trilha sobe
  completa; `minAppVersion` 6.0.0; publicar `firestore.rules`.

Tarefas: (1) `src/lib/items.ts` com testes; (2) store de trilhas: hidratar, persistir, sincronizar;
(3) store de rotina e CardList; (4) Acervo e agenda; (5) docs, release notes e versão.

## Versão 2 — Etapas editáveis (6.1.0)

- Adicionar, renomear, reordenar, excluir etapa (mínimo 1); tempo estimado opcional. Cards vão para a biblioteca.
- Marcador "etapa de repertório" (no máximo um por trilha).
- "Criar do zero": lista de etapas com "vincular da biblioteca".
- "Criar com IA": três modos (etapas minhas; IA sugere e eu edito; IA decide).
