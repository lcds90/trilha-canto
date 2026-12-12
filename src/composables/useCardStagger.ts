import { onMounted, onUnmounted, watch, type Ref } from 'vue'
import { gsap } from 'gsap'

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Entrada em cascata dos `[data-card]` de uma lista: ao montar (troca Rotina/Acervo) e
 * sempre que `key` muda (filtro, resultados, salvar, adicionar).
 */
export function useCardStagger(root: Ref<HTMLElement | null>, key: () => string) {
  let cards: Element[] = []
  function play() {
    if (!root.value || reducedMotion()) return
    cards = [...root.value.querySelectorAll('[data-card]:not([data-leaving])')]
    if (!cards.length) return
    gsap.killTweensOf(cards)
    // clearProps: transform parado criaria camada própria e cortaria os tooltips
    gsap.fromTo(cards, { opacity: 0, y: 12 }, {
      opacity: 1, y: 0, duration: 0.28, ease: 'power3.out',
      stagger: { amount: Math.min(0.045 * cards.length, 0.3) }, clearProps: 'opacity,transform',
    })
  }
  onMounted(play)
  watch(key, play, { flush: 'post' })
  onUnmounted(() => { if (cards.length) gsap.killTweensOf(cards) })
}
