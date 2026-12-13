# Contexto 03 — Types (Interfaces TypeScript)

> Crie o arquivo `src/types/index.ts` com todas as interfaces do projeto.

## Arquivo: `src/types/index.ts`

> Este bloco é o esqueleto inicial; a fonte da verdade é `src/types/index.ts`. Acréscimos relevantes: `Exercise.events` (eventos da agenda em que a música entra) e `AgendaEvent` (com `description` e `location`).

## Código Completo

```typescript
export interface MediaItem {
  id: string
  type: 'video' | 'reference'
  url: string
  title?: string
  duration?: number
}

export interface Exercise {
  id: string
  name: string
  notes?: string
  media?: MediaItem[]
  videos?: { url: string; duration?: number }[] // DEPRECATED
  videoUrl?: string // DEPRECATED
  videoDuration?: number // DEPRECATED
  completed: boolean
  cadence?: CadenceConfig // Cadência: metrônomo de prática do card
  instruction?: string    // Instrução do card (o que fazer durante a Cadência)
  breath?: BreathTimerConfig // DEPRECATED — migrado para cadence + instruction na carga
}

export interface CadenceConfig {
  bpm: number             // 30–260
  beatsPerMeasure: number // 1–12
  seconds: number         // duração de cada repetição, 2–600
  repetitions: number     // 1–50
  visualOnly?: boolean    // pulso sem som
}

export interface RoadmapNode {
  id: string              // Slug (ex: 'respiracao', 'vocalizes')
  title: string           // Título exibido (ex: 'Respiração e Suporte')
  time: string            // Tempo sugerido (ex: '+/- 15 min')
  color: string           // Cor hex (sempre '#ffe500')
  exercises: Exercise[]   // Lista de exercícios da seção
  completed: boolean      // true quando TODOS exercises.completed === true
}

export interface DayRecord {
  date: string            // Formato 'YYYY-MM-DD'
  completedNodes: string[] // IDs dos nós completados nesse dia
  totalDuration: number   // Duração total praticada em segundos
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
```

## Uso

Essas interfaces são importadas em todos os módulos do projeto:

```typescript
import type { Exercise, RoadmapNode, DayRecord, AIAnalysis, MetronomeSoundType, MetronomeConfig } from '@/types'
```

## Notas
- O alias `@/` aponta para `./src/` (configurado no `tsconfig.app.json` e `vite.config.ts`)
- `Exercise.videoDuration` é em SEGUNDOS (não minutos). A conversão para "M:SS" é feita na UI
- `RoadmapNode.completed` é derivado: `exercises.every(e => e.completed)`
- `DayRecord.date` usa formato ISO sem horário com ajuste de fuso local: `getLocalDayISO()`

## v4.0.0
`Instrument` ganha `'piano'`; `MidiMode = 'sequence' | 'chord' | 'free'`; `MidiExerciseConfig { mode; steps: string[][] }` (cada passo é uma nota ou acorde em notação científica, ex. `C4`); `Exercise.midi?` no card `kind: 'midi'`. Ver contexto 28.

## v3.0.0
`Instrument = 'canto' | 'violao' | 'teoria'`; `Trail` (id, name, instrument, nodes, hidden, defaultKey, timestamps); `DayRecord.instruments?`; progresso de intervalos (`EarProgress`). Ver contexto 26.
