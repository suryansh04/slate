import { CheckCircleIcon } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle'
import { XIcon } from '@phosphor-icons/react/dist/csr/X'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useEffectEvent } from 'react'
import { SPRING_PANEL } from '../lib/motion'

const AUTO_HIDE_MS = 8000

/** What finished while the results dialog was closed. */
export interface ResultNotice {
  kind: 'ready' | 'failed'
  topic: string
}

interface ReadyToastProps {
  notice: ResultNotice | null
  onOpen: () => void
  onDismiss: () => void
}

const COPY = {
  ready: { message: 'Your release kit is ready', action: 'Open' },
  failed: { message: 'Slate could not make your kit', action: 'See why' },
}

/**
 * Tells the user that a run finished, or failed, while the dialog was closed, instead of pulling them
 * back into it (NN/g: after a long wait, let users reorient on their own terms).
 */
export function ReadyToast({ notice, onOpen, onDismiss }: ReadyToastProps) {
  const dismiss = useEffectEvent(onDismiss)
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(dismiss, AUTO_HIDE_MS)
    return () => window.clearTimeout(timer)
  }, [notice])

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[55] flex justify-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
      aria-live="polite"
    >
      <AnimatePresence>
        {notice && (
          <motion.div
            key={`${notice.kind}-${notice.topic}`}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={SPRING_PANEL}
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full border border-line-strong bg-surface-2 py-2 pr-2 pl-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_60px_-10px_rgba(0,0,0,0.8)]"
          >
            {notice.kind === 'ready' ? (
              <CheckCircleIcon size={20} weight="fill" className="shrink-0 text-ember" />
            ) : (
              <WarningCircleIcon size={20} weight="fill" className="shrink-0 text-ember" />
            )}
            <p className="min-w-0 flex-1 truncate text-sm text-ink/80">
              {COPY[notice.kind].message}
              <span className="text-ink/40"> · “{notice.topic}”</span>
            </p>
            <button
              type="button"
              onClick={onOpen}
              className="h-9 shrink-0 rounded-full bg-ink px-4 text-sm font-medium text-black transition-opacity duration-200 hover:opacity-90"
            >
              {COPY[notice.kind].action}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss"
              className="grid size-9 shrink-0 place-items-center rounded-full text-ink/50 transition-colors duration-200 hover:bg-white/6 hover:text-ink"
            >
              <XIcon size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
