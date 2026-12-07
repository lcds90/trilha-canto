/**
 * Frases de incentivo do modal de ofensiva. `{nome}` vira o primeiro nome do usuário
 * (ou some, junto da vírgula, quando não há nome). Cada dia usa 3 frases diferentes,
 * escolhidas de forma fixa pela data (ver `phrasesForDay`): em 30 dias seguidos
 * nenhuma frase se repete.
 */
export const STREAK_PHRASES: readonly string[] = [
  '{nome}, cada dia de prática é um tijolo na sua música.',
  'Bora, {nome}! O instrumento agradece a constância.',
  '{nome}, hoje é mais um dia para soltar o som.',
  'Pouco todo dia vale mais que muito de vez em quando, {nome}.',
  '{nome}, seu instrumento já sabe o caminho. Só aparecer.',
  'A ofensiva é sua, {nome}. Mantém a chama acesa!',
  '{nome}, cinco etapas, uma música mais firme.',
  'Respira fundo, {nome}: o progresso está no hábito.',
  '{nome}, quem aquece bem toca melhor.',
  'Mais um dia, mais um passo na trilha, {nome}.',
  '{nome}, a afinação vem de quem treina sem pressa.',
  '{nome}, a música de amanhã nasce no treino de hoje.',
  '{nome}, consistência é o segredo dos grandes músicos.',
  'Hoje vale nem que seja uma etapa, {nome}.',
  '{nome}, ouvido e mãos treinam juntos.',
  'Que tal bater o recorde, {nome}?',
  '{nome}, cada exercício afina o ouvido também.',
  'A trilha está te esperando, {nome}.',
  '{nome}, postura firme, mãos soltas, e vamos!',
  'Não quebra a corrente, {nome}!',
  '{nome}, dez minutos já mudam o dia da sua prática.',
  'Bom ver você por aqui de novo, {nome}.',
  '{nome}, tocar bem é treinar com carinho todo dia.',
  'A chama só cresce com você, {nome}.',
  'Mais uma página no seu diário musical, {nome}.',
  '{nome}, ouvido acordando, música crescendo!',
  '{nome}, foco na respiração e o resto acompanha.',
  'Você está construindo algo grande, {nome}.',
  '{nome}, o palco começa na rotina.',
  'Sua constância está fazendo diferença, {nome}.',
  'A música que você quer tocar está mais perto, {nome}.',
  'Cada dia praticado conta, {nome}. Literalmente.',
  '{nome}, não precisa ser perfeito, só precisa ser hoje.',
  'Hoje é dia de ouvir sua música crescer, {nome}.',
  '{nome}, o hábito vence o talento que não treina.',
  '{nome}, aquecer é respeitar o próprio instrumento.',
  '{nome}, até os grandes mestres começaram assim.',
  'Um dia de cada vez, {nome}. Já está funcionando.',
  '{nome}, sua ofensiva é prova do seu compromisso.',
  'Bora fazer a trilha brilhar hoje, {nome}?',
  'Respiração em dia, ouvido em dia, {nome}.',
  '{nome}, a música gosta de rotina.',
  '{nome}, a prática é um músculo: treina e ela responde.',
  'Seu eu do mês que vem vai te agradecer, {nome}.',
  '{nome}, cada nota afinada é uma vitória.',
  'Sem pressa e sem pausa, {nome}.',
  '{nome}, sua ofensiva é a trilha de quem estuda música.',
  'O foguete já está aquecendo, {nome}! 🚀',
  '{nome}, mais um dia e a chama fica ainda maior.',
  'Prática feita é prática que ninguém tira de você, {nome}.',
  'Seu progresso agradece o aquecimento de hoje, {nome}.',
  'Quem aparece todo dia chega longe, {nome}.',
  '{nome}, uma etapa já salva o dia.',
  'Mantém o ritmo, {nome}. Você está indo bem.',
  '{nome}, o segredo é não pular o aquecimento.',
  '{nome}, praticar é treino, e treino é hábito.',
  'Vamos transformar esforço em música, {nome}.',
  'Cada sequência começa com um dia, {nome}.',
  '{nome}, a evolução é silenciosa até virar som.',
  'Sua música está ficando mais forte, {nome}.',
  '{nome}, a respiração é a base de tudo.',
  'Mais um dia de ofensiva? Bora, {nome}!',
  '{nome}, pequenos treinos, grandes músicas.',
  '{nome}, sua música merece esse cuidado diário.',
  '{nome}, o metrônomo está pronto quando você estiver.',
  'Hoje a trilha é sua, {nome}.',
  '{nome}, disciplina hoje, liberdade no palco depois.',
  'Que orgulho da sua constância, {nome}!',
  '{nome}, base firme e som livre.',
  'Não precisa ser longo, {nome}, precisa ser todo dia.',
  '{nome}, o corpo aquecido pratica com mais liberdade.',
  'Mais um dia acendendo a chama, {nome}.',
  'Cada dia praticado é um presente para sua música, {nome}.',
  'Você já está mais longe do que ontem, {nome}.',
  '{nome}, suporte firme e som livre.',
  'A ofensiva te espera, {nome}. Vamos nessa?',
  '{nome}, mais um degrau na sua evolução musical.',
  '{nome}, consistência transforma a prática.',
  '{nome}, confia no processo.',
  'Hoje tem música no ar, {nome}.',
  '{nome}, a afinação agradece a paciência.',
  'Bora manter o fogo aceso, {nome}! 🔥',
  'Música aquecida, coração tranquilo, {nome}.',
  'O treino de hoje é o show de amanhã, {nome}.',
  '{nome}, todo grande músico tem uma rotina. Esta é a sua.',
  'Que tal mais um dia para a coleção, {nome}?',
  '{nome}, sua dedicação está aparecendo.',
  '{nome}, sua música é o seu caminho. Siga nele hoje.',
  '{nome}, cada nota entendida é uma vitória.',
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
