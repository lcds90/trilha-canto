import { getGenerativeModel, Schema } from 'firebase/ai'
import { ai, GEMINI_MODEL } from '@/lib/ai'
import type { Exercise, Instrument, MediaItem, RoadmapNode } from '@/types'

/**
 * "Criar trilha com IA": prompt, schema da resposta, normalização e vídeos da biblioteca.
 *
 * Mesma regra de `analyzeSection`: o caller verifica `aiUsageStore.isNearLimit` e chama
 * `recordCall()` ANTES de `generateTrail`. A resposta é crua: validar com `normalizeGeneratedTrail`.
 */

export const MAX_NEED_CHARS = 500
export const MAX_STAGES = 12
export const MAX_CARDS = 8

export type TrailLevel = 'iniciante' | 'intermediario' | 'avancado'
export interface TrailAiInput {
  focus: Instrument
  need: string
  level: TrailLevel
  minutesPerDay: 10 | 20 | 30
  /** Etapas definidas pelo usuário: a IA só preenche os cards */
  stages?: string[]
}

const FOCUS_LABEL: Record<Instrument, string> = { canto: 'canto', violao: 'violão', teoria: 'teoria musical', piano: 'piano' }
const LEVEL_LABEL: Record<TrailLevel, string> = { iniciante: 'iniciante', intermediario: 'intermediário', avancado: 'avançado' }

export function buildTrailPrompt(input: TrailAiInput): string {
  const need = input.need.slice(0, MAX_NEED_CHARS).trim()
  return `
Você é um professor de ${FOCUS_LABEL[input.focus]} experiente. Monte uma trilha de prática diária em português brasileiro.

Aluno: nível ${LEVEL_LABEL[input.level]}, ${input.minutesPerDay} minutos por dia.
O que quer melhorar: ${need || '(não informado — faça uma trilha equilibrada)'}

Regras:
- Responda só em JSON no formato pedido.
- "name": nome curto da trilha (até 40 caracteres).
- ${input.stages?.length ? `Use exatamente estas ${input.stages.length} etapas ("stages"), com estes títulos e nesta ordem: ${JSON.stringify(input.stages)}. Elas somam` : 'Entre 3 e 6 etapas ("stages"), em ordem de prática, somando'} cerca de ${input.minutesPerDay} minutos ("minutes" de cada etapa).
- Cada etapa com 1 a 4 cards. "instruction": o que fazer, em 1-2 frases práticas.
- "kind": "video" para exercícios guiados por vídeo (preencha "videoQuery" com 2-4 palavras para buscar um vídeo do YouTube em português)${input.focus === 'teoria' ? '; "intervals" para treino auditivo de intervalos' : ''}.
`.trim()
}

export const TRAIL_RESPONSE_SCHEMA = Schema.object({
  properties: {
    name: Schema.string(),
    stages: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          minutes: Schema.integer(),
          cards: Schema.array({
            items: Schema.object({
              properties: {
                name: Schema.string(),
                instruction: Schema.string(),
                videoQuery: Schema.string(),
                kind: Schema.enumString({ enum: ['video', 'intervals'] }),
              },
              optionalProperties: ['videoQuery'],
            }),
          }),
        },
      }),
    }),
  },
})

/** Chama o Gemini (JSON). Devolve o objeto cru ou null se o texto não for JSON. */
export async function generateTrail(input: TrailAiInput): Promise<unknown> {
  const jsonModel = getGenerativeModel(ai, {
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json', responseSchema: TRAIL_RESPONSE_SCHEMA },
  })
  const result = await jsonModel.generateContent(buildTrailPrompt(input))
  try {
    return JSON.parse(result.response.text()) as unknown
  } catch {
    return null
  }
}

/** Card gerado: `videoQuery` guardado à parte até `fillVideos`. */
const QUERIES = new WeakMap<Exercise, string>()

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** `keepEmpty` preserva etapas sem card, para o índice casar com as etapas pedidas. */
export function normalizeGeneratedTrail(raw: unknown, keepEmpty = false): { name: string; nodes: RoadmapNode[] } | null {
  if (!isObj(raw) || !Array.isArray(raw.stages)) return null
  const base = Date.now().toString(36)
  let seq = 0
  const uid = (p: string) => `${p}-${base}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const nodes: RoadmapNode[] = []
  for (const s of raw.stages.slice(0, MAX_STAGES)) {
    if (!isObj(s) || !Array.isArray(s.cards)) continue
    const nodeId = uid('ia')
    const exercises: Exercise[] = []
    for (const c of s.cards.slice(0, MAX_CARDS)) {
      if (!isObj(c)) continue
      const name = str(c.name, 80)
      if (!name) continue
      const kind = c.kind === 'intervals' ? 'intervals' : 'video'
      const e: Exercise = { id: uid(nodeId), name, kind, completed: false, media: [], timestamps: [] }
      const instruction = str(c.instruction, 400)
      if (instruction) e.instruction = instruction
      if (kind === 'intervals') e.intervals = { direction: 'mixed' }
      const q = str(c.videoQuery, 80)
      if (kind === 'video' && q) QUERIES.set(e, q)
      exercises.push(e)
    }
    if (!exercises.length && !keepEmpty) continue
    const min = typeof s.minutes === 'number' && s.minutes > 0 ? Math.round(s.minutes) : 0
    nodes.push({
      id: nodeId, title: str(s.title, 60) || `Etapa ${nodes.length + 1}`, time: min ? `+/- ${min} min` : '',
      color: '#ffe500', exercises, completed: false,
    })
  }
  if (!nodes.length) return null
  return { name: str(raw.name, 60) || 'Trilha com IA', nodes }
}

/** Para cards de vídeo com `videoQuery`, busca na biblioteca existente; sem resultado → card sem mídia. */
export async function fillVideos(
  nodes: RoadmapNode[],
  search: (q: string) => Promise<MediaItem | null>,
): Promise<RoadmapNode[]> {
  for (const n of nodes) {
    for (const e of n.exercises) {
      const q = QUERIES.get(e)
      if (!q) continue
      const m = await search(q).catch(() => null)
      if (m) e.media = [m]
    }
  }
  return nodes
}
