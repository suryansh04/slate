import { ApertureIcon } from '@phosphor-icons/react/dist/csr/Aperture'
import { ArrowRightIcon } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { FilmSlateIcon } from '@phosphor-icons/react/dist/csr/FilmSlate'
import { HeadphonesIcon } from '@phosphor-icons/react/dist/csr/Headphones'
import { LightningIcon } from '@phosphor-icons/react/dist/csr/Lightning'
import { MusicNotesSimpleIcon } from '@phosphor-icons/react/dist/csr/MusicNotesSimple'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { EASE_OUT_EXPO, SPRING_SNAPPY, TWEEN_MICRO } from '../lib/motion'
import { EXAMPLE_IDEAS, KIND_OPTIONS, TONE_OPTIONS, TOPIC_MAX_LENGTH, TOPIC_MIN_LENGTH } from '../lib/options'
import type { ContentKind, Tone } from '../types'
import { SegmentedControl } from './SegmentedControl'

const KIND_ICONS: Record<ContentKind, ReactNode> = {
  song: <MusicNotesSimpleIcon size={15} />,
  film: <FilmSlateIcon size={15} />,
}

const TONE_ICONS: Record<Tone, ReactNode> = {
  cinematic: <ApertureIcon size={15} />,
  viral: <LightningIcon size={15} />,
  lofi: <HeadphonesIcon size={15} />,
}

const PLACEHOLDER_IDEAS = EXAMPLE_IDEAS.map((idea) => `${idea.topic}…`)
const PLACEHOLDER_INTERVAL_MS = 3400
const COUNTER_THRESHOLD = TOPIC_MAX_LENGTH - 60

/** The AI's verdict that the idea is gibberish, with ideas the user can pick instead. */
export interface TopicFeedback {
  message: string
  suggestions: string[]
}

interface ComposerProps {
  topic: string
  kind: ContentKind
  tone: Tone
  isLoading: boolean
  /** Changes on every submit; replays the light sweep across the composer. */
  submitCount: number
  textareaRef: RefObject<HTMLTextAreaElement | null>
  onTopicChange: (topic: string) => void
  onKindChange: (kind: ContentKind) => void
  onToneChange: (tone: Tone) => void
  onSubmit: () => void
  /** Set when the AI flags the idea as gibberish; cleared when the user types. */
  topicFeedback: TopicFeedback | null
  onPickSuggestion: (suggestion: string) => void
}

/**
 * The idea input. Dark glass surface with a light sweep on send
 * (pattern adapted from Watermelon UI ai-input-003 and ai-input-004, MIT).
 */
