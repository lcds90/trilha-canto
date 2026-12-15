export interface VideoMedia {
  url: string;
  duration?: number;
}

export type MediaKind = 'video' | 'reference' | 'image' | 'audio' | 'pdf'

export interface MediaItem {
  id: string
  type: MediaKind
  url: string
  title?: string
  duration?: number
}

/** Marcador de tempo dentro do vídeo de um card (em segundos). */
export interface VideoTimestamp {
  id: string
  t: number
  label: string
}

/** Tipo do card: vídeo do YouTube com marcadores, ou sem vídeo (foto de referência + mídias). */
export type CardKind = 'video' | 'media' | 'intervals' | 'midi'

/** Modo de conferência do card MIDI: notas em ordem, acordes simultâneos ou livre (sem correção). */
export type MidiMode = 'sequence' | 'chord' | 'free'

/** Exercício de teclado (Web MIDI, piano na tela ou microfone). Cada passo é uma nota ou um acorde, em notação científica (C4). */
export interface MidiExerciseConfig {
  mode: MidiMode
  steps: string[][]
}

export interface Exercise {
  id: string              // Gerado com `${nodeId}-${Date.now()}`
  name: string            // Nome do exercício (ex: "Vibração de língua")
  notes?: string          // Notas ricas do exercício (HTML)
  media?: MediaItem[]     // Arquivos de mídia (vídeos ou referências)
  videos?: VideoMedia[]   // DEPRECATED - migrado para media
  videoUrl?: string       // DEPRECATED - manter por fallback temporário ou migrar
  videoDuration?: number  // DEPRECATED
  completed: boolean      // Se concluído na sessão atual
  archived?: boolean      // Arquivado: some da prática (lista, progresso e navegação) sem ser excluído
  kind?: CardKind         // Tipo do card (padrão: 'video')
  tip?: string            // Dica exibida abaixo das instruções
  loop?: boolean          // Repetir o vídeo ao terminar (não avança)
  timestamps?: VideoTimestamp[] // Marcadores do vídeo principal
  referencePhotoUrl?: string    // Foto de referência (cards sem vídeo)
  /** @deprecated Legado: migrado para `cadence` + `instruction` na carga. */
  breath?: BreathTimerConfig
  cadence?: CadenceConfig       // Cadência: metrônomo de prática do card (opcional)
  instruction?: string          // Instrução do card (o que fazer durante a Cadência)
  intervals?: { direction: 'asc' | 'desc' | 'harmonic' | 'mixed' } // Card de treino de intervalos
  midi?: MidiExerciseConfig     // Card de teclado (kind 'midi')
  events?: string[]             // Eventos da agenda em que a música entra (id da série ou do evento)
  itemId?: string               // Item (conteúdo) que este card referencia; ver `lib/items.ts`
}

/** Conteúdo de um card, guardado à parte das trilhas. Sem referência em nenhuma, está na biblioteca. */
export type LibraryItem = Omit<Exercise, 'id' | 'completed' | 'archived' | 'itemId'> & {
  itemId: string
  instrument: Instrument
  stage: string                 // nome da etapa de origem
  updatedAt: number
}

/** Cadência — metrônomo de prática configurado por card. */
export interface CadenceConfig {
  bpm: number
  beatsPerMeasure: number
  seconds: number        // duração de cada repetição
  repetitions: number
  visualOnly?: boolean   // pulso sem som
}

/** @deprecated Timer guiado antigo; mantido só para migração de dados. */
export interface BreathTimerConfig {
  phase: BreathingPhaseType
  seconds: number
  cycles: number
  consonant?: 's' | 'f' | 'x'
  bpm?: number
}

export interface RoadmapNode {
  id: string              // Slug (ex: 'respiracao', 'vocalizes')
  title: string           // Título exibido (ex: 'Respiração e Suporte')
  time: string            // Tempo sugerido (ex: '+/- 15 min')
  color: string           // Cor hex (sempre '#ffe500')
  exercises: Exercise[]   // Lista de exercícios da seção
  completed: boolean      // true quando TODOS exercises.completed === true
  repertoire?: boolean    // etapa das músicas da agenda; ausente = descobre por id/nome
}

export interface DayRecord {
  date: string            // Formato 'YYYY-MM-DD'
  completedNodes: string[] // IDs dos nós completados nesse dia
  totalDuration: number   // Duração total praticada em segundos
  /**
   * Cards concluídos no dia: nomes por id de etapa (foto do momento; o card pode ser
   * renomeado ou excluído depois). Registrado a partir da v1.24 e mantido só nos
   * últimos 90 dias, para o documento do Firestore não crescer sem limite.
   */
  cards?: DayCards
  /** true quando totalDuration soma só os vídeos dos cards concluídos (regra da v1.24); antes somava a rotina inteira */
  durationFromCards?: true
  /** true quando totalDuration é o tempo treinado (soma dos treinos do dia), e não a estimativa pelos vídeos */
  real?: boolean
  /** Instrumentos praticados no dia (v3+); ausente em registros legados (= canto) */
  instruments?: Instrument[]
}

export type DayCards = Record<string, string[]>

