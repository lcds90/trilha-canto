export type MotionLevel = 'full' | 'minimal' | 'paused'

/** Nível de animação do login: aba oculta pausa; reduced-motion fica só com fades. */
export function motionLevel(reduced: boolean, hidden: boolean): MotionLevel {
  if (hidden) return 'paused'
  return reduced ? 'minimal' : 'full'
}
