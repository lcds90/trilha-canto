import { compareVersions } from '../lib/version'

/**
 * Notas de versão exibidas em "Novidades" (menu da conta).
 * Mais recente primeiro. A cada commit feat/fix na main que incrementa a
 * versão do package.json, adicione uma entrada aqui com a mesma versão
 * (ver regra de versionamento no CLAUDE.md e context/19-recent-updates.md).
 * Texto voltado ao usuário: o que mudou para ele, não detalhes técnicos.
 */
/** Tipo do item, pelo Conventional Commit de origem: feat = novidade (verde), fix = correção (vermelho). */
export type ReleaseItemKind = 'feat' | 'fix'

/** Item tipado (obrigatório em entradas novas) ou texto puro (legado, exibido sem cor). */
export type ReleaseItem = string | { kind: ReleaseItemKind; text: string }

export interface ReleaseNote {
  version: string
  date: string // YYYY-MM-DD
  items: ReleaseItem[]
}

export const itemText = (it: ReleaseItem) => (typeof it === 'string' ? it : it.text)
export const itemKind = (it: ReleaseItem): ReleaseItemKind | null => (typeof it === 'string' ? null : it.kind)

/** Aceita itens vindos de fora (ex.: /version.json), descartando o que não for válido. */
export function parseReleaseItems(raw: unknown): ReleaseItem[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((n): n is ReleaseItem =>
    typeof n === 'string' ||
    (!!n && typeof n === 'object' && typeof (n as { text?: unknown }).text === 'string' &&
      ['feat', 'fix'].includes((n as { kind?: unknown }).kind as string)))
}

