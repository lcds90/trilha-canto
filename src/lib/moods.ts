/** Humor da sessão, de 1 (difícil) a 5 (ótimo); o rótulo é o texto visível ao lado do rosto. */
export const MOOD_LABELS = ['difícil', 'cansativo', 'normal', 'bom', 'ótimo'] as const

export function moodLabel(v: number | null | undefined): string {
  return v && v >= 1 && v <= 5 ? MOOD_LABELS[v - 1]! : ''
}

/**
 * Cor do humor: uma escala de dados (não um estado de interface), derivada dos tokens do tema.
 * Das pontas ao centro: difícil = rosa, ótimo = verde, normal = neutro; os intermediários são misturas.
 */
const MOOD_COLORS = [
  'var(--danger)',
  'color-mix(in srgb, var(--danger) 55%, var(--text-muted))',
  'var(--text-soft)',
  'color-mix(in srgb, var(--ok-ink) 55%, var(--text-muted))',
  'var(--ok-ink)',
] as const

export function moodColor(v: number | null | undefined): string {
  return v && v >= 1 && v <= 5 ? MOOD_COLORS[v - 1]! : 'var(--text-muted)'
}