/** Estatística do afinador por dia: notas certas no arpejo e barras completas (não conta a ofensiva). */
export interface TunerDayStats {
  notes: number
  rounds: number
  /** Por nota: h = acertos, m = tentativas erradas (chaves curtas: o mapa vai para a nuvem). */
  byNote?: Record<string, { h: number; m: number }>
}

export interface AIAnalysis {
  feedback: string        // Texto da análise da IA
  suggestions: string[]   // Lista de sugestões práticas
  timestamp: number       // Date.now() de quando foi gerada
}

export type MetronomeSoundType = 'woodblock' | 'beep' | 'cowbell' | 'stick' | 'pop'

export interface MetronomeConfig {
  bpm: number
  beatsPerMeasure: number
  soundType: MetronomeSoundType
  volume: number
}

// ============ MÓDULO 1: RESPIRAÇÃO E APOIO (STEPPER DIDÁTICO) ============
export type BreathingPhaseType = 'inhale' | 'hold' | 'staccato' | 'exhale'

export interface BreathingStepConfig {
  id: string
  stepNumber: number
  title: string
  subtitle: string
  phase: BreathingPhaseType
  durationSeconds: number
  staccatoConsonant?: 's' | 'f' | 'x'
  staccatoBpm?: number
  instructionHtml: string
  tip: string
  referenceVideoUrl?: string
}

// ============ MÓDULO 2: VOCALISES E ACOMPANHADOR DE AFINAÇÃO ============
/** Nota em notação científica (ex.: 'C#3'). O nome é histórico: hoje vale para qualquer naipe. */
export type BaritoneNoteName = string

export interface BaritoneNoteInfo {
  note: BaritoneNoteName
  midi: number
  frequency: number
  label: string
  registerZone: string
}

export type PitchAccuracyStatus = 'idle' | 'silent' | 'in-tune' | 'near-flat' | 'flat' | 'near-sharp' | 'sharp'

export type PitchDirectionHint = 'afinado' | 'subir' | 'descer' | 'silencio'

export interface PitchTrackerSnapshot {
  detectedFrequency: number | null
  detectedNote: string | null
  targetNote: BaritoneNoteName
  targetFrequency: number
  centsOff: number | null
  status: PitchAccuracyStatus
  directionHint: PitchDirectionHint
  rmsVolume: number
  isAboveNoiseGate: boolean
}


export type Instrument = 'canto' | 'violao' | 'teoria' | 'piano'
export type TrailOrigin = 'default' | 'manual' | 'ai'
export type DefaultTrailKey = 'canto-essencial' | 'violao-essencial' | 'teoria-musical' | 'piano-essencial'

export interface Trail {
  id: string
  name: string
  instrument: Instrument
  origin: TrailOrigin
  defaultKey?: DefaultTrailKey
  hidden: boolean
  nodes: RoadmapNode[]
  createdAt: number
  updatedAt: number
  aiPrompt?: string
}

export const INSTRUMENTS: readonly { id: Instrument; label: string }[] = [
  { id: 'canto', label: 'Canto' },
  { id: 'violao', label: 'Violão' },
  { id: 'teoria', label: 'Teoria musical' },
  { id: 'piano', label: 'Piano' },
]

// ── v5: Agenda, sessões e diário ──

/** Agenda do Google Calendar listada para o usuário. */
export interface CalendarInfo {
  id: string
  summary: string
  color: string
  primary: boolean
  isTrail: boolean
}

/** Evento da agenda normalizado. */
export interface AgendaEvent {
  id: string
  calendarId: string
  title: string
  start: Date
  end: Date
  color: string
  trailId: string | null
  extra: boolean
  recurringEventId: string | null
  editable: boolean
  description?: string
  location?: string
}

export type SessionStatus = 'done' | 'partial' | 'missed' | 'extra'

/** Exercício feito num treino; o nome e a etapa ficam gravados, mesmo que o card mude depois. */
export interface LoggedCard {
  nodeId: string
  cardId: string
  name: string
  stage: string
  times: number
}

/** Registro de uma sessão de estudo (planejada e/ou real). */
export interface SessionRecord {
  id: string
  /** Evento da agenda ligado ao treino; `null` enquanto não foi enviado. Ausente em registros antigos (id = evento). */
  eventId?: string | null
  cards?: LoggedCard[]
  date: string // YYYY-MM-DD local do início
  trailId: string | null
  instrument: Instrument | null
  plannedStart: number
  plannedEnd: number
  realStart: number | null
  realEnd: number | null
  status: SessionStatus
  minutes: number
  cardCount: number
  cardIds: string[]
  mood: number | null
  journalId: string | null
}

/** Entrada do diário de estudo. */
export interface JournalEntry {
  id: string
  sessionId: string | null
  trailId: string | null
  instrument: Instrument | null
  date: string
  text: string
  mood: number | null
  createdAt: number
  updatedAt: number
}

/** Totais agregados (mês ou ano). */
export interface StatsDoc {
  minutes: number
  byInstrument: Partial<Record<Instrument, number>>
  byTrail: Record<string, number>
  done: number
  partial: number
  missed: number
  extra: number
  moodSum: number
  moodCount: number
  days: Record<string, true>
}
