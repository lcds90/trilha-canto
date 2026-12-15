/** Endereço que abre o app direto numa trilha (vai na descrição do evento da agenda). */
export function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href
}

// Na raiz do app, para abrir em qualquer hospedagem sem regra de redirecionamento
export function trailLink(base: string, trailId: string): string {
  return `${base}?trilha=${encodeURIComponent(trailId)}`
}
