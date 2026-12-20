import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise'
import { ArrowsClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowsClockwise'
import { ArrowUUpLeftIcon } from '@phosphor-icons/react/dist/csr/ArrowUUpLeft'
import { PencilSimpleIcon } from '@phosphor-icons/react/dist/csr/PencilSimple'
import { XIcon } from '@phosphor-icons/react/dist/csr/X'
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { GenerationController } from '../hooks/useGeneration'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useModal } from '../hooks/useModal'
import { EASE_OUT_EXPO, SPRING_PANEL, SPRING_SNAPPY } from '../lib/motion'
import { KIND_OPTIONS, optionLabel, TONE_OPTIONS } from '../lib/options'
import type { ContentKind, GeneratedContent, Section, Tone } from '../types'
import { CopyButton } from './CopyButton'
import { DescriptionBox } from './DescriptionBox'
import { ErrorNotice } from './ErrorNotice'
import { HashtagList } from './HashtagList'
import { TitleList } from './TitleList'

// The API answers in one request, so these steps show progress, not real backend stages.
const LOADING_STEPS = ['Reading your idea', 'Writing titles', 'Drafting the description', 'Picking hashtags']
const LOADING_STEP_MS = 1100
/** Past this, the free server is probably waking up, so the message says so (NN/g: explain long waits). */
const SLOW_AFTER_MS = 7000

/** How far, or how fast, a downward drag must go to close the bottom sheet on phones. */
const DISMISS_OFFSET_PX = 140
const DISMISS_VELOCITY = 600

const TABS: { id: Section; label: string }[] = [
  { id: 'titles', label: 'Titles' },
  { id: 'description', label: 'Description' },
  { id: 'hashtags', label: 'Hashtags' },
]

interface ResultsDialogProps {
  isOpen: boolean
  /** The idea on screen: the finished entry's request, or the one still loading. */
  request: { topic: string; kind: ContentKind; tone: Tone } | null
  /** State and per-section actions come straight from useGeneration. */
  generation: GenerationController
  onClose: () => void
  onCancel: () => void
  /** Runs the whole idea again (after an error, or "Start Over"). */
  onRetry: () => void
  onEditIdea: () => void
}

function formatForClipboard(content: GeneratedContent): string {
  const blocks: string[] = []
  if (content.titles)
    blocks.push(`TITLES\n${content.titles.map((title, index) => `${index + 1}. ${title}`).join('\n')}`)
  if (content.description) blocks.push(`DESCRIPTION\n${content.description}`)
  if (content.hashtags) blocks.push(`HASHTAGS\n${content.hashtags.join(' ')}`)
  return blocks.join('\n\n')
}

function sectionText(content: GeneratedContent, section: Section): string {
  if (section === 'titles') return content.titles?.join('\n') ?? ''
  if (section === 'description') return content.description ?? ''
  return content.hashtags?.join(' ') ?? ''
}

function sectionCount(content: GeneratedContent | undefined, section: Section): number | null {
  if (section === 'titles') return content?.titles?.length ?? null
  if (section === 'hashtags') return content?.hashtags?.length ?? null
  return null
}

function useLoadingStatus(isLoading: boolean): { step: number; isSlow: boolean } {
  const [elapsedMs, setElapsedMs] = useState(0)
  useEffect(() => {
    if (!isLoading) return
    const startedAt = Date.now()
    const timer = window.setInterval(() => setElapsedMs(Date.now() - startedAt), 250)
    return () => {
      window.clearInterval(timer)
      setElapsedMs(0)
    }
  }, [isLoading])
  return {
    step: Math.min(Math.floor(elapsedMs / LOADING_STEP_MS), LOADING_STEPS.length - 1),
    isSlow: elapsedMs >= SLOW_AFTER_MS,
  }
}

