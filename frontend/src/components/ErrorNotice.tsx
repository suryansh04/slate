import { TimerIcon } from '@phosphor-icons/react/dist/csr/Timer'
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle'
import { WifiSlashIcon } from '@phosphor-icons/react/dist/csr/WifiSlash'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { ApiRequestError } from '../lib/api'
import { EASE_OUT_EXPO } from '../lib/motion'

function ErrorIcon({ code }: { code: string }) {
  if (code === 'rate_limited' || code === 'timeout') return <TimerIcon size={18} />
  if (code === 'network_error') return <WifiSlashIcon size={18} />
  return <WarningCircleIcon size={18} />
}

/** Seconds left until the error's Retry-After time; 0 when there is none. */
function useRetryCountdown(error: ApiRequestError): number {
  const [now, setNow] = useState(() => Date.now())
  const retryAt = error.retryAfterSeconds ? error.occurredAt + error.retryAfterSeconds * 1000 : 0

  useEffect(() => {
    if (!retryAt) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= retryAt) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [retryAt])

  return Math.max(0, Math.ceil((retryAt - now) / 1000))
}

interface ErrorNoticeProps {
  error: ApiRequestError
  onDismiss: () => void
  onRetry?: () => void
}

export function ErrorNotice({ error, onDismiss, onRetry }: ErrorNoticeProps) {
  const secondsLeft = useRetryCountdown(error)

  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
      className="flex flex-col gap-4 rounded-[1.25rem] border border-ember/25 bg-ember/6 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex flex-1 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ember/15 text-ember">
          <ErrorIcon code={error.code} />
        </span>
        <div className="pt-1.5">
          <p className="text-sm text-ink">{error.message}</p>
          {secondsLeft > 0 && (
            <p className="mt-1 font-mono text-xs text-white/50 tabular-nums">Try again in {secondsLeft}s</p>
          )}
        </div>
      </div>
      <div className="flex gap-2 sm:shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={secondsLeft > 0}
            className="h-10 flex-1 rounded-full bg-ink px-5 text-sm font-medium text-black transition-opacity duration-300 hover:opacity-90 disabled:opacity-30 sm:flex-none"
          >
            Try Again
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="h-10 flex-1 rounded-full border border-white/15 px-5 text-sm text-white/70 transition-colors duration-300 hover:bg-white/6 hover:text-white sm:flex-none"
        >
          Dismiss
        </button>
      </div>
    </motion.div>
  )
}
