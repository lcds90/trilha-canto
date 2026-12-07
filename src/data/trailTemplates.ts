import type { Exercise, Instrument, DefaultTrailKey, RoadmapNode } from '@/types'

/**
 * Conteúdo do antigo guia de respiração passo a passo, destrinchado em cards.
 * Cada passo vira um card com Cadência (metrônomo de prática) + instrução.
 * Os literais `breath` são convertidos por `migrateExerciseCadence`.
 */
export const BREATH_GUIDE: Record<string, Partial<Exercise>> = {
  'resp-1': {
    notes: '<p><strong>Inspiração costodiafragmática</strong> — expansão 360° das costelas inferiores.</p><p>Inspire silenciosamente pelo nariz e boca entreaberta, direcionando o ar para a <strong>base das costelas e região lombar</strong>. Mantenha ombros e peito relaxados.</p>',
    tip: 'Sinta as costelas flutuantes abrirem lateralmente sem rigidez cervical.',
    breath: { phase: 'inhale', seconds: 5, cycles: 3 },
  },
  'resp-hold': {
    notes: '<p><strong>Suspensão aberta</strong> (sem fechar a glote).</p><p>Sustente a abertura intercostal mantendo a sensação de inspiração ativa (<em>appoggio</em>). <strong>Não tranque a garganta</strong>: a laringe deve permanecer livre e baixa.</p>',
    tip: 'Imagine que ainda está inspirando muito lentamente para manter as costelas abertas.',
    breath: { phase: 'hold', seconds: 4, cycles: 3 },
  },
  'resp-2': {
    notes: "<p><strong>Acionamento rítmico do suporte abdominal.</strong></p><p>Emita pulsos curtos, precisos e articulados com <strong>'s'</strong>. A cada pulso, observe um leve recolhimento epigástrico/infraumbilical.</p>",
    tip: 'Acompanhe o pulso visual no anel circular para cada ataque em staccato.',
    breath: { phase: 'staccato', seconds: 8, cycles: 3, consonant: 's', bpm: 90 },
  },
  'resp-3': {
    notes: "<p><strong>Staccato alternando consoantes.</strong></p><p>Emita pulsos curtos com <strong>'f'</strong>, <strong>'s'</strong> ou <strong>'x'</strong> (troque a consoante no timer). A cada pulso, observe um leve recolhimento epigástrico/infraumbilical.</p>",
    tip: 'Acompanhe o pulso visual no anel circular para cada ataque em staccato.',
    breath: { phase: 'staccato', seconds: 8, cycles: 3, consonant: 'f', bpm: 90 },
  },
  'resp-4': {
    notes: '<p><strong>Expiração contínua e controle</strong> — fluxo de ar constante até o final do ciclo.</p><p>Solte o ar em fluxo contínuo e homogêneo (em <em>"sss"</em> longo ou contando os tempos em voz projetada), resistindo ao colapso rápido do tórax.</p>',
    tip: 'Mantenha a pressão subglótica estável do primeiro ao último segundo.',
    breath: { phase: 'exhale', seconds: 10, cycles: 3 },
  },
}

export const CANTO_NODES: RoadmapNode[] = [
  {
    id: 'respiracao',
    title: 'Respiração e Suporte',
    time: 'Tempo flexível',
    color: '#ffe500',
    exercises: [
      { id: 'resp-1', name: 'Inspiração e expiração livres', videos: [], completed: false },
      { id: 'resp-hold', name: 'Isometria e sustentação', videos: [], completed: false },
      { id: 'resp-2', name: "Sons de 's' em staccato", videos: [], completed: false },
      { id: 'resp-3', name: "Sons de 'f' / 's' / 'x' em staccato", videos: [], completed: false },
      { id: 'resp-4', name: 'Inspirar e expirar contando tempo', videos: [], completed: false },
    ].map(e => ({ ...e, ...BREATH_GUIDE[e.id] })),
    completed: false,
  },
  {
    id: 'aquecimento-corporal',
    title: 'Aquecimento Corporal',
    time: '+/- 15 min',
    color: '#ffe500',
    exercises: [
      { id: 'corp-1', name: 'Alongamento e articulações', videos: [], completed: false },
      { id: 'corp-2', name: 'Massagens na cervical, crânio, face e laringe', videos: [], completed: false },
      { id: 'corp-3', name: 'Exercício aviãozinho', videos: [], completed: false },
    ],
    completed: false,
  },
  {
    id: 'aquecimento-vocal',
    title: 'Aquecimento Vocal',
    time: '~ 2 min',
    color: '#ffe500',
    exercises: [
      { id: 'vocal-1', name: 'Vibração de língua e lábios', videos: [], completed: false },
      { id: 'vocal-2', name: 'Estalos de língua', videos: [], completed: false },
      { id: 'vocal-3', name: 'Giro de língua', videos: [], completed: false },
    ],
    completed: false,
  },
  {
    id: 'vocalizes',
    title: 'Vocalizes',
    time: '+/- 20 min',
    color: '#ffe500',
    exercises: [
      { id: 'voc-1', name: "Aquecimento laríngeo: 'r' vibrado ou 'r-u-m'", videos: [], completed: false },
      { id: 'voc-2', name: "Ressonância: 'm', 'moioio...', 'meimaimei'", videos: [], completed: false },
      { id: 'voc-3', name: "Abertura e voz na máscara: 'lu...', 'vioviovi'", videos: [], completed: false },
      { id: 'voc-4', name: "Apoio muscular: 'ooooirrirrirriooooi', 'irrirrirrirri'", videos: [], completed: false },
    ],
    completed: false,
  },
  {
    id: 'pratica',
    title: 'Aplicação na Música',
    time: 'Restante do tempo',
    color: '#ffe500',
    exercises: [
      { id: 'prat-1', name: 'Aplicar técnica à música trabalhada', videos: [], completed: false },
      { id: 'prat-2', name: 'Interpretação e dinâmicas', videos: [], completed: false },
    ],
    completed: false,
  },
]

