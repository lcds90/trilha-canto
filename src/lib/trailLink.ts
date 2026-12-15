import { appBlock, withAppBlock } from '@/lib/training'

/** Endereço que abre o app direto numa trilha (vai na descrição do evento da agenda). */
export function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href
}

// Na raiz do app, para abrir em qualquer hospedagem sem regra de redirecionamento
export function trailLink(base: string, trailId: string): string {
  return `${base}?trilha=${encodeURIComponent(trailId)}`
}

/** Descrição do evento com o link da trilha, preservando o que a pessoa escreveu. */
export function linkBlock(trailName: string, trailId: string, current?: string): string {
  return withAppBlock(current, appBlock({ trailName, link: trailLink(appUrl(), trailId) }))
}

// Trilha pedida pelo link, até as trilhas carregarem. Só em memória: o login é por popup, a página não recarrega
let linked: string | null = null
export function setLinkedTrail(id: string): void {
  linked = id
}
export const peekLinkedTrail = (): string | null => linked
export function takeLinkedTrail(): string | null {
  const id = linked
  linked = null
  return id
}
