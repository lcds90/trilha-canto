import { gsap } from 'gsap'
import { reducedMotion } from '@/composables/useCardStagger'

/** Ganchos de `<Transition :css="false">` das listas (GSAP); sem animação com movimento reduzido. */
type Done = () => void

function run(el: Element, done: Done, tween: () => void) {
  if (reducedMotion()) return done()
  gsap.killTweensOf(el)
  tween()
}

/** Card que sai da lista (excluir, arquivar, tirar dos salvos) some e fecha o vão, puxando os de baixo. */
export function leaveCard(el: Element, done: Done) {
  // a cascata não pode pegar este card: mataria o tween e ele ficaria preso na tela
  ;(el as HTMLElement).dataset.leaving = 'true'
  run(el, done, () => gsap.timeline({ onComplete: done })
    .to(el, { opacity: 0, scale: 0.96, duration: 0.16, ease: 'power2.in' })
    // -8px: o vão da grade some junto com o card
    .to(el, { height: 0, paddingTop: 0, paddingBottom: 0, borderTopWidth: 0, borderBottomWidth: 0, marginBottom: -8, overflow: 'hidden', duration: 0.18, ease: 'power2.inOut' }))
}

/** Card que entra sozinho (duplicar, novo, desfazer). */
export function popCard(el: Element, done: Done) {
  run(el, done, () => gsap.fromTo(el, { opacity: 0, scale: 0.9, y: -10 }, { opacity: 1, scale: 1, y: 0, duration: 0.35, ease: 'back.out(1.6)', clearProps: 'opacity,transform', onComplete: done }))
}

/** Confirma a ação no próprio card (editar, arquivar, desarquivar). */
export function pulse(el: Element | null | undefined) {
  if (!el || reducedMotion()) return
  gsap.fromTo(el, { scale: 0.95 }, { scale: 1, duration: 0.35, ease: 'back.out(2)', clearProps: 'transform' })
}

const closed = { height: 0, opacity: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, overflow: 'hidden' }
export function collapseEnter(el: Element, done: Done) {
  run(el, done, () => gsap.from(el, { ...closed, duration: 0.25, ease: 'power3.out', clearProps: 'all', onComplete: done }))
}
export function collapseLeave(el: Element, done: Done) {
  run(el, done, () => gsap.to(el, { ...closed, duration: 0.2, ease: 'power3.in', onComplete: done }))
}

export function fadeEnter(el: Element, done: Done) {
  run(el, done, () => gsap.fromTo(el, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.25, ease: 'power3.out', clearProps: 'opacity,transform', onComplete: done }))
}
export function fadeLeave(el: Element, done: Done) {
  run(el, done, () => gsap.to(el, { opacity: 0, duration: 0.2, onComplete: done }))
}