/** Card simples (só nome e instrução; vídeos curados depois). */
function card(id: string, name: string, instruction: string, extra: Partial<Exercise> = {}): Exercise {
  return { id, name, kind: 'video', media: [], timestamps: [], instruction, completed: false, ...extra }
}

function stage(id: string, title: string, exercises: Exercise[]): RoadmapNode {
  return { id, title, time: '+/- 10 min', color: '#ffe500', exercises, completed: false }
}

export const VIOLAO_NODES: RoadmapNode[] = [
  stage('vio-aquecimento', 'Aquecimento de dedos', [
    card('vio-aq-1', 'Aranha cromática', 'Percorra as casas 1-2-3-4 em cada corda, devagar e com os dedos próximos ao traste.'),
    card('vio-aq-2', 'Alongamento da mão', 'Abra e feche a mão e alongue os dedos antes de tocar, sem forçar.'),
  ]),
  stage('vio-acordes', 'Acordes', [
    card('vio-ac-1', 'Acordes abertos básicos', 'Monte Em, Am, C, G, D e pratique a troca entre eles.'),
    card('vio-ac-2', 'Troca entre acordes', 'Alterne dois acordes em andamento constante, sem parar a mão direita.'),
  ]),
  stage('vio-ritmo', 'Ritmo e batida', [
    card('vio-ri-1', 'Batida básica', 'Pratique a batida baixo-baixo-alto-alto-baixo-alto com o metrônomo.'),
    card('vio-ri-2', 'Pausas e abafamento', 'Inclua abafamentos com a palma da mão direita para dar groove.'),
  ]),
  stage('vio-repertorio', 'Repertório', [
    card('vio-rep-1', 'Música do dia', 'Toque uma música do seu repertório do início ao fim, sem parar.'),
  ]),
]

export const TEORIA_NODES: RoadmapNode[] = [
  stage('teo-fundamentos', 'Fundamentos', [
    card('teo-fu-1', 'Notas e escala maior', 'Revise as notas naturais e a fórmula da escala maior (T-T-S-T-T-T-S).'),
    card('teo-fu-2', 'Ritmo e compasso', 'Identifique figuras de duração e compassos simples.'),
  ]),
  stage('teo-intervalos', 'Intervalos de ouvido', [
    card('teo-int-1', 'Treino de intervalos', 'Ouça cada intervalo e identifique-o.', { kind: 'intervals', intervals: { direction: 'asc' } }),
  ]),
  stage('teo-acordes', 'Acordes e campo harmônico', [
    card('teo-ac-1', 'Tríades e campo harmônico', 'Monte as tríades de cada grau do campo harmônico maior.'),
  ]),
  stage('teo-aplicar', 'Aplicar no instrumento', [
    card('teo-ap-1', 'Aplicar no instrumento', 'Toque ou cante o conceito estudado no violão ou na voz.'),
  ]),
]

export const TRAIL_TEMPLATES: Record<DefaultTrailKey, { name: string; instrument: Instrument; nodes: RoadmapNode[] }> = {
  'canto-essencial': { name: 'Canto essencial', instrument: 'canto', nodes: CANTO_NODES },
  'violao-essencial': { name: 'Violão essencial', instrument: 'violao', nodes: VIOLAO_NODES },
  'teoria-musical': { name: 'Teoria musical', instrument: 'teoria', nodes: TEORIA_NODES },
}
