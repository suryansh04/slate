// One requestAnimationFrame loop drives every scroll effect on the page. Lenis smooths the wheel
// first, then sections read their own progress and write styles straight to the DOM, so scrolling
// never re-renders React. Pattern from the Scrolltide AI Studio skill (patterns/engine.md, MIT).
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const lerp = (from: number, to: number, t: number) => from + (to - from) * t

type FrameCallback = (time: number) => void

const subscribers = new Set<FrameCallback>()
let lenis: Lenis | null = null

/** Starts the loop once, at app start. Returns a stop function. */
export function startScroll(): () => void {
  // Smoothing is the only change to how the page scrolls, and reduced motion turns it off.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!reduceMotion) lenis = new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9, autoRaf: false })

  let frame = 0
  const loop = (time: number) => {
    lenis?.raf(time)
    subscribers.forEach((callback) => callback(time))
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)
  return () => {
    cancelAnimationFrame(frame)
    lenis?.destroy()
    lenis = null
  }
}

/** Glides to an element or a y position; jumps when smoothing is off. */
export function scrollToTarget(target: string | number) {
  // Resolve a selector to a page position here: Lenis measured it a few pixels short.
  const element = typeof target === 'string' ? document.querySelector(target) : null
  const top = element
    ? element.getBoundingClientRect().top + window.scrollY
    : typeof target === 'number'
      ? target
      : null
  if (top === null) return
  if (lenis) lenis.scrollTo(top, { duration: 1.4 })
  else window.scrollTo({ top })
}

/** Dialogs pause the smoothed page scroll while they are open, so the page behind stays still. */
export function setPageScrollLocked(locked: boolean) {
  if (locked) lenis?.stop()
  else lenis?.start()
}

export function onFrame(callback: FrameCallback): () => void {
  subscribers.add(callback)
  return () => subscribers.delete(callback)
}

/** Progress of an ordinary section scrolling out of the top: 0 at rest, 1 when it has fully left. */
export function exitProgress(section: HTMLElement): number {
  const rect = section.getBoundingClientRect()
  return clamp(-rect.top / Math.max(1, rect.height))
}

/**
 * Calls render(p) for one section, only while it is on screen and only when its progress moved.
 * This guard keeps a long page cheap.
 */
export function drive(
  section: HTMLElement,
  render: (progress: number) => void,
  measure: (section: HTMLElement) => number,
): () => void {
  let last = -1
  return onFrame(() => {
    const rect = section.getBoundingClientRect()
    if (rect.bottom < 0 || rect.top > window.innerHeight) return
    const progress = measure(section)
    if (Math.abs(progress - last) < 0.00005) return
    last = progress
    render(progress)
  })
}
