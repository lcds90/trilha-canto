const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Mantém o Tab dentro de um diálogo: do último elemento volta ao primeiro (e Shift+Tab o inverso).
 * Chamado de dentro do keydown do próprio diálogo, que já intercepta as teclas antes dos atalhos globais.
 */
export function trapTab(e: KeyboardEvent, root: HTMLElement | null): void {
  if (e.key !== 'Tab' || !root) return
  const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0)
  if (!items.length) { e.preventDefault(); root.focus?.(); return }
  const first = items[0]!
  const last = items[items.length - 1]!
  const active = document.activeElement
  if (!active || !root.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return }
  if (e.shiftKey && active === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus() }
}