/** Entradas depois de `since` (exclusive) até `upTo` (inclusive): tudo o que mudou entre as duas versões. */
export function notesBetween<T extends { version: string }>(list: T[], since: string, upTo?: string): T[] {
  return list.filter(n => compareVersions(n.version, since) > 0 && (!upTo || compareVersions(n.version, upTo) <= 0))
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '6.3.2',
    date: '2026-12-15',
    items: [
      { kind: 'fix', text: 'Um treino que passa da meia-noite volta a aparecer no horário, na Agenda.' },
    ],
  },
  {
    version: '6.3.1',
    date: '2026-12-15',
    items: [
      { kind: 'fix', text: 'Os botões do horário na Agenda não quebram mais de linha: fechar e editar ficaram no topo.' },
      { kind: 'fix', text: 'No celular, o aviso "Marcado como feito" não cobre mais o botão Praticar.' },
      { kind: 'fix', text: 'As janelas de iniciar, registrar treino e editar etapas ficaram mais organizadas.' },
    ],
  },
  {
    version: '6.3.0',
    date: '2026-12-15',
    items: [
      { kind: 'feat', text: 'Excluir um treino agora tem "Desfazer".' },
      { kind: 'feat', text: 'No computador, a tecla S inicia e encerra o treino no Foco.' },
      { kind: 'feat', text: 'Na primeira vez, o app explica a diferença entre marcar um exercício e iniciar o treino.' },
      { kind: 'feat', text: 'Quando um treino não consegue ser enviado, o app avisa e oferece "Tentar agora".' },
      { kind: 'fix', text: 'Um toque fora não descarta mais o horário que você está preenchendo.' },
      { kind: 'fix', text: 'Leitores de tela anunciam os avisos, e os botões do acervo dizem de qual vídeo são.' },
    ],
  },
  {
    version: '6.2.1',
    date: '2026-12-14',
    items: [
      { kind: 'fix', text: 'Encerrar um treino com menos de 1 minuto agora avisa, guarda o que você marcou e deixa continuar.' },
      { kind: 'fix', text: 'Encerrar um treino esquecido aberto pergunta a que horas ele terminou.' },
      { kind: 'fix', text: 'A pergunta "Iniciar o treino?" aparece no topo, sem cobrir os exercícios.' },
      { kind: 'fix', text: 'Sair sem salvar as etapas ou o treino não descarta mais as mudanças sem querer.' },
      { kind: 'fix', text: 'No registro de treino, dá para marcar uma etapa inteira de uma vez.' },
      { kind: 'fix', text: 'Na Agenda, "Editar horário" continua disponível depois de registrar o treino.' },
      { kind: 'fix', text: 'Botões maiores, avisos sem corte, "+1" para repetir um exercício e navegação por teclado corrigida nas telas cheias.' },
    ],
  },
  {
    version: '6.2.0',
    date: '2026-12-14',
    items: [
      { kind: 'feat', text: 'Agora é você quem inicia e encerra o treino, e o app conta o tempo que você realmente treinou.' },
      { kind: 'feat', text: 'Marcou um exercício sem ter iniciado? O app pergunta se quer começar o treino e leva junto o que você já marcou.' },
      { kind: 'feat', text: 'Num exercício já feito, use "Repetir exercício" para contar outra vez; "Desmarcar" fica no card aberto.' },
      { kind: 'feat', text: 'Na Agenda, o horário mostra o que você fez. Dá para registrar um treino que passou, corrigir ou excluir.' },
      { kind: 'feat', text: 'O evento no Google Agenda passa a ter o resumo do treino e um link que abre o app direto na trilha.' },
      { kind: 'feat', text: 'A ofensiva mostra o tempo treinado. Os horários ficam só como "Feito" ou "Perdido".' },
      { kind: 'feat', text: 'O treino não começa mais sozinho: as opções "Entrar sozinho na trilha do horário" e "Começar antes" saíram.' },
    ],
  },
  {
    version: '6.1.1',
    date: '2026-12-14',
    items: [{ kind: 'fix', text: 'A tela cheia continua funcionando quando o próximo vídeo começa.' }],
  },
  {
    version: '6.1.0',
    date: '2026-12-14',
    items: [
      { kind: 'feat', text: 'Pelo botão "Editar etapas" na trilha (aba Foco), ou em Planos, no menu "..." da trilha, dá para criar, renomear, reordenar e excluir etapas, inclusive das trilhas padrão. Os cards de uma etapa excluída vão para a biblioteca.' },
      { kind: 'feat', text: 'Ao criar uma trilha você define as etapas e pode puxar itens da sua biblioteca. Com IA, escolha entre deixar ela decidir, definir as etapas ou ajustar a sugestão.' },
      { kind: 'feat', text: 'Você pode escolher qual etapa é a de repertório, usada pelas músicas da agenda.' },
    ],
  },
  {
    version: '6.0.0',
    date: '2026-12-14',
    items: [
      { kind: 'feat', text: 'Arquivar virou "Guardar na biblioteca": o card sai da rotina e fica em "Meus itens", no Acervo, para você adicionar onde quiser. Os arquivados já foram para lá.' },
      { kind: 'feat', text: 'O mesmo vídeo em duas trilhas agora é um item só: anotações e marcações valem nas duas.' },
    ],
  },
  {
    version: '5.12.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Botão "Repetir música" no vídeo: ao terminar, ele começa de novo, e a escolha fica salva em cada música.' },
      { kind: 'feat', text: 'Em "Novo horário" você já marca as músicas do repertório ou adiciona uma nova.' },
    ],
  },
  {
    version: '5.11.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'No detalhe do horário, um campo só busca ou adiciona músicas (é digitar e apertar Enter), e "Abrir repertório" leva à lista completa.' },
    ],
  },
  {
    version: '5.10.1',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'O detalhe do horário mantém o mesmo tamanho ao trocar de instrumento, com uma transição suave na lista.' },
      { kind: 'fix', text: 'A seção Músicas avisa quando a lista está vazia ou quando nada foi marcado para a aula.' },
    ],
  },
  {
    version: '5.10.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Toque em um horário da Agenda para escolher ou criar as músicas daquela aula, de Canto ou de Violão, e abrir cada uma no Foco. No computador, o detalhe mostra as informações à esquerda e as músicas à direita.' },
      { kind: 'feat', text: 'A etapa "Aplicação na Música" agora se chama "Repertório". As músicas são os cards dela, que dá para arquivar.' },
    ],
  },
  {
    version: '5.9.0',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'No celular, o topo da Agenda ficou mais baixo: o "Novo horário" virou um botão "+".' },
      { kind: 'fix', text: 'A grade do Dia não fica mais toda amarelada, e os horários do relógio aparecem sem precisar rolar tanto.' },
      { kind: 'fix', text: 'No computador, o relógio fica centralizado e cresce conforme o espaço da tela.' },
      { kind: 'feat', text: 'Durante um horário de treino, o detalhe na Agenda tem "Começar treino" ou "Continuar treino".' },
      { kind: 'feat', text: 'Sem nada configurado, a Agenda abre no Relógio do dia.' },
    ],
  },
  {
    version: '5.8.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Escolha em Perfil › Agenda como ela abre: Dia (Relógio ou Grade), Semana ou Mês.' },
      { kind: 'fix', text: 'Relógio e Grade ficam ao lado de "Hoje": com ícones no computador e por extenso no celular.' },
      { kind: 'fix', text: 'A Grade do dia e da semana volta a abrir nas 07:00 quando você troca de visualização.' },
      { kind: 'fix', text: 'No celular, o topo da Agenda fica fixo e só o conteúdo rola.' },
    ],
  },
  {
    version: '5.7.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Toque em qualquer horário da Agenda, inclusive os pessoais, para ver os detalhes: hora, duração, agenda, local e descrição.' },
      { kind: 'feat', text: 'No celular, a Semana virou uma lista por dia e o Mês mostra pontos no calendário, com os horários do dia escolhido embaixo.' },
      { kind: 'fix', text: 'Ao pular várias versões, as Novidades agora mostram tudo o que mudou, não só a última.' },
      { kind: 'fix', text: 'Relógio e Grade agora ficam abaixo de Dia, Semana e Mês.' },
    ],
  },
  {
    version: '5.6.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Sugestões e Biblioteca agora são uma lista só: as de hoje em cima e o histórico embaixo, com "Todas as etapas" para ver o resto.' },
      { kind: 'feat', text: 'Favoritos virou Salvos: junta o que você marcou e o que está na rotina, inclusive os arquivados, que dá para desarquivar ali mesmo.' },
      { kind: 'feat', text: 'Os cards de vídeo ficaram mais simples: toque na imagem para assistir.' },
      { kind: 'feat', text: 'As listas agora se movem de verdade: cards entram, saem e trocam de lugar com animação.' },
      { kind: 'fix', text: 'Depois de concluir a edição da rotina, a lista volta para o primeiro exercício.' },
      { kind: 'fix', text: 'No tema claro, as dicas dos botões e o aviso sobre o vídeo vazio ficaram legíveis.' },
      { kind: 'fix', text: 'Nomes longos de canais não criam mais rolagem para o lado.' },
    ],
  },
  {
    version: '5.5.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Sem horário marcado e sem nada iniciado no dia, o Foco abre direto na escolha da trilha.' },
      { kind: 'feat', text: 'O menu de instrumento mostra quantas etapas de cada trilha você já fez hoje.' },
      { kind: 'feat', text: 'Com o botão da trilha selecionado, as setas ↑ ↓ trocam de trilha.' },
      { kind: 'fix', text: 'O mapa de etapas se ajusta à altura da tela, com os nomes centralizados.' },
      { kind: 'fix', text: 'No celular, o nome das trilhas não fica mais espremido em Minhas trilhas.' },
    ],
  },
  {
    version: '5.4.2',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'No celular, os cards não mudam mais de tamanho ao passar de um exercício para outro.' },
      { kind: 'fix', text: 'No celular, o topo da lista de exercícios não deixa mais o conteúdo aparecer por trás, e Filtrar e Editar rotina ficam à esquerda.' },
      { kind: 'fix', text: 'No celular, o progresso do dia aparece ao abrir a trilha, e a barra de rolagem fica escondida.' },
    ],
  },
  {
    version: '5.4.1',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'No celular, a tela se ajusta à largura, sem rolar para os lados.' },
      { kind: 'fix', text: 'No celular, o topo e as barras de baixo ficam parados e só o conteúdo rola. As abas continuam sumindo durante a prática.' },
    ],
  },
  {
    version: '5.4.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Novos atalhos: 1 a 4 trocam de aba, ← → percorrem trilhas e ferramentas do Foco e ↑ ↓ trocam de exercício.' },
      { kind: 'feat', text: 'Dá para conectar a Google Agenda direto do Foco, e reabrir o app logo depois não pede login de novo.' },
      { kind: 'feat', text: 'O progresso de hoje aparece junto da trilha, e os nomes das etapas aparecem inteiros.' },
      { kind: 'fix', text: 'A trilha de teclado agora é salva na nuvem corretamente.' },
      { kind: 'fix', text: 'No celular, o Foco, o afinador e a Agenda se ajustam melhor à tela, sem rolagem para o lado.' },
    ],
  },
  {
    version: '5.3.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'Afinador, Metrônomo e Instrumento agora ficam na aba Foco, na mesma linha do seu próximo horário e da Google Agenda.' },
      { kind: 'fix', text: 'O destaque da aba ativa não fica mais torto quando o app abre.' },
    ],
  },
  {
    version: '5.2.2',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'A trilha de Piano (e outras adicionadas por você) não some mais depois de voltar ao app; o histórico do dia deixa de mostrar "Trilha removida".' },
    ],
  },
  {
    version: '5.2.1',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'As teclas do piano na tela agora tocam também com Enter e Espaço, para quem usa o teclado.' },
      { kind: 'fix', text: 'No Diário, se a leitura falhar aparece "Tentar de novo", e filtros sem resultado mostram "Limpar filtros" em vez da mensagem de diário vazio.' },
      { kind: 'fix', text: 'O topo da aba Foco ficou mais compacto, com "Treinar outra trilha" e "Encerrar treino" na mesma linha.' },
      { kind: 'fix', text: 'No Perfil, "Conectar Google Agenda" aparece como ação principal, igual à Agenda.' },
      { kind: 'fix', text: 'O relógio do dia explica como ler as horas, e textos pequenos demais ficaram maiores e mais legíveis.' },
      { kind: 'fix', text: 'As animações de "salvo" e da troca de etapa ficaram mais suaves, sem o efeito de quicar.' },
    ],
  },
  {
    version: '5.2.0',
    date: '2026-12-12',
    items: [
      { kind: 'feat', text: 'No relógio do dia, o dia é dividido em quatro períodos (madrugada, manhã, tarde e noite) com linhas entre eles. O "agora" aparece em amarelo e os horários feitos ou perdidos têm um ícone.' },
      { kind: 'feat', text: 'No celular, a Agenda abre o dia em Grade, mais fácil de ler; o Relógio continua a um toque.' },
      { kind: 'feat', text: 'Dá para desfazer a exclusão de um horário avulso da Agenda.' },
      { kind: 'feat', text: 'Ao começar um treino extra, o app avisa que registrou na Agenda e, se não der certo, oferece "Tentar de novo".' },
      { kind: 'feat', text: 'O humor do diário ganhou rostos desenhados, com o nome ao lado, e uma cor para cada humor.' },
      { kind: 'fix', text: 'A Agenda não ultrapassa mais a largura da tela no celular, e os botões ficaram maiores e mais fáceis de tocar.' },
      { kind: 'fix', text: 'Tocar fora da pergunta do diário não apaga mais o que você escreveu, e o teclado não abre sozinho no celular.' },
      { kind: 'fix', text: 'A tecla Tab não escapa mais dos diálogos de horário e do diário.' },
      { kind: 'fix', text: 'A repetição semanal agora pede pelo menos um dia da semana.' },
      { kind: 'fix', text: 'Menos amarelo na interface: abas, filtros e cartões ficaram neutros e o amarelo marca só o que está em andamento. Textos amarelos que sumiam no tema claro foram corrigidos.' },
    ],
  },
  {
    version: '5.1.3',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'Os botões de Afinador e Metrônomo, e os atalhos 1, 2 e 3, agora aparecem só na aba Foco, com uma transição suave.' },
    ],
  },
  {
    version: '5.1.2',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'A Agenda do Google volta a funcionar no app publicado: ela não aparecia como disponível mesmo com a conexão configurada.' },
    ],
  },
  {
    version: '5.1.1',
    date: '2026-12-12',
    items: [
      { kind: 'fix', text: 'O piano na tela agora cabe em qualquer tela, sem empurrar a página para o lado, e mostra só as teclas do exercício.' },
      { kind: 'fix', text: 'Quando o piano tem mais teclas do que cabem, aparecem setas para ir aos graves e agudos, e a nota da vez fica sempre à vista.' },
    ],
  },
  {
    version: '5.1.0',
    date: '2026-12-11',
    items: [
      { kind: 'feat', text: 'O ícone do app muda conforme o seu treino: mostra o instrumento do horário de agora ou do próximo de hoje.' },
      { kind: 'feat', text: 'Quando dois horários se cruzam, os dois ícones aparecem e o próximo vai chegando na frente.' },
      { kind: 'feat', text: 'Novo ícone do app 🎶. Se já instalou, o celular pode levar um tempo para mostrar o novo ícone (no iPhone, só reinstalando).' },
    ],
  },
  {
    version: '5.0.0',
    date: '2026-12-11',
    items: [
      { kind: 'feat', text: 'Nova Agenda: veja seus treinos junto com a sua rotina do Google Agenda.' },
      { kind: 'feat', text: 'Foco: o treino do horário, o que vem a seguir e o que já passou.' },
      { kind: 'feat', text: 'Diário: anote como foi cada treino e reveja depois.' },
      { kind: 'feat', text: 'Planos: suas trilhas ganharam uma aba própria.' },
      { kind: 'feat', text: 'Perfil: tema, voz do coach, agenda e preferências num só lugar.' },
    ],
  },
  {
    version: '4.1.0',
    date: '2026-12-10',
    items: [
      { kind: 'feat', text: 'Nova página inicial: ao abrir o app, escolha em qual trilha quer praticar, com o progresso de hoje de cada uma.' },
      { kind: 'feat', text: 'Marque "Sempre abrir na última trilha" para pular a escolha; dá para ligar ou desligar depois no menu da conta, que também ganhou o atalho "Página inicial".' },
    ],
  },
  {
    version: '4.0.0',
    date: '2026-12-09',
    items: [
      { kind: 'feat', text: 'Nova trilha Piano Essencial com 14 aulas.' },
      { kind: 'feat', text: 'Conecte seu teclado MIDI e receba correção nota a nota.' },
      { kind: 'feat', text: 'Nova tela de entrada com todas as trilhas.' },
    ],
  },
  {
    version: '3.2.0',
    date: '2026-12-07',
    items: [
      { kind: 'feat', text: 'Novo botão ao lado do TAP para sincronizar o metrônomo com o vídeo: ligado, ele inicia e pausa junto com o vídeo.' },
      { kind: 'feat', text: 'Sem sincronizar, o relógio do metrônomo mostra o seu temporizador, e os ajustes abrem sozinhos.' },
      { kind: 'feat', text: 'Os ajustes do metrônomo ficaram mais simples: duração, compasso e som em listas de escolha, sem repetir o que já está na barra.' },
      { kind: 'fix', text: 'Marcar como concluído um card que não é o atual não pula mais para o próximo.' },
    ],
  },
  {
    version: '3.1.1',
    date: '2026-12-07',
    items: [
      { kind: 'fix', text: 'No celular, o seletor de instrumento agora ocupa a tela inteira abaixo do topo, sem a barra de prática por cima.' },
      { kind: 'fix', text: 'O botão Trocar trilha ficou mais claro: com texto no computador e ao lado do instrumento no celular.' },
    ],
  },
  {
    version: '3.1.0',
    date: '2026-12-07',
    items: [
      { kind: 'feat', text: 'No seletor de instrumento, o botão Trocar trilha (ao lado do instrumento ativo) leva direto às trilhas dele; no teclado, use a seta para a direita.' },
      { kind: 'feat', text: 'Ao importar uma playlist, escolha se os vídeos vão para Canto, Violão ou Teoria musical.' },
      { kind: 'feat', text: 'Etapas ainda sem canais mostram um convite para adicionar ou sugerir um canal, em vez de uma lista vazia.' },
      { kind: 'feat', text: 'A curadoria de canais agora separa os canais por Canto, Violão e Teoria e sugere canais já cadastrados ao adicionar.' },
      { kind: 'fix', text: 'Os emojis da ofensiva não somem mais atrás do topo da tela.' },
    ],
  },
  {
    version: '3.0.0',
    date: '2026-12-07',
    items: [
      { kind: 'feat', text: 'O app agora se chama Trilha de Aprendizado Musical e ensina Canto, Violão e Teoria musical.' },
      { kind: 'feat', text: 'Escolha o instrumento ao lado do seu avatar (ou aperte I) e a trilha muda para ele.' },
      { kind: 'feat', text: 'Você pode ter várias trilhas: use a página Minhas trilhas para criar do zero, ocultar, restaurar ou duplicar. Sua rotina antiga foi transferida automaticamente.' },
      { kind: 'feat', text: 'Crie uma trilha com IA contando o que quer aprender; a cota de uso aparece sempre e as ações de IA são pausadas quando o limite do dia ou do minuto está perto.' },
      { kind: 'feat', text: 'Novo card Treino de intervalos, em Teoria musical: treine o ouvido e desbloqueie intervalos novos conforme acerta.' },
      { kind: 'feat', text: 'O afinador ganhou os modos Violão (com as cordas) e Cromático, lembrados para cada instrumento.' },
      { kind: 'feat', text: 'A ofensiva vale para todos os instrumentos juntos, e o calendário mostra quais instrumentos você praticou em cada dia.' },
    ],
  },
  {
    version: '2.3.1',
    date: '2026-12-06',
    items: [
      { kind: 'fix', text: 'Trocar de exercício pelas setas enquanto assiste ao vídeo não te leva mais para a lista: a tela continua no vídeo.' },
      { kind: 'fix', text: 'O botão Praticar mostra a contagem regressiva do tempo restante do vídeo.' },
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-06',
    items: [
      { kind: 'feat', text: 'Ofensiva, Importar playlist, Curadoria e Novidades agora abrem em página inteira, com botão Voltar e Esc para fechar.' },
      { kind: 'feat', text: 'Dicas aparecem ao passar o mouse sobre os botões.' },
      { kind: 'fix', text: 'Curadoria: a cota do YouTube não "pula" mais na tela ao carregar, a barra de uso ficou visível e as cores dos botões e etapas ficaram mais suaves.' },
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-06',
    items: [
      { kind: 'feat', text: 'No celular, ao tocar em Praticar a tela vai direto para o vídeo do exercício.' },
      { kind: 'feat', text: 'No celular, Afinador e Metrônomo ganharam uma barra fixa embaixo com o nome da tela e o botão "Lições" para voltar.' },
      { kind: 'feat', text: 'Escolha qual microfone o afinador usa (por exemplo, um microfone USB ou do fone). A escolha fica salva no aparelho e, se o microfone for desconectado, volta ao padrão.' },
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-06',
    items: [
      { kind: 'feat', text: 'A aba Sugestões agora se chama Acervo: além das sugestões de hoje, todos os vídeos já sugeridos ficam guardados. Alterne entre "Sugestões", "Favoritos" e "Biblioteca", e ligue "Todas as etapas" para ver além da etapa atual.' },
      { kind: 'feat', text: 'Busca no Acervo por título, canal ou etapa, com ou sem acento ("respiracao" encontra "Respiração").' },
      { kind: 'feat', text: 'Favorite vídeos com a estrela ★ e filtre só os seus favoritos.' },
      { kind: 'feat', text: 'As sugestões do dia agora evitam repetir vídeos recentes ou que você já tem na rotina.' },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Afinador em tela cheia, aberto pelo ícone de diapasão no topo, com escolha do seu naipe de voz (baixo, barítono, tenor, contralto, mezzo ou soprano).' },
      { kind: 'feat', text: 'Toque as notas num teclado de piano na tela ou num teclado MIDI conectado (Chrome ou Edge): a nota soa e vira o alvo para você cantar.' },
      { kind: 'feat', text: 'Novo som de piano, além do sintetizador. Ele é baixado na primeira vez e depois funciona offline.' },
      { kind: 'feat', text: 'Metrônomo em tela cheia, aberto pelo ícone no topo, com BPM grande e todos os ajustes.' },
      { kind: 'feat', text: 'No modo Teclado do afinador, toque as notas pelo teclado do computador (A até ;, com Z e X para mudar a oitava). Enquanto isso os atalhos do app ficam pausados, e o botão de atalhos no topo mostra isso.' },
      { kind: 'feat', text: 'O afinador dos vocalizes também deixa escolher o naipe; a escolha vale para o afinador em tela cheia e vice-versa.' },
      { kind: 'feat', text: 'O afinador em tela cheia ganhou a aba Vocalizes, com o mesmo exercício guiado do card (nota, nota contínua, arpejos e barra de progresso).' },
      { kind: 'feat', text: 'O afinador avisa que seus acertos e rodadas ficam registrados na Ofensiva, tanto no card quanto na tela cheia.' },
    ],
  },
  {
    version: '1.25.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Afinador reformulado: ligue o microfone no topo, escolha o som (nota, nota contínua ou arpejo), a nota pela oitava e acompanhe a afinação em três cards lado a lado.' },
      { kind: 'feat', text: 'Arpejos variados (maior, menor, oitava, sétima, escalas, terças, quinta, cromático) e um modo Personalizado para montar sua própria sequência de até 8 notas.' },
      { kind: 'feat', text: 'Configure quantos segundos segurar a nota; no arpejo a barra conta as notas certas. Ao completar, emojis comemoram e a barra recomeça.' },
      { kind: 'feat', text: 'A ofensiva mostra quantas notas você acertou no afinador, as notas mais acertadas e as que têm mais dificuldade (no dia e nos últimos 30 dias).' },
      { kind: 'feat', text: 'No celular, o Metrônomo virou um painel como no computador; os painéis abrem e fecham com animação, podem ser reordenados e o afinador só aparece em Vocalizes e Aplicação na Música.' },
      { kind: 'feat', text: 'O cabeçalho fica fixo no topo ao rolar a página.' },
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'A ofensiva agora abre numa janela com o calendário do mês: navegue entre os meses e toque num dia para ver o que praticou.' },
      { kind: 'feat', text: 'Veja as etapas e os exercícios concluídos em cada dia (toque na etapa para abrir a lista), o tempo estimado e em que ponto da sequência você estava.' },
      { kind: 'feat', text: 'O tempo do dia agora soma só os vídeos dos exercícios que você concluiu.' },
      { kind: 'feat', text: 'Frases de incentivo com o seu nome, que mudam todo dia, e foguinhos ao passar o mouse na chama.' },
      { kind: 'feat', text: 'No topo, a chama fica acesa quando o dia já conta e, ao passar o mouse, mostra seu recorde e o total de dias praticados.' },
    ],
  },
  {
    version: '1.23.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Filtre a lista de exercícios: ocultar concluídos, mostrar arquivados, só YouTube ou só mídia. Suas escolhas ficam salvas.' },
      { kind: 'feat', text: 'Arquive exercícios que não quer praticar agora, com opção de desfazer.' },
      { kind: 'feat', text: 'Cabeçalho da etapa mais compacto, sobrando mais espaço para a prática; a contagem de concluídos aparece ao passar o mouse na barra de progresso.' },
      { kind: 'feat', text: 'Passe o mouse nas etapas do trilho recolhido para ver o nome de cada uma.' },
      { kind: 'feat', text: 'A quantidade de sugestões novas do dia agora aparece acima de "Canais", e não mais no botão da aba.' },
    ],
  },
  {
    version: '1.22.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Repita um trecho do vídeo entre dois marcadores quantas vezes quiser (ou sem parar), com o trecho destacado na barra do vídeo.' },
      { kind: 'fix', text: 'Ajustes visuais: o cabeçalho da lista em modo de edição não corta mais os botões em telas estreitas, e títulos e marcadores longos não quebram o layout.' },
    ],
  },
  {
    version: '1.21.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'No computador, a tela de prática cabe inteira na janela: só a lista de exercícios rola, e o vídeo se ajusta ao espaço que sobra.' },
      { kind: 'feat', text: 'Anotações, marcadores, metrônomo e afinador ficam em painéis ao lado do vídeo: arraste pela alça (ou use as setas) para escolher a ordem, e recolha os que não usa. O app lembra do seu jeito.' },
    ],
  },
  {
    version: '1.20.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'As abas Rotina e Sugestões e o cabeçalho da lista ficam sempre visíveis enquanto você rola os exercícios.' },
      { kind: 'feat', text: 'A dica do dia agora fica no ícone de lâmpada ao lado do nome da etapa: toque quando quiser ver.' },
      { kind: 'feat', text: 'No computador, arraste a borda da lista de exercícios para deixá-la mais larga ou mais estreita; os cards se reorganizam sozinhos.' },
    ],
  },
  {
    version: '1.19.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Novidades no menu da conta: veja o que mudou em cada versão.' },
      { kind: 'feat', text: 'Depois de atualizar, o app mostra uma vez o que há de novo.' },
      { kind: 'feat', text: 'A tela de atualização já lista as novidades da versão que vai chegar.' },
    ],
  },
  {
    version: '1.18.0',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Nova guia Sugestões em cada etapa: vídeos do dia vindos de canais selecionados.' },
      { kind: 'feat', text: 'Curadoria de canais no menu da conta: veja os canais de cada etapa e sugira novos.' },
      { kind: 'feat', text: 'Ao colar um vídeo no card, título, duração e capítulos são preenchidos sozinhos.' },
      { kind: 'feat', text: 'Vídeos indisponíveis ganham um aviso no card.' },
      { kind: 'feat', text: 'Dá para atualizar uma playlist já importada trazendo só os vídeos novos.' },
    ],
  },
  {
    version: '1.17.0',
    date: '2026-12-05',
    items: [{ kind: 'feat', text: 'Importar playlist do YouTube: a IA distribui os vídeos pelas etapas e você revisa antes de adicionar.' }],
  },
  {
    version: '1.16.1',
    date: '2026-12-05',
    items: [{ kind: 'fix', text: 'Botão de prática da barra inferior no celular centralizado e responsivo.' }],
  },
  {
    version: '1.16.0',
    date: '2026-12-05',
    items: [{ kind: 'feat', text: 'Modo de edição da rotina com tela própria e formulário do card em tela cheia.' }],
  },
  {
    version: '1.15.3',
    date: '2026-12-05',
    items: [
      { kind: 'feat', text: 'Etapas e cards redesenhados, com desfazer e avisos na tela.' },
      { kind: 'feat', text: 'Letras maiores e leitura mais confortável na tela de prática.' },
      { kind: 'feat', text: 'Tela de login com logo animado e estados de carregamento mais suaves.' },
      { kind: 'feat', text: 'Tema claro e escuro, com opção de seguir o sistema.' },
      { kind: 'feat', text: 'Trilha das etapas segmentada, também no desktop, e lista recolhível no celular.' },
      { kind: 'feat', text: 'Afinador e vocalizes adaptados ao celular.' },
      { kind: 'feat', text: 'Etapa conta como concluída com pelo menos 1 card feito, e fica verde com a opção Praticar novamente.' },
      { kind: 'feat', text: 'Ofensiva conta a partir de 1 etapa concluída e é mesclada com a nuvem ao entrar.' },
      { kind: 'feat', text: 'Duração aparece no card da lista e a Cadência fica sempre visível no formulário.' },
      { kind: 'feat', text: 'Tela de atualização, e o aviso de nova versão só bloqueia o app depois que o player e o metrônomo param.' },
      { kind: 'fix', text: 'Correções de layout no cabeçalho, no calendário da ofensiva e na barra de prática.' },
    ],
  },
  {
    // Primeira versão: antes do versionamento SemVer (package.json ainda em 0.0.0)
    version: '1.0.0',
    date: '2026-12-04',
    items: [
      { kind: 'feat', text: 'Nova tela de palco: cards com mídias, anotações e instrução.' },
      { kind: 'feat', text: 'Editor de anotações adaptado ao tema escuro.' },
      { kind: 'feat', text: 'Cadência substitui o timer de respiração: os cards de respiração foram migrados.' },
      { kind: 'feat', text: 'Metrônomo com repetições, Cadência aplicada pelo card e modo só visual.' },
      { kind: 'feat', text: 'Repetições anunciadas por voz; trocar de card cancela o avanço automático e preserva o timer livre.' },
      { kind: 'feat', text: 'Trilha das etapas recolhível no desktop e completa em um painel no celular.' },
      { kind: 'feat', text: 'Atalhos para a etapa anterior e a próxima, com título centralizado.' },
      { kind: 'feat', text: 'Instrução do card na barra de prática, que fica no topo; a barra do celular fica só com a navegação.' },
      { kind: 'fix', text: 'Correções na trilha (nós cortados, foco e teclado no painel) e na barra de prática.' },
    ],
  },
]
