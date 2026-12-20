import { CheckIcon } from '@phosphor-icons/react/dist/csr/Check'
import { CopyIcon } from '@phosphor-icons/react/dist/csr/Copy'
import { WarningIcon } from '@phosphor-icons/react/dist/csr/Warning'
import { AnimatePresence, motion } from 'motion/react'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard'
import { TWEEN_MICRO } from '../lib/motion'

const ICONS = { idle: CopyIcon, copied: CheckIcon, failed: WarningIcon }

interface CopyButtonProps {
  text: string
  /** Visible text; leave out for an icon-only button. */
  label?: string
  /** Accessible name, e.g. "Copy title 3". Required for icon-only buttons. */
  ariaLabel: string
  variant?: 'ghost' | 'primary'
  className?: string
}

export function CopyButton({ text, label, ariaLabel, variant = 'ghost', className = '' }: CopyButtonProps) {
  const { copy, stateOf } = useCopyToClipboard()
  const state = stateOf('button')
  const handleCopy = () => copy(text, 'button')

  const Icon = ICONS[state]
  const styles =
    variant === 'primary'
      ? 'h-10 bg-ember px-4 text-black hover:bg-[#ff9a55] font-medium text-sm'
      : `h-9 px-3 text-[0.8125rem] ${state === 'copied' ? 'text-ember' : 'text-ink/60 hover:bg-white/6 hover:text-ink'}`

  return (
    <motion.button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel}
      whileTap={{ scale: 0.96 }}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full transition-colors duration-200 ${label ? '' : 'w-9 px-0'} ${styles} ${className}`}
    >
      <span className="relative grid size-4 place-items-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={state}
            initial={{ opacity: 0, scale: 0.4, filter: 'blur(2px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.4, filter: 'blur(2px)' }}
            transition={TWEEN_MICRO}
            className="grid place-items-center"
          >
            <Icon size={16} weight={state === 'idle' ? 'regular' : 'bold'} />
          </motion.span>
        </AnimatePresence>
      </span>
      {label && <span>{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}</span>}
      <span role="status" className="sr-only">
        {state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy failed' : ''}
      </span>
    </motion.button>
  )
}
