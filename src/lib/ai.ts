import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai'
import firebaseApp from './firebase'
import type { AIAnalysis, Exercise, RoadmapNode } from '@/types'
import { extractYouTubeId, formatTime, mainVideo } from '@/lib/media'
import { peekVideoMeta } from '@/lib/ytCache'
import type { CandidateVideo } from '@/lib/ytPure'
import type { PlaylistVideo, RawGroup } from '@/lib/playlistImport'

// Inicializa o serviço de IA do Firebase
export const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() })

// Modelo Gemini (melhor para multimodalidade: vídeo/áudio)
/**
 * Modelo Gemini usado em todo o app. O gemini-2.5-flash foi retirado para projetos novos
 * (404 "no longer available to new users"); a API indica o gemini-3.5-flash-lite.
 */
export const GEMINI_MODEL = 'gemini-3.5-flash-lite'

export const model = getGenerativeModel(ai, { model: GEMINI_MODEL })

/**
 * Analisa uma seção da rotina de canto usando IA generativa.
 *
 * IMPORTANTE: A verificação de rate limiting NÃO é feita aqui.
 * O componente/caller deve verificar `aiUsageStore.canCall` e chamar
 * `aiUsageStore.recordCall()` ANTES de chamar esta função.
 *
 * Isso evita dependência circular entre ai.ts e stores/aiUsage.ts.
 */
/** Contexto do vídeo do card para a IA: título — canal (m:ss) do cache; senão a URL. */
function videoContext(e: Exercise): string {
  const url = mainVideo(e)?.url ?? e.videoUrl
  if (!url) return ''
  const id = extractYouTubeId(url)
  const m = id ? peekVideoMeta(id) : null
  if (m?.title) return `[vídeo: ${m.title}${m.channel ? ` — ${m.channel}` : ''}${m.duration ? ` (${formatTime(m.duration)})` : ''}]`
  return `[vídeo: ${url}]`
}

export async function analyzeSection(node: RoadmapNode): Promise<AIAnalysis> {
  const exercisesList = node.exercises
    .map(
      (e, i) =>
        `${i + 1}. ${e.name} ${e.completed ? '(concluído ✓)' : '(pendente)'} ${videoContext(e)}`,
    )
    .join('\n')

  const prompt = `
Você é um professor de canto experiente e encorajador. Analise a seguinte seção de prática de canto e dê feedback personalizado:

Seção: ${node.title}
Tempo sugerido: ${node.time}
Exercícios:
${exercisesList}

Por favor, forneça:
1. Uma análise breve da seção (2-3 frases)
2. 2-3 sugestões práticas de melhoria

Responda em português brasileiro, de forma encorajadora e prática. Formate as sugestões como itens de lista.
`

  const result = await model.generateContent(prompt)
  const text = result.response.text()

  // Separa feedback das sugestões por regex
  const parts = text.split(/sugest[õo]es?[:\s]*/i)
  const feedback = (parts[0] ?? text).trim()
  const suggestionsRaw = parts[1] ?? ''
  const suggestions = suggestionsRaw
    .split(/\n[-•*\d.]+\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)

  return {
    feedback,
    suggestions: suggestions.length > 0 ? suggestions : ['Continue praticando regularmente!'],
    timestamp: Date.now(),
  }
}

/**
 * Classifica os vídeos de uma playlist nas etapas da rotina (uma única chamada).
 *
 * Mesma regra de `analyzeSection`: o caller verifica `aiUsageStore.canCall` e
 * chama `recordCall()` antes. A resposta é crua: validar com `normalizeGroups`.
 */
export async function classifyPlaylist(
  videos: PlaylistVideo[],
  stages: { id: string; title: string; examples: string[] }[],
  opts: { group: boolean; rename: boolean },
): Promise<RawGroup[]> {
  const schema = Schema.object({
    properties: {
      groups: Schema.array({
        items: Schema.object({
          properties: {
            stageId: Schema.enumString({ enum: stages.map(s => s.id) }),
            name: Schema.string(),
            items: Schema.array({
              items: Schema.object({
                properties: {
                  videoId: Schema.string(),
                  role: Schema.enumString({ enum: ['video', 'reference'] }),
                },
              }),
            }),
          },
        }),
      }),
    },
  })
  const jsonModel = getGenerativeModel(ai, {
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  })

  const prompt = `
Você é um professor de canto organizando uma rotina diária de prática vocal.
Distribua cada vídeo de uma playlist do YouTube na etapa mais adequada.

Etapas (id: título — exercícios atuais como exemplo):
${stages.map(s => `- ${s.id}: ${s.title}${s.examples.length ? ` — ${s.examples.join('; ')}` : ''}`).join('\n')}

Regras:
- Use exatamente os videoId fornecidos; cada vídeo aparece em um único grupo.
- Músicas, karaokês, playbacks e partituras vão para a etapa de aplicação na música.
${opts.group
    ? '- Agrupe versões da mesma música num só grupo: o karaokê/playback tem role "video"; original e demais versões têm role "reference". Os outros vídeos ficam sozinhos com role "video".'
    : '- Não agrupe: cada grupo tem exatamente um vídeo, com role "video".'}
${opts.rename
    ? '- "name": nome curto e claro em português para o exercício (ex.: "Palpite – Vanessa Rangel", "Respiração diafragmática guiada").'
    : '- "name": repita o título do primeiro vídeo do grupo.'}

Vídeos (videoId | duração em s | canal | título):
${videos.map(v => `${v.videoId} | ${v.duration} | ${v.channel} | ${v.title}`).join('\n')}
`

  const result = await jsonModel.generateContent(prompt)
  const parsed = JSON.parse(result.response.text()) as { groups?: RawGroup[] }
  return Array.isArray(parsed.groups) ? parsed.groups : []
}

/**
 * Escolhe as sugestões do dia por etapa entre vídeos reais dos canais curados (uma chamada por dia).
 * Mesma regra: o caller verifica `aiUsageStore.canCall` e chama `recordCall()` antes.
 * A resposta é crua: validar com `sanitizeDaily`.
 */
export async function pickDailyVideos(
  candidates: CandidateVideo[],
  stages: { id: string; title: string; channelIds: string[] }[],
  perStage = 3,
): Promise<unknown> {
  const schema = Schema.object({
    properties: {
      sections: Schema.array({
        items: Schema.object({
          properties: {
            stageId: Schema.enumString({ enum: stages.map(s => s.id) }),
            videos: Schema.array({
              items: Schema.object({ properties: { videoId: Schema.string(), reason: Schema.string() } }),
            }),
          },
        }),
      }),
    },
  })
  const jsonModel = getGenerativeModel(ai, {
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
  })
  const prompt = `
Você é um professor de canto escolhendo vídeos do YouTube para a prática de hoje.
Para cada etapa, escolha até ${perStage} vídeo(s) variados e úteis (prefira exercícios práticos a vlogs ou anúncios).
Use só vídeos dos canais associados àquela etapa, exatamente os videoId fornecidos, e não repita um vídeo em duas etapas.
"reason": uma frase curta em português dizendo por que vale praticar com ele hoje.

Etapas (id: título — canais):
${stages.map(s => `- ${s.id}: ${s.title} — ${s.channelIds.join(', ')}`).join('\n')}

Vídeos (videoId | canalId | duração em s | canal | título):
${candidates.map(v => `${v.videoId} | ${v.channelId} | ${v.duration} | ${v.channel} | ${v.title}`).join('\n')}
`
  const result = await jsonModel.generateContent(prompt)
  return JSON.parse(result.response.text())
}
