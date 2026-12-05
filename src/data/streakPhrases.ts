/**
 * Frases de incentivo do modal de ofensiva. `{nome}` vira o primeiro nome do usuário
 * (ou some, junto da vírgula, quando não há nome). Cada dia usa 3 frases diferentes,
 * escolhidas de forma fixa pela data (ver `phrasesForDay`): em 30 dias seguidos
 * nenhuma frase se repete.
 */
export const STREAK_PHRASES: readonly string[] = [
  '{nome}, cada dia de prática é um tijolo na sua voz.',
  'Bora, {nome}! A voz agradece a constância.',
  '{nome}, hoje é mais um dia para soltar a voz.',
  'Pouco todo dia vale mais que muito de vez em quando, {nome}.',
  '{nome}, seu diafragma já sabe o caminho. Só aparecer.',
  'A ofensiva é sua, {nome}. Mantém a chama acesa!',
  '{nome}, cinco etapas, uma voz mais firme.',
  'Respira fundo, {nome}: o progresso está no hábito.',
  '{nome}, quem aquece bem canta melhor.',
  'Mais um dia, mais um passo na trilha, {nome}.',
  '{nome}, a afinação vem de quem treina sem pressa.',
  'Seu grave agradece o aquecimento de hoje, {nome}.',
  '{nome}, consistência é o segredo dos grandes cantores.',
  'Hoje vale nem que seja uma etapa, {nome}.',
  '{nome}, a voz é um músculo: treina e ela responde.',
  'Que tal bater o recorde, {nome}?',
  '{nome}, cada vocalize afina o ouvido também.',
  'A trilha está te esperando, {nome}.',
  '{nome}, apoio firme, garganta solta, e vamos!',
  'Não quebra a corrente, {nome}!',
  '{nome}, sua voz de amanhã nasce no treino de hoje.',
  'Bom ver você por aqui de novo, {nome}.',
  '{nome}, dez minutos já mudam o dia da sua voz.',
  'A chama só cresce com você, {nome}.',
  '{nome}, cantar bem é treinar com carinho todo dia.',
  'Mais uma página no seu diário vocal, {nome}.',
  '{nome}, foco na respiração e o resto acompanha.',
  'Você está construindo algo grande, {nome}.',
  '{nome}, o palco começa na rotina.',
  'Sua constância está fazendo diferença, {nome}.',
  '{nome}, lábios vibrando, voz acordando!',
  'Cada dia praticado conta, {nome}. Literalmente.',
  '{nome}, não precisa ser perfeito, só precisa ser hoje.',
  'A música que você quer cantar está mais perto, {nome}.',
  '{nome}, o hábito vence o talento que não treina.',
  'Hoje é dia de ouvir sua voz crescer, {nome}.',
  '{nome}, aquecer é respeitar a própria voz.',
  'Um dia de cada vez, {nome}. Já está funcionando.',
  '{nome}, sua ofensiva é prova do seu compromisso.',
  'Bora fazer a trilha brilhar hoje, {nome}?',
  '{nome}, até os grandes barítonos começaram assim.',
  'Respiração em dia, voz em dia, {nome}.',
  '{nome}, a voz gosta de rotina.',
  'Seu eu do mês que vem vai te agradecer, {nome}.',
  '{nome}, cada nota afinada é uma vitória.',
  'Sem pressa e sem pausa, {nome}.',
  '{nome}, é no treino calmo que a voz se firma.',
  'O foguete já está aquecendo, {nome}! 🚀',
  '{nome}, mais um dia e a chama fica ainda maior.',
  'Prática feita é prática que ninguém tira de você, {nome}.',
  '{nome}, sua voz é o seu instrumento. Afina ele hoje.',
  'Quem aparece todo dia chega longe, {nome}.',
  '{nome}, uma etapa já salva o dia.',
  'Mantém o ritmo, {nome}. Você está indo bem.',
  '{nome}, o segredo é não pular o aquecimento.',
  'Sua trilha, seu tempo, sua voz, {nome}.',
  '{nome}, hoje é um ótimo dia para cantar.',
  'Cada sequência começa com um dia, {nome}.',
  '{nome}, a evolução é silenciosa até virar som.',
  'Vamos transformar esforço em voz, {nome}.',
  '{nome}, a respiração é a base de tudo.',
  'Mais um dia de ofensiva? Bora, {nome}!',
  '{nome}, pequenos treinos, grandes músicas.',
  'Sua voz está ficando mais forte, {nome}.',
  '{nome}, o metrônomo está pronto quando você estiver.',
  'Hoje a trilha é sua, {nome}.',
  '{nome}, disciplina hoje, liberdade no palco depois.',
  'Que orgulho da sua constância, {nome}!',
  '{nome}, cada vocalize é um passo na escala.',
  'Não precisa ser longo, {nome}, precisa ser todo dia.',
  '{nome}, sua voz merece esse cuidado diário.',
  'Mais um dia acendendo a chama, {nome}.',
  '{nome}, cantar é treino, e treino é hábito.',
  'Você já está mais longe do que ontem, {nome}.',
  '{nome}, suporte firme e som livre.',
  'A ofensiva te espera, {nome}. Vamos nessa?',
  '{nome}, o corpo aquecido canta com mais liberdade.',
  'Cada dia praticado é um presente para sua voz, {nome}.',
  '{nome}, confia no processo.',
  'Hoje tem música no ar, {nome}.',
  '{nome}, a afinação agradece a paciência.',
  'Bora manter o fogo aceso, {nome}! 🔥',
  '{nome}, mais um degrau na sua extensão vocal.',
  'O treino de hoje é o show de amanhã, {nome}.',
  '{nome}, consistência transforma voz.',
  'Que tal mais um dia para a coleção, {nome}?',
  '{nome}, sua dedicação está aparecendo.',
  'Voz aquecida, coração tranquilo, {nome}.',
  '{nome}, todo grande cantor tem uma rotina. Esta é a sua.',
  'A chama é sua, {nome}. Não deixa apagar!',
]

/** Número de dias desde 1970-01-01 para uma data 'YYYY-MM-DD' (sem fuso). */
function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.floor(Date.UTC(y!, m! - 1, d!) / 86400000)
}

/** As 3 frases do dia: fixas para a data e sem repetição em 30 dias seguidos. */
export function phrasesForDay(iso: string, list: readonly string[] = STREAK_PHRASES): string[] {
  const perDay = 3
  const cycle = Math.floor(list.length / perDay)
  const start = (((dayNumber(iso) % cycle) + cycle) % cycle) * perDay
  return list.slice(start, start + perDay)
}

/** Troca `{nome}` pelo nome; sem nome, remove o vocativo e a pontuação em volta. */
export function fillName(phrase: string, name: string): string {
  if (name) return phrase.replace('{nome}', name)
  const out = phrase
    .replace(/^\{nome\},\s*/, '')
    .replace(/,\s*\{nome\}/, '')
    .replace(/\{nome\}/, '')
  return out.charAt(0).toUpperCase() + out.slice(1)
}
