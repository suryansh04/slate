import { useEffect, useEffectEvent, type RefObject } from 'react'
import { setPageScrollLocked } from '../lib/scroll'

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'

/**
 * Shared behavior for dialogs and drawers (WAI-ARIA dialog pattern):
 * Esc closes, Tab stays inside, page scroll is locked, and focus returns to the opener on close.
 */
export function useModal(containerRef: RefObject<HTMLElement | null>, isOpen: boolean, onClose: () => void) {
  // A new onClose from the parent must not re-run the effect: that would restore and re-lock scroll
  // and move focus while the dialog is still open.
  const close = useEffectEvent(onClose)

  useEffect(() => {
    if (!isOpen) return
    const opener = document.activeElement as HTMLElement | null

    // Wait for the panel to mount before moving focus into it.
    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current
      const preferred = container?.querySelector<HTMLElement>('[data-autofocus]')
      ;(preferred ?? container)?.focus()
    }, 30)

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        return
      }
      const container = containerRef.current
      if (event.key !== 'Tab' || !container) return
      const focusable = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      // The panel itself takes the first focus, and it is not in the list: treat it, or anything
      // outside, as "at the edge", so Tab and Shift+Tab both wrap inside the dialog.
      const isAtEdge = active === container || !container.contains(active)
      if (event.shiftKey && (active === first || isAtEdge)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || isAtEdge)) {
        event.preventDefault()
        first.focus()
      }
    }

    // Keep the scrollbar width as padding so the page does not jump when scroll locks.
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    document.body.style.paddingRight = `${scrollbarWidth}px`
    setPageScrollLocked(true)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
      document.body.style.paddingRight = ''
      setPageScrollLocked(false)
      opener?.focus({ preventScroll: true })
    }
  }, [isOpen, containerRef])
}
