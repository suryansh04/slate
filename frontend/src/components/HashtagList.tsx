import { motion } from 'motion/react'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard'
import { EASE_OUT_EXPO, staggerContainer } from '../lib/motion'

/** YouTube shows the first 3 hashtags above the video title. */
const FEATURED_COUNT = 3

const tagVariants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: EASE_OUT_EXPO } },
}

export function HashtagList({ hashtags }: { hashtags: string[] }) {
  const { copy, stateOf, lastResult } = useCopyToClipboard()

  return (
    <div>
      <motion.ul
        variants={staggerContainer(0.03, 0.1)}
        initial="hidden"
        animate="visible"
        className="flex flex-wrap gap-2"
      >
        {hashtags.map((tag, index) => {
          const isFeatured = index < FEATURED_COUNT
          const isCopied = stateOf(tag) === 'copied'
          return (
            <motion.li key={tag} variants={tagVariants}>
              <button
                type="button"
                onClick={() => copy(tag, tag)}
                aria-label={`Copy ${tag}`}
                className={`h-9 rounded-full border px-3.5 font-mono text-[0.8125rem] transition-colors duration-300 ${
                  isCopied
                    ? 'border-ember bg-ember text-black'
                    : isFeatured
                      ? 'border-ember/40 bg-ember/8 text-ember hover:bg-ember/16'
                      : 'border-white/10 text-white/70 hover:border-white/25 hover:bg-white/6 hover:text-white'
                }`}
              >
                {tag}
              </button>
            </motion.li>
          )
        })}
      </motion.ul>
      <p className="mt-4 flex items-center gap-2 text-xs text-white/40">
        <span className="size-1.5 rounded-full bg-ember" aria-hidden="true" />
        The first 3 show above your video title. Tap a tag to copy it.
      </p>
      <span role="status" className="sr-only">
        {lastResult ? `${lastResult.key} ${lastResult.ok ? 'copied' : 'could not be copied'}` : ''}
      </span>
    </div>
  )
}
