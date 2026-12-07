/**
 * Notas de versão exibidas em "Novidades" (menu da conta).
 * Mais recente primeiro. A cada commit feat/fix na main que incrementa a
 * versão do package.json, adicione uma entrada aqui com a mesma versão
 * (ver regra de versionamento no CLAUDE.md e context/19-recent-updates.md).
 * Texto voltado ao usuário: o que mudou para ele, não detalhes técnicos.
 */
export interface ReleaseNote {
  version: string
  date: string // YYYY-MM-DD
  items: string[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '3.2.0',
    date: '2026-12-07',
    items: [
      'Novo botão ao lado do TAP para sincronizar o metrônomo com o vídeo: ligado, ele inicia e pausa junto com o vídeo.',
      'Sem sincronizar, o relógio do metrônomo mostra o seu temporizador, e os ajustes abrem sozinhos.',
      'Os ajustes do metrônomo ficaram mais simples: duração, compasso e som em listas de escolha, sem repetir o que já está na barra.',
      'Marcar como concluído um card que não é o atual não pula mais para o próximo.',
    ],
  },
  {
    version: '3.1.1',
    date: '2026-12-07',
    items: [
      'No celular, o seletor de instrumento agora ocupa a tela inteira abaixo do topo, sem a barra de prática por cima.',
      'O botão Trocar trilha ficou mais claro: com texto no computador e ao lado do instrumento no celular.',
    ],
  },
  {
    version: '3.1.0',
    date: '2026-12-07',
    items: [
      'No seletor de instrumento, o botão Trocar trilha (ao lado do instrumento ativo) leva direto às trilhas dele; no teclado, use a seta para a direita.',
      'Ao importar uma playlist, escolha se os vídeos vão para Canto, Violão ou Teoria musical.',
      'Etapas ainda sem canais mostram um convite para adicionar ou sugerir um canal, em vez de uma lista vazia.',
      'A curadoria de canais agora separa os canais por Canto, Violão e Teoria e sugere canais já cadastrados ao adicionar.',
      'Os emojis da ofensiva não somem mais atrás do topo da tela.',
    ],
  },
  {
    version: '3.0.0',
    date: '2026-12-07',
    items: [
      'O app agora se chama Trilha de Aprendizado Musical e ensina Canto, Violão e Teoria musical.',
      'Escolha o instrumento ao lado do seu avatar (ou aperte I) e a trilha muda para ele.',
      'Você pode ter várias trilhas: use a página Minhas trilhas para criar do zero, ocultar, restaurar ou duplicar. Sua rotina antiga foi transferida automaticamente.',
      'Crie uma trilha com IA contando o que quer aprender; a cota de uso aparece sempre e as ações de IA são pausadas quando o limite do dia ou do minuto está perto.',
      'Novo card Treino de intervalos, em Teoria musical: treine o ouvido e desbloqueie intervalos novos conforme acerta.',
      'O afinador ganhou os modos Violão (com as cordas) e Cromático, lembrados para cada instrumento.',
      'A ofensiva vale para todos os instrumentos juntos, e o calendário mostra quais instrumentos você praticou em cada dia.',
    ],
  },
  {
    version: '2.3.1',
    date: '2026-12-06',
    items: [
      'Trocar de exercício pelas setas enquanto assiste ao vídeo não te leva mais para a lista: a tela continua no vídeo.',
      'O botão Praticar mostra a contagem regressiva do tempo restante do vídeo.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-06',
    items: [
      'Ofensiva, Importar playlist, Curadoria e Novidades agora abrem em página inteira, com botão Voltar e Esc para fechar.',
      'Dicas aparecem ao passar o mouse sobre os botões.',
      'Curadoria: a cota do YouTube não "pula" mais na tela ao carregar, a barra de uso ficou visível e as cores dos botões e etapas ficaram mais suaves.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-06',
    items: [
      'No celular, ao tocar em Praticar a tela vai direto para o vídeo do exercício.',
      'No celular, Afinador e Metrônomo ganharam uma barra fixa embaixo com o nome da tela e o botão "Lições" para voltar.',
      'Escolha qual microfone o afinador usa (por exemplo, um microfone USB ou do fone). A escolha fica salva no aparelho e, se o microfone for desconectado, volta ao padrão.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-06',
    items: [
      'A aba Sugestões agora se chama Acervo: além das sugestões de hoje, todos os vídeos já sugeridos ficam guardados. Alterne entre "Sugestões", "Favoritos" e "Biblioteca", e ligue "Todas as etapas" para ver além da etapa atual.',
      'Busca no Acervo por título, canal ou etapa, com ou sem acento ("respiracao" encontra "Respiração").',
      'Favorite vídeos com a estrela ★ e filtre só os seus favoritos.',
      'As sugestões do dia agora evitam repetir vídeos recentes ou que você já tem na rotina.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-05',
    items: [
      'Afinador em tela cheia, aberto pelo ícone de diapasão no topo, com escolha do seu naipe de voz (baixo, barítono, tenor, contralto, mezzo ou soprano).',
      'Toque as notas num teclado de piano na tela ou num teclado MIDI conectado (Chrome ou Edge): a nota soa e vira o alvo para você cantar.',
      'Novo som de piano, além do sintetizador. Ele é baixado na primeira vez e depois funciona offline.',
      'Metrônomo em tela cheia, aberto pelo ícone no topo, com BPM grande e todos os ajustes.',
      'No modo Teclado do afinador, toque as notas pelo teclado do computador (A até ;, com Z e X para mudar a oitava). Enquanto isso os atalhos do app ficam pausados, e o botão de atalhos no topo mostra isso.',
      'O afinador dos vocalizes também deixa escolher o naipe; a escolha vale para o afinador em tela cheia e vice-versa.',
      'O afinador em tela cheia ganhou a aba Vocalizes, com o mesmo exercício guiado do card (nota, nota contínua, arpejos e barra de progresso).',
      'O afinador avisa que seus acertos e rodadas ficam registrados na Ofensiva, tanto no card quanto na tela cheia.',
    ],
  },
  {
    version: '1.25.0',
    date: '2026-12-05',
    items: [
      'Afinador reformulado: ligue o microfone no topo, escolha o som (nota, nota contínua ou arpejo), a nota pela oitava e acompanhe a afinação em três cards lado a lado.',
      'Arpejos variados (maior, menor, oitava, sétima, escalas, terças, quinta, cromático) e um modo Personalizado para montar sua própria sequência de até 8 notas.',
      'Configure quantos segundos segurar a nota; no arpejo a barra conta as notas certas. Ao completar, emojis comemoram e a barra recomeça.',
      'A ofensiva mostra quantas notas você acertou no afinador, as notas mais acertadas e as que têm mais dificuldade (no dia e nos últimos 30 dias).',
      'No celular, o Metrônomo virou um painel como no computador; os painéis abrem e fecham com animação, podem ser reordenados e o afinador só aparece em Vocalizes e Aplicação na Música.',
      'O cabeçalho fica fixo no topo ao rolar a página.',
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-05',
    items: [
      'A ofensiva agora abre numa janela com o calendário do mês: navegue entre os meses e toque num dia para ver o que praticou.',
      'Veja as etapas e os exercícios concluídos em cada dia (toque na etapa para abrir a lista), o tempo estimado e em que ponto da sequência você estava.',
      'O tempo do dia agora soma só os vídeos dos exercícios que você concluiu.',
      'Frases de incentivo com o seu nome, que mudam todo dia, e foguinhos ao passar o mouse na chama.',
      'No topo, a chama fica acesa quando o dia já conta e, ao passar o mouse, mostra seu recorde e o total de dias praticados.',
    ],
  },
  {
    version: '1.23.0',
    date: '2026-12-05',
    items: [
      'Filtre a lista de exercícios: ocultar concluídos, mostrar arquivados, só YouTube ou só mídia. Suas escolhas ficam salvas.',
      'Arquive exercícios que não quer praticar agora, com opção de desfazer.',
      'Cabeçalho da etapa mais compacto, sobrando mais espaço para a prática; a contagem de concluídos aparece ao passar o mouse na barra de progresso.',
      'Passe o mouse nas etapas do trilho recolhido para ver o nome de cada uma.',
      'A quantidade de sugestões novas do dia agora aparece acima de "Canais", e não mais no botão da aba.',
    ],
  },
  {
    version: '1.22.0',
    date: '2026-12-05',
    items: [
      'Repita um trecho do vídeo entre dois marcadores quantas vezes quiser (ou sem parar), com o trecho destacado na barra do vídeo.',
      'Ajustes visuais: o cabeçalho da lista em modo de edição não corta mais os botões em telas estreitas, e títulos e marcadores longos não quebram o layout.',
    ],
  },
  {
    version: '1.21.0',
    date: '2026-12-05',
    items: [
      'No computador, a tela de prática cabe inteira na janela: só a lista de exercícios rola, e o vídeo se ajusta ao espaço que sobra.',
      'Anotações, marcadores, metrônomo e afinador ficam em painéis ao lado do vídeo: arraste pela alça (ou use as setas) para escolher a ordem, e recolha os que não usa. O app lembra do seu jeito.',
    ],
  },
  {
    version: '1.20.0',
    date: '2026-12-05',
    items: [
      'As abas Rotina e Sugestões e o cabeçalho da lista ficam sempre visíveis enquanto você rola os exercícios.',
      'A dica do dia agora fica no ícone de lâmpada ao lado do nome da etapa: toque quando quiser ver.',
      'No computador, arraste a borda da lista de exercícios para deixá-la mais larga ou mais estreita; os cards se reorganizam sozinhos.',
    ],
  },
  {
    version: '1.19.0',
    date: '2026-12-05',
    items: [
      'Novidades no menu da conta: veja o que mudou em cada versão.',
      'Depois de atualizar, o app mostra uma vez o que há de novo.',
      'A tela de atualização já lista as novidades da versão que vai chegar.',
    ],
  },
  {
    version: '1.18.0',
    date: '2026-12-05',
    items: [
      'Nova guia Sugestões em cada etapa: vídeos do dia vindos de canais selecionados.',
      'Curadoria de canais no menu da conta: veja os canais de cada etapa e sugira novos.',
      'Ao colar um vídeo no card, título, duração e capítulos são preenchidos sozinhos.',
      'Vídeos indisponíveis ganham um aviso no card.',
      'Dá para atualizar uma playlist já importada trazendo só os vídeos novos.',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-12-05',
    items: ['Importar playlist do YouTube: a IA distribui os vídeos pelas etapas e você revisa antes de adicionar.'],
  },
  {
    version: '1.16.1',
    date: '2026-12-05',
    items: ['Botão de prática da barra inferior no celular centralizado e responsivo.'],
  },
  {
    version: '1.16.0',
    date: '2026-12-05',
    items: ['Modo de edição da rotina com tela própria e formulário do card em tela cheia.'],
  },
  {
    version: '1.15.3',
    date: '2026-12-05',
    items: [
      'Etapas e cards redesenhados, com desfazer e avisos na tela.',
      'Letras maiores e leitura mais confortável na tela de prática.',
      'Tela de login com logo animado e estados de carregamento mais suaves.',
      'Tema claro e escuro, com opção de seguir o sistema.',
      'Trilha das etapas segmentada, também no desktop, e lista recolhível no celular.',
      'Afinador e vocalizes adaptados ao celular.',
      'Etapa conta como concluída com pelo menos 1 card feito, e fica verde com a opção Praticar novamente.',
      'Ofensiva conta a partir de 1 etapa concluída e é mesclada com a nuvem ao entrar.',
      'Duração aparece no card da lista e a Cadência fica sempre visível no formulário.',
      'Tela de atualização, e o aviso de nova versão só bloqueia o app depois que o player e o metrônomo param.',
      'Correções de layout no cabeçalho, no calendário da ofensiva e na barra de prática.',
    ],
  },
  {
    // Primeira versão: antes do versionamento SemVer (package.json ainda em 0.0.0)
    version: '1.0.0',
    date: '2026-12-04',
    items: [
      'Nova tela de palco: cards com mídias, anotações e instrução.',
      'Editor de anotações adaptado ao tema escuro.',
      'Cadência substitui o timer de respiração: os cards de respiração foram migrados.',
      'Metrônomo com repetições, Cadência aplicada pelo card e modo só visual.',
      'Repetições anunciadas por voz; trocar de card cancela o avanço automático e preserva o timer livre.',
      'Trilha das etapas recolhível no desktop e completa em um painel no celular.',
      'Atalhos para a etapa anterior e a próxima, com título centralizado.',
      'Instrução do card na barra de prática, que fica no topo; a barra do celular fica só com a navegação.',
      'Correções na trilha (nós cortados, foco e teclado no painel) e na barra de prática.',
    ],
  },
]
