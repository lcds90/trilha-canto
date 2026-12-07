import type { Directive } from 'vue'

/**
 * `v-tooltip="'texto'"` — substitui o `title` nativo por um tooltip no tema do app.
 * Um único elemento flutuante (fixed, no <body>) é compartilhado por todos: aparece no
 * hover (com atraso curto, só em dispositivos com mouse) e no foco de teclado, e se
 * reposiciona para não sair da tela. O texto também vira `aria-description` para leitores
 * de tela, já que o `title` deixa de existir.
 */

type TipEl = HTMLElement & { __tip?: { text: string; cleanup: () => void } }

const SHOW_DELAY = 300
const GAP = 8
const MARGIN = 6

let tipNode: HTMLDivElement | null = null
let showTimer: ReturnType<typeof setTimeout> | undefined
let current: TipEl | null = null

function ensureNode(): HTMLDivElement {
  if (tipNode) return tipNode
  const n = document.createElement('div')
  n.className = 'app-tooltip'
  n.setAttribute('role', 'tooltip')
  n.setAttribute('aria-hidden', 'true')
  document.body.appendChild(n)
  tipNode = n
  return n
}

function position(el: HTMLElement, n: HTMLElement) {
  const r = el.getBoundingClientRect()
  const t = n.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  let top = r.bottom + GAP
  if (top + t.height > vh - MARGIN) top = r.top - GAP - t.height
  let left = r.left + r.width / 2 - t.width / 2
  left = Math.max(MARGIN, Math.min(left, vw - t.width - MARGIN))
  top = Math.max(MARGIN, top)
  n.style.top = `${top}px`
  n.style.left = `${left}px`
}

function show(el: TipEl) {
  const text = el.__tip?.text
  if (!text) return
  const n = ensureNode()
  current = el
  n.textContent = text
  n.classList.remove('on')
  n.style.top = '0px'
  n.style.left = '0px'
  position(el, n)
  n.classList.add('on')
}

function hide(el?: TipEl) {
  clearTimeout(showTimer)
  if (el && current !== el) return
  current = null
  tipNode?.classList.remove('on')
}

function bind(el: TipEl, text: string) {
  const canHover = () => window.matchMedia('(hover: hover)').matches
  const onEnter = () => {
    if (!canHover()) return
    clearTimeout(showTimer)
    showTimer = setTimeout(() => show(el), SHOW_DELAY)
  }
  const onLeave = () => hide(el)
  const onFocus = () => {
    if (el.matches(':focus-visible')) show(el)
  }
  el.addEventListener('mouseenter', onEnter)
  el.addEventListener('mouseleave', onLeave)
  el.addEventListener('focus', onFocus)
  el.addEventListener('blur', onLeave)
  el.addEventListener('pointerdown', onLeave)
  el.__tip = {
    text,
    cleanup: () => {
      el.removeEventListener('mouseenter', onEnter)
      el.removeEventListener('mouseleave', onLeave)
      el.removeEventListener('focus', onFocus)
      el.removeEventListener('blur', onLeave)
      el.removeEventListener('pointerdown', onLeave)
      hide(el)
    },
  }
}

function setText(el: TipEl, value: unknown) {
  const text = value == null || value === false ? '' : String(value)
  if (el.__tip) el.__tip.text = text
  if (text && !el.hasAttribute('aria-label')) el.setAttribute('aria-description', text)
  else el.removeAttribute('aria-description')
  if (current === el) {
    if (text) show(el)
    else hide(el)
  }
}

export const vTooltip: Directive<TipEl, unknown> = {
  mounted(el, { value }) {
    bind(el, '')
    setText(el, value)
  },
  updated(el, { value, oldValue }) {
    if (value !== oldValue) setText(el, value)
  },
  beforeUnmount(el) {
    el.__tip?.cleanup()
    delete el.__tip
  },
}

declare module 'vue' {
  interface GlobalDirectives {
    vTooltip: typeof vTooltip
  }
}
