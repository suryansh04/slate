import { IconContext } from '@phosphor-icons/react/dist/lib/context'
import { MotionConfig } from 'motion/react'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Composer, type TopicFeedback } from './components/Composer'
import { Footer } from './components/Footer'
import { Hero } from './components/Hero'
import { HistoryPanel } from './components/HistoryPanel'
import { IdeaStarters } from './components/IdeaStarters'
import { Nav } from './components/Nav'
import { ReadyToast, type ResultNotice } from './components/ReadyToast'
import { ResultsDialog } from './components/ResultsDialog'
import { useGeneration } from './hooks/useGeneration'
import { useHistory, type HistoryEntry } from './hooks/useHistory'
import { useStoredState } from './hooks/useStoredState'
import { wakeServer } from './lib/api'
import { scrollToTarget, startScroll } from './lib/scroll'
import { EXAMPLE_IDEAS, KIND_OPTIONS, TONE_OPTIONS } from './lib/options'
import type { ContentKind, Tone } from './types'

interface IdeaRequest {
  topic: string
  kind: ContentKind
  tone: Tone
}

/**
 * The AI flags a gibberish idea in about 1 s, and a real result takes about 3 s.
 * The dialog waits this long before it opens, so a flagged idea never flashes it open and shut.
 * The button spinner and the light sweep show that the request started.
 */
const DIALOG_OPEN_DELAY_MS = 1500
const HINT_SCROLL_MARGIN_PX = 24

/** Phosphor defaults for the whole app: the light weight suits the editorial serif. */
const ICON_DEFAULTS = { weight: 'light', size: 18, mirrored: false } as const

/** Used when the AI flags an idea but gives no suggestions of its own. */
const FALLBACK_SUGGESTIONS = EXAMPLE_IDEAS.slice(0, 3).map((idea) => idea.topic)

const isString = (value: unknown): value is string => typeof value === 'string'
const isKind = (value: unknown): value is ContentKind => KIND_OPTIONS.some((option) => option.value === value)
const isTone = (value: unknown): value is Tone => TONE_OPTIONS.some((option) => option.value === value)

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

