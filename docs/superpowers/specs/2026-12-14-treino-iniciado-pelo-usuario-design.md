# Treino iniciado e encerrado pelo usuário

Data: 2026-12-14. Decisões fechadas em entrevista com o usuário.

## Por quê

Contar o tempo realmente treinado (não a duração dos vídeos) e registrar o que foi feito, no app e no evento do Google Agenda. Origem: um treino das 17:28 ficou como "Perdido" e o detalhe do horário só oferecia músicas.

## Decisões do usuário

| # | Regra |
|---|---|
| 1 | Só o usuário encerra o treino. O horário da agenda é só um lembrete. |
| 2 | Conta como feito apenas o card marcado com ✓. Abrir vídeo não conta. |
| 3 | Marcar um card sem treino aberto pergunta "Iniciar o treino de X?", com "Iniciar treino", "Ver o que marquei (n)" e "Agora não". Os marcados de hoje entram no registro ao iniciar. |
| 4 | Treino que já passou pode ser registrado depois, informando início e fim. |
| 5 | Só existem "Feito" e "Perdido". |
| 6 | O evento no Google passa para o horário real e ganha o resumo na descrição. Numa série, só o dia muda. |
| 7 | Um treino por trilha, contabilizado separadamente. |
| 8 | Passadas 3 h, o app pergunta a que horas o treino terminou, sugerindo a hora do último card marcado. |
| 9 | Cada iniciar/encerrar é um registro próprio; o intervalo não conta. |
| 10 | Marcar card de outra trilha com treino aberto pergunta "Encerrar A e iniciar B?". Recusando, o card fica marcado, fora do treino de A. |
| 11 | O treino cumpre o horário da mesma trilha no mesmo dia, a qualquer hora (se houver dois, o mais próximo). |
| 12 | O treino começa sem horário marcado e sem Google; o evento é criado ou atualizado ao encerrar, ou ao reconectar. |
| 13 | O segundo treino do dia na mesma trilha ganha evento próprio. |
| 14 | Card já feito troca o ✓ por "Repetir exercício" (mesmo padrão de ícone). Cada registro lista só o que foi marcado ou repetido nele; repetições aparecem como "×2". |
| 15 | Desfazer: aviso "Desfazer" logo após marcar ou repetir, e um "Desmarcar" discreto no card aberto. |
| 16 | Treino com menos de 1 minuto é descartado. Início e fim podem ser editados e o registro excluído no detalhe do horário. |
| 17 | Ofensiva: marcar card sem iniciar treino ainda conta o dia, com tempo zero. Dias antigos mantêm o tempo estimado. |
| 18 | O detalhe do horário mostra só o feito (sem a linha do planejado). |
| 19 | A descrição do evento no Google tem um link que abre o app na trilha do horário, com o instrumento selecionado. |

## Link para a trilha

Bloco que o app mantém na descrição (o resto do texto é do usuário):

```
— Trilha Musical —
Abrir Piano Essencial: https://<endereço do app>/?trilha=<id>
17:28 – 18:20 · 52 min treinados
Aquecimento e rotina
✓ Escala de Dó subindo e descendo
— fim —
```

- Horário sem treino registrado tem só a linha do link.
- O link fica na raiz do app (`?trilha=`), para abrir em qualquer hospedagem sem regra de redirecionamento.
- Ao abrir: vai para o Foco, seleciona o instrumento e a trilha, sem passar pela tela de escolha. Sem login, isso acontece depois de entrar.
- Trilha excluída: abre o Foco na trilha atual, sem erro.
- Um treino aberto de outra trilha continua; o link só muda o que está na tela.

## Escolhas de quem implementa (corrigir se discordar)

1. "Entrar sozinho na trilha do horário", o cartão "Seu horário agora", "Começar antes", o treino extra criado ao escolher a trilha e o encerramento ao completar a trilha saem: todos iniciam ou encerram sem o usuário pedir.
2. "Agora não" vale para aquela trilha até o fim do dia.
3. Terminar o vídeo de um card já feito não conta como repetição; só o botão.
4. "Desmarcar" tira o card do treino aberto e dos marcados pendentes; registros já encerrados só mudam por "Corrigir treino".
5. "Registrar treino" e "Corrigir treino" permitem escolher os exercícios feitos (necessário para registrar um treino de um dia cujos ✓ já foram zerados).
6. No aviso das 3 h há também "Ainda estou treinando", que adia por 1 h.
7. Excluir um treino devolve o evento ao horário original (o horário volta a "Perdido" se já passou); se o evento foi criado pelo treino, é apagado. A anotação do diário fica, sem vínculo.
8. As músicas continuam no detalhe, numa seção recolhida.
9. O link entra em horários novos, quando a trilha do horário muda e quando um treino é enviado. Horários já agendados (próximos 90 dias) recebem o link uma vez, na primeira conexão após a atualização.
10. O endereço do link é o de onde o app estava aberto quando o evento foi escrito.

## Abordagens consideradas

- **Id do registro = id do evento (como hoje).** Menos mudança, mas não permite dois registros no mesmo horário nem iniciar sem o Google.
- **Id próprio do registro, com `eventId` apontando para o evento (escolhida).** Permite vários registros por dia e início offline. O id (32 hex) também serve de id do evento criado, então repetir o envio não duplica.
- **Criar o evento ao iniciar.** Mostraria o treino em andamento na agenda, mas exige Google no início, o que a regra 12 descarta.

## Fora de escopo

Pausar o treino, listar exercícios no Diário, contar repetições em estatísticas.
