/** Telas que pertencem à aba Foco: é onde a barra e os atalhos ← → e I existem. */
export function isFocusArea(name: unknown): boolean {
  return name === 'foco' || name === 'afinador' || name === 'metronomo'
}

/** Atalho de uma tecla não vale digitando, com modificador, no modo Teclado ou durante edição. */
export function shortcutBlocked(e: KeyboardEvent, ctx: { captured: boolean; editing: boolean }): boolean {
  if (ctx.captured || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return true
  const t = e.target as HTMLElement
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return true
  // Edição da rotina/card aberta: não sai da tela no meio da edição
  return ctx.editing
}
