// Quiet entrances for elements outside the pinned stage. Mark an element with data-reveal; the first
// time it is seen it gets .is-in and CSS does the rest. Content stays visible without JavaScript,
// because elements are hidden only once index.html puts the "js" class on <html>.
// Pattern from the Scrolltide AI Studio skill (patterns/reveals.md, MIT).

export function watchReveals(root: HTMLElement): () => void {
  if (!('IntersectionObserver' in window)) {
    root.querySelectorAll('[data-reveal]').forEach((element) => element.classList.add('is-in'))
    return () => {}
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        observer.unobserve(entry.target) // once; it never replays on the way back up
      }
    },
    { rootMargin: '0px 0px -10% 0px' },
  )
  root.querySelectorAll('[data-reveal]:not(.is-in)').forEach((element) => observer.observe(element))
  return () => observer.disconnect()
}

/**
 * Sizes a one-line wordmark so it runs exactly edge to edge of its parent, at every width.
 * Measures at a probe size and scales, because font advance widths make vw guesses miss.
 * Pattern from the Scrolltide AI Studio skill (patterns/type.md, MIT).
 */
export function fitText(element: HTMLElement): () => void {
  const parent = element.parentElement
  if (!parent) return () => {}
  const PROBE = 100
  const fit = () => {
    element.style.fontSize = `${PROBE}px`
    const styles = getComputedStyle(parent)
    const available = parent.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight)
    const natural = element.offsetWidth
    if (natural > 0) element.style.fontSize = `${(PROBE * available) / natural}px`
  }
  fit()
  document.fonts?.ready.then(fit) // the web font has different metrics; fit again once it loads
  const observer = new ResizeObserver(fit)
  observer.observe(parent)
  return () => observer.disconnect()
}