export function Composer({
  topic,
  kind,
  tone,
  isLoading,
  submitCount,
  textareaRef,
  onTopicChange,
  onKindChange,
  onToneChange,
  onSubmit,
  topicFeedback,
  onPickSuggestion,
}: ComposerProps) {
  const [placeholderIndex, setPlaceholderIndex] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const hintText = showHint ? 'Add a few words about your release, like the mood or the story.' : null
  const hasFeedback = hintText !== null || topicFeedback !== null
  const showPlaceholder = topic.length === 0

  // On a computer the idea box takes focus at once, so the user can just start typing.
  // Phones skip this: the keyboard would cover half the page on load.
  useEffect(() => {
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      textareaRef.current?.focus({ preventScroll: true })
    }
  }, [textareaRef])

  useEffect(() => {
    if (!showPlaceholder) return
    const timer = window.setInterval(
      () => setPlaceholderIndex((index) => (index + 1) % PLACEHOLDER_IDEAS.length),
      PLACEHOLDER_INTERVAL_MS,
    )
    return () => window.clearInterval(timer)
  }, [showPlaceholder])

  // The button stays enabled; a short idea gets an inline hint instead of a dead button.
  const trySubmit = () => {
    if (isLoading) return
    if (topic.trim().length < TOPIC_MIN_LENGTH) {
      setShowHint(true)
      textareaRef.current?.focus()
      return
    }
    setShowHint(false)
    onSubmit()
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    trySubmit()
  }

  // Enter sends, Shift+Enter adds a new line, like most chat inputs.
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      trySubmit()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-2xl" noValidate>
      <div className="group/composer relative overflow-hidden rounded-[1.75rem] border border-line-strong bg-surface-1/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.6),0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-[border-color,box-shadow] duration-300 focus-within:border-white/25 focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_4px_rgba(255,255,255,0.04),0_30px_80px_-30px_rgba(0,0,0,0.9)]">
        {submitCount > 0 && (
          <motion.span
            key={submitCount}
            aria-hidden="true"
            initial={{ y: '120%', opacity: 1 }}
            animate={{ y: '-120%', opacity: 0.9 }}
            transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
            className="pointer-events-none absolute inset-0 -skew-y-6 bg-gradient-to-t from-transparent via-ember/20 to-transparent blur-md"
          />
        )}

        <div className="relative px-5 pt-5 sm:px-6">
          <label htmlFor="topic" className="sr-only">
            Song or film idea
          </label>
          <textarea
            id="topic"
            ref={textareaRef}
            value={topic}
            onChange={(event) => {
              onTopicChange(event.target.value)
              if (showHint) setShowHint(false)
            }}
            onKeyDown={handleKeyDown}
            maxLength={TOPIC_MAX_LENGTH}
            rows={2}
            aria-describedby={hasFeedback ? 'topic-hint' : undefined}
            aria-invalid={hasFeedback ? true : undefined}
            // A flagged idea is struck through, so the eye moves on to the suggestions.
            className={`block [field-sizing:content] max-h-44 min-h-[3.5rem] w-full resize-none bg-transparent text-[1.0625rem] leading-relaxed transition-colors duration-300 outline-none sm:text-lg ${
              topicFeedback ? 'text-ink/40 line-through decoration-ember/70 decoration-[1.5px]' : 'text-ink'
            }`}
          />
          <AnimatePresence mode="wait" initial={false}>
            {showPlaceholder && (
              <motion.span
                key={placeholderIndex}
                aria-hidden="true"
                initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8, filter: 'blur(3px)' }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className="pointer-events-none absolute inset-x-5 top-5 line-clamp-2 text-[1.0625rem] leading-relaxed text-ink/35 sm:inset-x-6 sm:text-lg"
              >
                {PLACEHOLDER_IDEAS[placeholderIndex]}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center gap-2 border-t border-line px-3 py-3 sm:flex-nowrap sm:px-3.5">
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <SegmentedControl
              name="kind"
              label="Release type"
              value={kind}
              onChange={onKindChange}
              options={KIND_OPTIONS.map((option) => ({ ...option, icon: KIND_ICONS[option.value] }))}
            />
            <SegmentedControl
              name="tone"
              label="Tone"
              value={tone}
              onChange={onToneChange}
              options={TONE_OPTIONS.map((option) => ({ ...option, icon: TONE_ICONS[option.value] }))}
            />
          </div>

          <div className="flex w-full items-center justify-end gap-3 sm:ml-auto sm:w-auto">
            {topic.length > COUNTER_THRESHOLD && (
              <span className="font-mono text-xs text-ink/40 tabular-nums">
                {topic.length}/{TOPIC_MAX_LENGTH}
              </span>
            )}
            <motion.button
              type="submit"
              aria-busy={isLoading}
              aria-keyshortcuts="Enter"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              className="group/button flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ember px-5 text-[0.9375rem] font-medium text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_24px_-8px_rgba(255,138,61,0.6)] transition-colors duration-200 hover:bg-[#ff9a55] sm:flex-none"
            >
              {isLoading ? (
                <>
                  <span
                    className="size-4 animate-spin rounded-full border-2 border-black/25 border-t-black"
                    aria-hidden="true"
                  />
                  Generating…
                </>
              ) : (
                <>
                  Generate
                  {/* Keyboard users see the shortcut on the button itself; touch users get the arrow. */}
                  <kbd
                    aria-hidden="true"
                    className="hidden h-6 items-center gap-1 rounded-md bg-black/15 px-1.5 font-sans text-[0.75rem] font-medium text-black/70 shadow-[inset_0_-1px_0_rgba(0,0,0,0.15)] [@media(hover:hover)]:inline-flex"
                  >
                    Enter ↵
                  </kbd>
                  <ArrowRightIcon
                    size={17}
                    weight="bold"
                    className="transition-transform duration-200 group-hover/button:translate-x-0.5 [@media(hover:hover)]:hidden"
                  />
                </>
              )}
            </motion.button>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {hintText ? (
          <motion.p
            key="hint"
            id="topic-hint"
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TWEEN_MICRO}
            className="mt-3 text-center text-sm text-ember"
          >
            {hintText}
          </motion.p>
        ) : topicFeedback ? (
          <motion.div
            key="suggestions"
            id="topic-hint"
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TWEEN_MICRO}
            className="mt-4 flex flex-col items-center gap-3"
          >
            <p className="text-center text-sm text-ink/60">{topicFeedback.message}</p>
            <ul className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
              {topicFeedback.suggestions.map((suggestion, index) => (
                <motion.li
                  key={suggestion}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...TWEEN_MICRO, delay: 0.06 * (index + 1) }}
                >
                  <button
                    type="button"
                    onClick={() => onPickSuggestion(suggestion)}
                    className="group flex w-full items-center justify-between gap-2 rounded-full bg-ember/8 py-2 pr-3 pl-4 text-left text-[0.8125rem] text-ink/85 ring-1 ring-ember/30 transition-[color,background-color,box-shadow] duration-200 ring-inset hover:bg-ember/15 hover:text-ink hover:ring-ember/60 sm:w-auto"
                  >
                    {suggestion}
                    <ArrowRightIcon
                      size={14}
                      className="shrink-0 text-ember transition-transform duration-200 group-hover:translate-x-0.5"
                    />
                  </button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </form>
  )
}
