# Acervo em lista única e revisão do card de vídeo (design)

## Intenção
A guia Acervo acumulou botões e ações. Juntar Sugestões, Favoritos e Biblioteca numa única listagem e simplificar o card de vídeo, pensando **primeiro no celular** (PWA é o dispositivo principal).

## Objetivos
- Uma lista: **Sugestões de hoje** e, abaixo, **Histórico**.
- Sem o seletor de três modos. Sobram a busca, a estrela (favoritos) e o chip "Todas as etapas".
- Um único card para as duas seções, sem "Assistir" e sem "Fechar".
- Vídeo tocando legível no celular.

## Não objetivos
Geração diária, moderação, regras do Firestore, curadoria, o player da prática, detecção de Shorts (vídeo vertical continua em moldura 16:9).

## Abordagens
1. **Lista única com estrela na busca e chip no título da seção (escolhida).** Menos controles; fica claro que o switch não mexe em "Hoje".
2. Dois switches numa linha própria: mais literal ao pedido, mas gasta uma linha e sugere que os dois valem para tudo.
3. Só esconder os modos num menu: menos ruído, mas as duas visões duplicadas continuam.

## Comportamento
| Estado | O que aparece |
| :-- | :-- |
| Padrão | "Sugestões de hoje" (etapa atual) e "Histórico · N vídeos" com o chip |
| Busca ou Salvos ligado | Uma lista "Resultados · N" ("Salvos · N" com o marcador ligado) com o chip; sem seções |
| Sem sugestão hoje, com canais | Uma linha curta no lugar da caixa grande; Histórico logo abaixo |
| Sugestões de um dia anterior | Título "Sugestões de DD/MM" e a linha "As de hoje ainda não saíram" |
| Etapa sem canal e sem acervo | Só o convite para adicionar/sugerir canal (como hoje) |

- Histórico: não repete o que está em "Hoje"; ordem por `lastSuggestedAt`, ou `updatedAt` se nunca sugerido; 60 por vez.
- O contador "N sugestões novas hoje" sai.
- "Canais" continua no bloco fixo.
- Vídeos de hoje entram na busca e nos salvos mesmo antes de o cache local da biblioteca sincronizar.

## Salvos (antes "Favoritos")
- **Salvos = favoritados ∪ vídeos que estão na rotina.** Calculado na tela; nada novo é gravado no Firestore.
- Ícone de marcador no filtro e no card (no lugar da estrela). Os dados de `favorites` não mudam.
- **Todo vídeo que entrou na rotina tem contexto**, em qualquer seção: "Na rotina · etapa" ou "Arquivado · etapa", sem o marcador.
- **Card arquivado continua em Salvos**, com a indicação "Arquivado" e o botão "Desarquivar". Se o mesmo vídeo está num card ativo e num arquivado, vale o ativo.
- O vídeo só sai de Salvos se o card for excluído e ele não estiver marcado.
- Vídeos da rotina aparecem em Salvos mesmo se estiverem pendentes de moderação ou fora do cache da biblioteca, na etapa do card.

## Card (análise do atual)
| Problema | Decisão |
| :-- | :-- |
| Player de ~230px: controles do YouTube se sobrepõem | Mídia de borda a borda no card; altura mínima de 200px ao tocar |
| "Assistir" duplica a miniatura | Sai; a miniatura ganha um ícone de play (senão não parece tocável) |
| "Fechar" | Sai; pausa no próprio player. Tocar outro vídeo desmonta o anterior |
| "Adicionar à rotina" quebra em duas linhas | Com dois botões (marcador 44px + adicionar) cabe em uma |
| Link do canal com alvo pequeno | Alvo de 40px de altura |
| Motivo da IA alonga o card | Até 3 linhas |
| Histórico com cards grandes vira rolagem longa no celular | **Card compacto** (miniatura 112px ao lado do título); ao tocar, abre em largura total |

No desktop a grade fluida continua; o compacto vale só para o Histórico e os resultados.

## Ajustes de tela
- Título "Sugestões de hoje" com o ícone de IA (roxo); "Histórico" com ícone de relógio voltando.
- Salvos usa o tooltip do app (mouse e foco), não o `title` nativo.
- "Canais" nunca rola na horizontal: nomes longos quebram linha.
