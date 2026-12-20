import { ClockCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ClockCounterClockwise'
import { motion } from 'motion/react'
import { useEffect, useRef, type MouseEvent } from 'react'
import { EASE_OUT_EXPO } from '../lib/motion'
import { onFrame, scrollToTarget } from '../lib/scroll'

interface NavProps {
  historyCount: number
  onOpenHistory: () => void
}

/** The Slate wordmark: the name in the display serif, with the accent color as its full stop. */
function Wordmark() {
  return (
    <span className="flex items-baseline font-serif text-[1.6rem] leading-none tracking-[-0.01em] text-ink">
      Slate
      <span className="ml-0.5 inline-block size-[0.3rem] rounded-full bg-ember" aria-hidden="true" />
    </span>
  )
}

function handleTopClick(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  scrollToTarget(0)
}

/** Below this, the nav always shows; above it, it hides while the user scrolls down. */
const NAV_HIDE_AFTER_PX = 160
const NAV_SCROLL_DELTA_PX = 6

export function Nav({ historyCount, onOpenHistory }: NavProps) {
  const navRef = useRef<HTMLElement>(null)

  // The nav leaves while the user reads down the page and returns on the first scroll up, so it never
  // covers content.
  useEffect(() => {
    let lastY = window.scrollY
    let isHidden = false
    return onFrame(() => {
      const y = window.scrollY
      const delta = y - lastY
      if (Math.abs(delta) < NAV_SCROLL_DELTA_PX) return
      lastY = y
      const shouldHide = delta > 0 && y > NAV_HIDE_AFTER_PX && !navRef.current?.contains(document.activeElement)
      if (shouldHide === isHidden) return
      isHidden = shouldHide
      navRef.current?.setAttribute('data-hidden', String(shouldHide))
    })
  }, [])

  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 1, ease: EASE_OUT_EXPO, delay: 0.3 }}
      className="fixed inset-x-0 top-0 z-40 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-5"
    >
      <nav
        ref={navRef}
        aria-label="Main"
        data-hidden="false"
        // Keyboard users can Tab into a hidden nav; show it, so focus never lands on something invisible.
        onFocus={() => navRef.current?.setAttribute('data-hidden', 'false')}
        className="flex w-full max-w-md items-center justify-between gap-2 rounded-full border border-line bg-black/50 py-1.5 pr-1.5 pl-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl backdrop-saturate-150 transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] data-[hidden=true]:pointer-events-none data-[hidden=true]:-translate-y-[140%] data-[hidden=true]:opacity-0"
      >
        <a href="#top" onClick={handleTopClick} className="rounded-full" aria-label="Slate, back to top">
          <Wordmark />
        </a>

        <button
          type="button"
          onClick={onOpenHistory}
          className="flex h-10 items-center gap-2 rounded-full bg-white/6 px-4 text-sm text-ink/80 transition-colors duration-200 hover:bg-white/12 hover:text-ink"
        >
          <ClockCounterClockwiseIcon size={17} />
          History
          {historyCount > 0 && (
            <span className="grid min-w-5 place-items-center rounded-full bg-ink px-1.5 font-mono text-[0.65rem] font-medium text-black tabular-nums">
              {historyCount}
            </span>
          )}
        </button>
      </nav>
    </motion.header>
  )
}