export default function App() {
  // The draft idea and the chosen options survive a reload, so nothing typed is lost.
  // Keys carry a version, so a future change of shape can never read old data as new.
  const [topic, setTopic] = useStoredState('slate.draft.v1.topic', '', isString)
  const [kind, setKind] = useStoredState<ContentKind>('slate.draft.v1.kind', 'song', isKind)
  const [tone, setTone] = useStoredState<Tone>('slate.draft.v1.tone', 'cinematic', isTone)
  const [notice, setNotice] = useState<ResultNotice | null>(null)
  const [topicFeedback, setTopicFeedback] = useState<TopicFeedback | null>(null)
  // True while a new run waits out DIALOG_OPEN_DELAY_MS, so the "In progress" chip does not flash either.
  const [isDialogPending, setIsDialogPending] = useState(false)
  const dialogTimerRef = useRef<number | undefined>(undefined)
  const [submitted, setSubmitted] = useState<IdeaRequest | null>(null)
  const [submitCount, setSubmitCount] = useState(0)
  const [isResultsOpen, setIsResultsOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // Read inside async code, where the state value would be stale.
  const isResultsOpenRef = useRef(isResultsOpen)
  useEffect(() => {
    isResultsOpenRef.current = isResultsOpen
  }, [isResultsOpen])

  const history = useHistory()
  const generation = useGeneration(history.upsert)

  useEffect(wakeServer, [])
  // One animation-frame loop runs every scroll effect on the page.
  useEffect(startScroll, [])

  const focusComposer = useCallback(() => {
    scrollToTarget(0)
    // Focus once the glide is mostly done, without a second jump.
    window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 900)
  }, [])

  // "/" focuses the idea input from anywhere on the page, a common shortcut for a primary input.
  // useEffectEvent reads the latest dialog state, so the listener is added once, not on every open/close.
  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== '/' || isTypingTarget(event.target) || isResultsOpen || isHistoryOpen) return
    event.preventDefault()
    focusComposer()
  })
  useEffect(() => {
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const cancelDialogOpen = () => {
    window.clearTimeout(dialogTimerRef.current)
    setIsDialogPending(false)
  }

  const startGeneration = async (request: IdeaRequest, { openAtOnce = false } = {}) => {
    setSubmitted(request)
    setSubmitCount((count) => count + 1)
    setNotice(null)
    setTopicFeedback(null)
    cancelDialogOpen()
    let dialogOpened = openAtOnce
    if (openAtOnce) {
      setIsResultsOpen(true)
    } else {
      setIsDialogPending(true)
      dialogTimerRef.current = window.setTimeout(() => {
        dialogOpened = true
        setIsDialogPending(false)
        setIsResultsOpen(true)
      }, DIALOG_OPEN_DELAY_MS)
    }

    const outcome = await generation.generate(request)
    if (outcome.kind === 'aborted') return
    if (!dialogOpened) cancelDialogOpen()

    if (outcome.kind === 'unclear') {
      // The idea itself needs work: keep the user at the input and offer ideas to start from.
      if (dialogOpened) setIsResultsOpen(false)
      setTopicFeedback({
        message: outcome.message,
        suggestions: outcome.suggestions.length > 0 ? outcome.suggestions : FALLBACK_SUGGESTIONS,
      })
      textareaRef.current?.focus({ preventScroll: true })
      // The suggestions can sit below the fold; once they have entered, scroll just enough to show them all.
      window.setTimeout(() => {
        const hintBottom = document.getElementById('topic-hint')?.getBoundingClientRect().bottom ?? 0
        const hiddenBy = hintBottom + HINT_SCROLL_MARGIN_PX - window.innerHeight
        if (hiddenBy > 0) scrollToTarget(window.scrollY + hiddenBy)
      }, 300)
      return
    }
    if (!dialogOpened) {
      // The answer came before the delay ended: show it now.
      setIsResultsOpen(true)
    } else if (!isResultsOpenRef.current) {
      // The user closed the dialog while waiting: tell them how it ended instead of reopening it.
      setNotice({ kind: outcome.kind === 'success' ? 'ready' : 'failed', topic: request.topic })
    }
  }

  const handleTopicChange = (nextTopic: string) => {
    setTopic(nextTopic)
    setTopicFeedback(null)
  }

  const handleSubmit = () => startGeneration({ topic: topic.trim(), kind, tone })

  // Retry starts from inside the open dialog, so it stays open.
  const handleRetry = () => {
    if (submitted) startGeneration(submitted, { openAtOnce: true })
  }

  const handlePickSuggestion = (suggestion: string) => {
    handleTopicChange(suggestion)
    textareaRef.current?.focus()
  }

  const closeResults = useCallback(() => setIsResultsOpen(false), [])
  const dismissNotice = useCallback(() => setNotice(null), [])

  const openNotice = () => {
    setNotice(null)
    setIsResultsOpen(true)
  }
  const closeHistory = useCallback(() => setIsHistoryOpen(false), [])

  const handleCancel = () => {
    cancelDialogOpen()
    generation.cancel()
    setIsResultsOpen(false)
  }

  const handleEditIdea = () => {
    // The one place an old idea may replace the draft: the user asked to edit the idea on screen.
    const shownIdea = generation.entry?.request ?? submitted
    if (shownIdea) fillComposer(shownIdea)
    setIsResultsOpen(false)
    window.setTimeout(() => textareaRef.current?.focus(), 250)
  }

  const fillComposer = (idea: IdeaRequest) => {
    setTopic(idea.topic)
    setKind(idea.kind)
    setTone(idea.tone)
  }

  const handlePickExample = (idea: IdeaRequest) => {
    fillComposer(idea)
    textareaRef.current?.focus()
  }

  const handleSelectHistory = (entry: HistoryEntry) => {
    // Opening an old result must not touch the unsent draft in the input.
    cancelDialogOpen()
    setSubmitted(entry.request)
    generation.restore(entry)
    setIsHistoryOpen(false)
    // Let the drawer leave before the dialog enters, so the two motions do not overlap.
    window.setTimeout(() => setIsResultsOpen(true), 220)
  }

  const handleTryExample = () => {
    setIsHistoryOpen(false)
    fillComposer(EXAMPLE_IDEAS[0])
    // Wait one task: the drawer's scroll lock (overflow: hidden on body) is released in its effect cleanup,
    // and a scroll started before that is ignored by the browser.
    window.setTimeout(focusComposer, 0)
  }

  const lastEntry = history.entries[0] ?? null

  const handleReopen = () => {
    // A run in progress (or the one on screen) is reopened as it is; restoring an old entry would cancel it.
    if (generation.status === 'loading' || generation.entry) {
      setIsResultsOpen(true)
    } else if (lastEntry) {
      handleSelectHistory(lastEntry)
    }
  }

  return (
    <IconContext.Provider value={ICON_DEFAULTS}>
      <MotionConfig reducedMotion="user">
        <a
          href="#topic"
          className="fixed top-3 left-3 z-[70] -translate-y-20 rounded-full bg-ink px-4 py-2 text-sm font-medium text-black transition-transform duration-200 focus:translate-y-0"
        >
          Skip to the idea input
        </a>
        <div className="grain" aria-hidden="true" />

        <Nav historyCount={history.entries.length} onOpenHistory={() => setIsHistoryOpen(true)} />

        <main>
          <Hero>
            <Composer
              topic={topic}
              kind={kind}
              tone={tone}
              isLoading={generation.status === 'loading'}
              submitCount={submitCount}
              textareaRef={textareaRef}
              onTopicChange={handleTopicChange}
              topicFeedback={topicFeedback}
              onPickSuggestion={handlePickSuggestion}
              onKindChange={setKind}
              onToneChange={setTone}
              onSubmit={handleSubmit}
            />
            <IdeaStarters
              lastEntry={isResultsOpen ? null : lastEntry}
              inProgressTopic={
                generation.status === 'loading' && !isResultsOpen && !isDialogPending
                  ? (submitted?.topic ?? null)
                  : null
              }
              onPick={handlePickExample}
              onReopen={handleReopen}
            />
          </Hero>
        </main>

        <Footer onStartNew={focusComposer} />

        <ResultsDialog
          isOpen={isResultsOpen}
          request={generation.entry?.request ?? submitted}
          generation={generation}
          onClose={closeResults}
          onCancel={handleCancel}
          onRetry={handleRetry}
          onEditIdea={handleEditIdea}
        />

        <ReadyToast notice={notice} onOpen={openNotice} onDismiss={dismissNotice} />

        <HistoryPanel
          isOpen={isHistoryOpen}
          entries={history.entries}
          onClose={closeHistory}
          onSelect={handleSelectHistory}
          onRemove={history.remove}
          onRestore={history.restoreAt}
          onClear={history.clear}
          onTryExample={handleTryExample}
        />
      </MotionConfig>
    </IconContext.Provider>
  )
}