/** Placeholder rows shaped like the titles list, so nothing jumps when results arrive. */
function SkeletonRows() {
  const widths = ['w-10/12', 'w-8/12', 'w-11/12', 'w-7/12', 'w-9/12', 'w-10/12']
  return (
    <div className="space-y-5 pt-1" aria-hidden="true">
      {widths.map((width, index) => (
        <div key={index} className="flex items-start gap-3">
          <div className="shimmer h-3 w-5 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className={`shimmer h-3.5 rounded-full ${width}`} />
            <div className="shimmer h-2.5 w-12 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ResultsDialog({
  isOpen,
  request,
  generation,
  onClose,
  onCancel,
  onRetry,
  onEditIdea,
}: ResultsDialogProps) {
  const { status, entry, error, regenerating, durationMs } = generation
  const undoableSection = generation.beforeRegenerate?.section ?? null
  const panelRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Record<Section, HTMLButtonElement | null>>({ titles: null, description: null, hashtags: null })
  const isDesktop = useMediaQuery('(min-width: 768px)')
  // On phones the sheet drags from its handle and header only, so the content can still scroll.
  const dragControls = useDragControls()
  // The chosen tab belongs to one result; a new result opens on Titles again.
  const [tabChoice, setTabChoice] = useState<{ entryId: string | undefined; tab: Section }>({
    entryId: undefined,
    tab: 'titles',
  })
  const activeTab = tabChoice.entryId === entry?.id ? tabChoice.tab : 'titles'
  const [direction, setDirection] = useState(1)
  const isLoading = status === 'loading'
  const { step: loadingStep, isSlow } = useLoadingStatus(isLoading)
  const content = entry?.content
  const isRegenerating = regenerating !== null

  useModal(panelRef, isOpen, onClose)

  const selectTab = (tab: Section) => {
    const from = TABS.findIndex((item) => item.id === activeTab)
    const to = TABS.findIndex((item) => item.id === tab)
    setDirection(to >= from ? 1 : -1)
    setTabChoice({ entryId: entry?.id, tab })
  }

  // Arrow keys move between tabs, as in the WAI-ARIA tabs pattern.
  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const index = TABS.findIndex((item) => item.id === activeTab)
    const next = TABS[(index + step + TABS.length) % TABS.length].id
    selectTab(next)
    tabRefs.current[next]?.focus()
  }

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > DISMISS_OFFSET_PX || info.velocity.y > DISMISS_VELOCITY) onClose()
  }

  const hiddenPanel = isDesktop ? { opacity: 0, y: 40, scale: 0.96 } : { y: '100%' }
  const activeLabel = TABS.find((tab) => tab.id === activeTab)?.label ?? ''
  const isActiveBusy = regenerating === activeTab

  return (
    <AnimatePresence>
      {isOpen && request && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="results-title">
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            onClick={onClose}
          />

          <div className="pointer-events-none absolute inset-0 flex items-end justify-center md:items-center md:p-6">
            <div className="relative isolate w-full md:max-w-3xl">
              {/* Two ghost layers peek out above the panel, like a stack of cards (adapted from Watermelon UI dialog-stack, MIT). */}
              {isDesktop &&
                [
                  { y: -12, scale: 0.965, opacity: 0.55, delay: 0.08 },
                  { y: -22, scale: 0.93, opacity: 0.25, delay: 0.14 },
                ].map((layer, index) => (
                  <motion.div
                    key={index}
                    aria-hidden="true"
                    initial={{ opacity: 0, y: 0, scale: 0.9 }}
                    animate={{ opacity: layer.opacity, y: layer.y, scale: layer.scale }}
                    exit={{ opacity: 0, y: 0, scale: 0.9, transition: { duration: 0.2 } }}
                    transition={{ ...SPRING_PANEL, delay: layer.delay }}
                    className="absolute inset-0 origin-top rounded-[1.75rem] border border-line bg-surface-2"
                    style={{ zIndex: -1 - index }}
                  />
                ))}

              <motion.div
                ref={panelRef}
                tabIndex={-1}
                initial={hiddenPanel}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={hiddenPanel}
                transition={SPRING_PANEL}
                drag={isDesktop ? false : 'y'}
                dragListener={false}
                dragControls={dragControls}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.5 }}
                onDragEnd={handleDragEnd}
                className="pointer-events-auto relative flex h-[88svh] w-full flex-col overflow-hidden rounded-t-[1.75rem] border border-line-strong bg-surface-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_40px_120px_-20px_rgba(0,0,0,0.9)] outline-none md:h-[min(84svh,760px)] md:rounded-[1.75rem]"
              >
                <div
                  onPointerDown={(event) => !isDesktop && dragControls.start(event)}
                  className="touch-none md:touch-auto"
                >
                  <div
                    className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20 md:hidden"
                    aria-hidden="true"
                  />
                  <header className="flex items-start gap-4 px-5 pt-4 sm:px-7 sm:pt-6">
                    <div className="min-w-0 flex-1">
                      <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 mono-label text-ink/40 *:whitespace-nowrap">
                        <span>Release kit</span>
                        <span aria-hidden="true">·</span>
                        <span>{optionLabel(KIND_OPTIONS, request.kind)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{optionLabel(TONE_OPTIONS, request.tone)}</span>
                        {status === 'success' && durationMs !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Ready in {(durationMs / 1000).toFixed(1)} s</span>
                          </>
                        )}
                      </p>
                      <motion.h2
                        id="results-title"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, ease: EASE_OUT_EXPO, delay: 0.1 }}
                        className="line-clamp-2 font-serif text-[clamp(1.5rem,1.1rem+1.6vw,2.25rem)] leading-[1.08] text-balance text-ink italic"
                      >
                        “{request.topic}”
                      </motion.h2>
                    </div>
                    <motion.button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      whileTap={{ scale: 0.92 }}
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-white/5 text-ink/70 transition-colors duration-200 hover:bg-white/10 hover:text-ink"
                    >
                      <XIcon size={18} />
                    </motion.button>
                  </header>
                </div>

                {/* Tab bar, with the active section's actions on the right. */}
                <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 pt-5 pb-3 sm:px-6">
                  <div
                    role="tablist"
                    aria-label="Release kit sections"
                    onKeyDown={handleTabKeyDown}
                    className="flex w-full rounded-full border border-line surface-inset p-1 sm:w-auto"
                  >
                    {TABS.map((tab) => {
                      const isActive = tab.id === activeTab
                      const count = sectionCount(content, tab.id)
                      return (
                        <button
                          key={tab.id}
                          ref={(element) => {
                            tabRefs.current[tab.id] = element
                          }}
                          type="button"
                          role="tab"
                          id={`tab-${tab.id}`}
                          aria-selected={isActive}
                          aria-controls={`panel-${tab.id}`}
                          tabIndex={isActive ? 0 : -1}
                          onClick={() => selectTab(tab.id)}
                          className={`relative flex h-9 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[0.8125rem] font-medium transition-colors duration-200 sm:flex-none ${
                            isActive ? 'text-black' : 'text-ink/55 hover:text-ink/90'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="results-tab-pill"
                              transition={SPRING_SNAPPY}
                              className="absolute inset-0 rounded-full bg-ink shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.6)]"
                            />
                          )}
                          <span className="relative">{tab.label}</span>
                          {count !== null && (
                            <span
                              className={`relative font-mono text-[0.6875rem] tabular-nums ${isActive ? 'text-black/50' : 'text-ink/35'}`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>

                  {status === 'success' && content && (
                    <div className="ml-auto flex items-center gap-0.5">
                      <AnimatePresence>
                        {undoableSection === activeTab && !isRegenerating && (
                          <motion.button
                            type="button"
                            onClick={generation.undoRegenerate}
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                            className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-ember transition-colors duration-200 hover:bg-ember/10"
                          >
                            <ArrowUUpLeftIcon size={16} />
                            Undo
                          </motion.button>
                        )}
                      </AnimatePresence>
                      <motion.button
                        type="button"
                        onClick={() => generation.regenerate(activeTab)}
                        disabled={isRegenerating}
                        title="Replaces this section. Each run gives new wording."
                        whileTap={{ scale: 0.95 }}
                        className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-ink/60 transition-colors duration-200 hover:bg-white/6 hover:text-ink disabled:opacity-35"
                      >
                        <motion.span
                          animate={{ rotate: isActiveBusy ? 360 : 0 }}
                          transition={
                            isActiveBusy ? { duration: 0.9, ease: 'linear', repeat: Infinity } : { duration: 0 }
                          }
                          className="grid place-items-center"
                        >
                          <ArrowsClockwiseIcon size={16} />
                        </motion.span>
                        Regenerate
                      </motion.button>
                      <CopyButton
                        text={sectionText(content, activeTab)}
                        label="Copy"
                        ariaLabel={`Copy ${activeLabel.toLowerCase()}`}
                      />
                    </div>
                  )}
                </div>

                <div
                  id={`panel-${activeTab}`}
                  role="tabpanel"
                  aria-labelledby={`tab-${activeTab}`}
                  aria-busy={isLoading || isActiveBusy}
                  data-lenis-prevent
                  className="relative flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-5 sm:px-7 sm:py-6"
                >
                  <AnimatePresence mode="popLayout">
                    {error && (
                      <motion.div key="error" className="mb-5" exit={{ opacity: 0 }}>
                        <ErrorNotice
                          error={error}
                          onDismiss={status === 'error' ? onClose : generation.dismissError}
                          onRetry={status === 'error' ? onRetry : undefined}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {isLoading && <SkeletonRows />}

                  {status === 'success' && content && (
                    <AnimatePresence mode="wait" custom={direction} initial={false}>
                      <motion.div
                        key={`${activeTab}-${sectionText(content, activeTab)}`}
                        custom={direction}
                        variants={{
                          enter: (dir: number) => ({ opacity: 0, x: dir * 28 }),
                          center: { opacity: isActiveBusy ? 0.3 : 1, x: 0 },
                          exit: (dir: number) => ({ opacity: 0, x: dir * -28 }),
                        }}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                        className="mx-auto max-w-2xl"
                      >
                        {activeTab === 'titles' && content.titles && <TitleList titles={content.titles} />}
                        {activeTab === 'description' && content.description && (
                          <DescriptionBox description={content.description} />
                        )}
                        {activeTab === 'hashtags' && content.hashtags && <HashtagList hashtags={content.hashtags} />}
                      </motion.div>
                    </AnimatePresence>
                  )}

                  {status === 'success' && content && (
                    <p className="mx-auto mt-8 max-w-2xl border-t border-line pt-4 text-xs text-ink/35">
                      Written by AI. Check names and facts before you publish. Each run gives new wording.
                    </p>
                  )}

                  {isActiveBusy && <div className="shimmer pointer-events-none absolute inset-0" />}
                </div>

                <footer className="flex items-center gap-2 border-t border-line bg-surface-1/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
                  {isLoading ? (
                    <>
                      <span className="relative mr-1 flex size-2" aria-hidden="true">
                        <span className="absolute inline-flex size-full animate-ping rounded-full bg-ember opacity-60" />
                        <span className="relative inline-flex size-2 rounded-full bg-ember" />
                      </span>
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={isSlow ? 'slow' : loadingStep}
                          role="status"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
                          className="mr-auto min-w-0"
                        >
                          <span className="text-shimmer block text-sm">
                            {isSlow ? 'Waking up the server…' : `${LOADING_STEPS[loadingStep]}…`}
                          </span>
                          <span className="block truncate text-xs text-ink/40">
                            {isSlow
                              ? 'The first request after a quiet spell can take up to 30 seconds.'
                              : 'Usually about 4 seconds.'}
                          </span>
                        </motion.span>
                      </AnimatePresence>
                      <button
                        type="button"
                        onClick={onCancel}
                        className="h-10 rounded-full px-4 text-sm text-ink/60 transition-colors duration-200 hover:bg-white/6 hover:text-ink"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onEditIdea}
                        className="flex h-10 items-center gap-2 rounded-full px-3 text-sm text-ink/60 transition-colors duration-200 hover:bg-white/6 hover:text-ink sm:px-4"
                      >
                        <PencilSimpleIcon size={16} />
                        <span>Edit Idea</span>
                      </button>
                      {status === 'success' && content && (
                        <>
                          <button
                            type="button"
                            onClick={onRetry}
                            disabled={isRegenerating}
                            className="mr-auto flex h-10 items-center gap-2 rounded-full px-3 text-sm text-ink/60 transition-colors duration-200 hover:bg-white/6 hover:text-ink disabled:opacity-35 sm:px-4"
                          >
                            <ArrowCounterClockwiseIcon size={16} />
                            <span className="hidden sm:inline">Start Over</span>
                            <span className="sm:hidden">Redo</span>
                          </button>
                          <CopyButton
                            text={formatForClipboard(content)}
                            label="Copy All"
                            ariaLabel="Copy titles, description and hashtags"
                            variant="primary"
                          />
                        </>
                      )}
                    </>
                  )}
                </footer>
              </motion.div>
            </div>
          </div>
        </div>
      )}
    </AnimatePresence>
  )
}
