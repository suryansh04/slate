import type { Transition, Variants } from 'motion/react'

/** One easing curve for tweens: fast start, long soft landing (ease-out). */
export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const

/** Small UI changes (pills, toggles). Short, no visible bounce. */
export const SPRING_SNAPPY: Transition = { type: 'spring', stiffness: 380, damping: 30, mass: 0.9 }

/** Panels and dialogs. Adapted from Watermelon UI dialog-stack (MIT). */
export const SPRING_PANEL: Transition = { type: 'spring', stiffness: 300, damping: 30, mass: 0.9 }

/** Micro feedback such as hover and copy states; under 250 ms. */
export const TWEEN_MICRO: Transition = { duration: 0.22, ease: EASE_OUT_EXPO }

export const staggerContainer = (stagger = 0.08, delay = 0): Variants => ({
  hidden: {},
  visible: { transition: { staggerChildren: stagger, delayChildren: delay } },
})
