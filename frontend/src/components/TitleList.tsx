import { CheckIcon } from '@phosphor-icons/react/dist/csr/Check'
import { CopyIcon } from '@phosphor-icons/react/dist/csr/Copy'
import { motion } from 'motion/react'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard'
import { EASE_OUT_EXPO, staggerContainer } from '../lib/motion'
import { TITLE_SAFE_LENGTH } from '../lib/options'

const rowVariants = {
  hidden: { opacity: 0, x: -10 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.5, ease: EASE_OUT_EXPO } },
}

/** Each title is one large target: tap or click anywhere on the row to copy it. */
export function TitleList({ titles }: { titles: string[] }) {
  const { copy, stateOf, lastResult } = useCopyToClipboard()

  return (
    <>
      <motion.ol variants={staggerContainer(0.045, 0.1)} initial="hidden" animate="visible" className="-mx-2">
        {titles.map((title, index) => {
          const isTooLong = title.length > TITLE_SAFE_LENGTH
          const copyState = stateOf(String(index))
          return (
            <motion.li key={`${index}-${title}`} variants={rowVariants}>
              <button
                type="button"
                onClick={() => copy(title, String(index))}
                className="group flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors duration-200 hover:bg-white/4 active:bg-white/6"
              >
                <span className="w-5 shrink-0 pt-0.5 font-mono text-xs text-ink/30 tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] leading-snug text-pretty text-ink">{title}</span>
                  <span
                    className={`mt-1 block font-mono text-[0.6875rem] tabular-nums ${isTooLong ? 'text-ember' : 'text-ink/30'}`}
                  >
                    {title.length}/{TITLE_SAFE_LENGTH}
                    {isTooLong && ' · may be cut off on YouTube'}
                  </span>
                </span>
                {/* With a mouse the hint shows on hover or focus; on touch screens it always shows. */}
                <span
                  className={`flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs transition-[opacity,color] duration-200 ${
                    copyState !== 'idle'
                      ? 'text-ember'
                      : 'text-ink/50 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-visible:opacity-100'
                  }`}
                >
                  {copyState === 'copied' ? <CheckIcon size={14} weight="bold" /> : <CopyIcon size={14} />}
                  {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy'}
                </span>
              </button>
            </motion.li>
          )
        })}
      </motion.ol>
      <span role="status" className="sr-only">
        {lastResult ? `Title ${Number(lastResult.key) + 1} ${lastResult.ok ? 'copied' : 'could not be copied'}` : ''}
      </span>
    </>
  )
}
