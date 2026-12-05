import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from 'firebase/ai'
import firebaseApp from './firebase'
import type { AIAnalysis, RoadmapNode } from '@/types'
import type { PlaylistVideo, RawGroup } from '@/lib/playlistImport'

// Inicializa o serviço de IA do Firebase
export const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() })

// Modelo Gemini (melhor para multimodalidade: vídeo/áudio)
export const model = getGenerativeModel(ai, { model: 'gemini-2.5-flash' })

/**
 * Analisa uma seção da rotina de canto usando IA generativa.
 *
 * IMPORTANTE: A verificação de rate limiting NÃO é feita aqui.
 * O componente/caller deve verificar `aiUsageStore.canCall` e chamar
 * `aiUsageStore.recordCall()` ANTES de chamar esta função.
 *
 * Isso evita dependência circular entre ai.ts e stores/aiUsage.ts.
 */
export async function analyzeSection(node: RoadmapNode): Promise<AIAnalysis> {
  const exercisesList = node.exercises
    .map(
      (e, i) =>
        `${i + 1}. ${e.name} ${e.completed ? '(concluído ✓)' : '(pendente)'} ${e.videoUrl ? `[vídeo: ${e.videoUrl}]` : ''}`,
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
    model: 'gemini-2.5-flash',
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
