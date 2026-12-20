import { ArrowUpRightIcon } from '@phosphor-icons/react/dist/csr/ArrowUpRight'
import { AnimatePresence, motion } from 'motion/react'
import type { HistoryEntry } from '../hooks/useHistory'
import { TWEEN_MICRO } from '../lib/motion'
import { EXAMPLE_IDEAS } from '../lib/options'

type ExampleIdea = (typeof EXAMPLE_IDEAS)[number]

interface IdeaStartersProps {
  lastEntry: HistoryEntry | null
  /** Set while a run is in progress and its dialog is closed; the chip then leads back to that run. */
  inProgressTopic: string | null
  onPick: (idea: ExampleIdea) => void
  onReopen: () => void
}

/** Example ideas to start from, and a way back to the last result after the dialog closes. */
export function IdeaStarters({ lastEntry, inProgressTopic, onPick, onReopen }: IdeaStartersProps) {
  const chipTopic = inProgressTopic ?? lastEntry?.request.topic
  return (
    <div className="mx-auto mt-5 max-w-2xl">
      <AnimatePresence>
        {chipTopic && (
          <motion.div
            initial={{ opacity: 0, y: -6, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -6, height: 0 }}
            transition={TWEEN_MICRO}
            className="flex justify-center"
          >
            <button
              type="button"
              onClick={onReopen}
              className="group mb-4 flex max-w-full items-center gap-2 rounded-full border border-line bg-white/3 py-2 pr-3 pl-4 text-[0.8125rem] text-ink/70 transition-colors duration-200 hover:border-line-strong hover:text-ink"
            >
              {inProgressTopic ? (
                <span className="flex shrink-0 items-center gap-2 text-ember">
                  <span className="size-1.5 animate-pulse rounded-full bg-ember" aria-hidden="true" />
                  In progress
                </span>
              ) : (
                <span className="shrink-0 text-ink/40">Last result</span>
              )}
              <span className="truncate font-serif text-[0.95rem] italic">“{chipTopic}”</span>
              <ArrowUpRightIcon
                size={14}
                className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-3">
        <span className="hidden shrink-0 mono-label text-ink/35 sm:block">Try</span>
        <ul className="-mx-5 scrollbar-none flex flex-1 gap-2 overflow-x-auto fade-x px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:[mask-image:none] sm:px-0">
          {EXAMPLE_IDEAS.map((idea) => (
            <li key={idea.label} className="shrink-0">
              <button
                type="button"
                onClick={() => onPick(idea)}
                className="h-9 rounded-full px-3.5 text-[0.8125rem] whitespace-nowrap text-ink/55 ring-1 ring-line transition-[color,background-color,box-shadow] duration-200 ring-inset hover:bg-white/4 hover:text-ink hover:ring-line-strong"
              >
                {idea.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
