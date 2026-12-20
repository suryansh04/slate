import { ArchiveIcon } from '@phosphor-icons/react/dist/csr/Archive'
import { ArrowUUpLeftIcon } from '@phosphor-icons/react/dist/csr/ArrowUUpLeft'
import { TrashIcon } from '@phosphor-icons/react/dist/csr/Trash'
import { XIcon } from '@phosphor-icons/react/dist/csr/X'
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import type { HistoryEntry } from '../hooks/useHistory'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useModal } from '../hooks/useModal'
import { formatTimeAgo } from '../lib/format'
import { EASE_OUT_EXPO, SPRING_PANEL } from '../lib/motion'
import { KIND_OPTIONS, optionLabel, TONE_OPTIONS } from '../lib/options'

/** How far, or how fast, a downward drag must go to close the bottom sheet. */
const DISMISS_OFFSET_PX = 120
const DISMISS_VELOCITY = 500
/** The "Clear all" button asks once; the confirm state ends after this time. */
const CONFIRM_WINDOW_MS = 3000
/** How long the Undo for a removed entry stays on screen. */
const UNDO_WINDOW_MS = 5000

interface HistoryPanelProps {
  isOpen: boolean
  entries: HistoryEntry[]
  onClose: () => void
  onSelect: (entry: HistoryEntry) => void
  onRemove: (id: string) => void
  onRestore: (entry: HistoryEntry, index: number) => void
  onClear: () => void
  onTryExample: () => void
}

export function HistoryPanel({
  isOpen,
  entries,
  onClose,
  onSelect,
  onRemove,
  onRestore,
  onClear,
  onTryExample,
}: HistoryPanelProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const panelRef = useRef<HTMLElement>(null)
  const dragControls = useDragControls()
  const [isConfirmingClear, setIsConfirmingClear] = useState(false)
  const [lastRemoved, setLastRemoved] = useState<{ entry: HistoryEntry; index: number } | null>(null)

  useModal(panelRef, isOpen, onClose)

  useEffect(() => {
    if (!isConfirmingClear) return
    const timer = window.setTimeout(() => setIsConfirmingClear(false), CONFIRM_WINDOW_MS)
    return () => window.clearTimeout(timer)
  }, [isConfirmingClear])

  useEffect(() => {
    if (!lastRemoved) return
    const timer = window.setTimeout(() => setLastRemoved(null), UNDO_WINDOW_MS)
    return () => window.clearTimeout(timer)
  }, [lastRemoved])

  const handleRemove = (entry: HistoryEntry, index: number) => {
    onRemove(entry.id)
    setLastRemoved({ entry, index })
  }

  const handleUndoRemove = () => {
    if (!lastRemoved) return
    onRestore(lastRemoved.entry, lastRemoved.index)
    setLastRemoved(null)
  }

  const handleClear = () => {
    if (isConfirmingClear) {
      onClear()
      setIsConfirmingClear(false)
    } else {
      setIsConfirmingClear(true)
    }
  }

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > DISMISS_OFFSET_PX || info.velocity.y > DISMISS_VELOCITY) onClose()
  }

  const hidden = isDesktop ? { x: '105%' } : { y: '100%' }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="history-heading">
          <motion.div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            onClick={onClose}
          />

          <motion.aside
            ref={panelRef}
            tabIndex={-1}
            initial={hidden}
            animate={{ x: 0, y: 0 }}
            exit={hidden}
            transition={SPRING_PANEL}
            drag={isDesktop ? false : 'y'}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={handleDragEnd}
            className="absolute inset-x-0 bottom-0 flex max-h-[85svh] flex-col rounded-t-[1.75rem] border border-line-strong bg-surface-1 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_-20px_60px_rgba(0,0,0,0.6)] outline-none md:inset-y-3 md:right-3 md:left-auto md:max-h-none md:w-[420px] md:rounded-[1.75rem]"
          >
            <div
              onPointerDown={(event) => !isDesktop && dragControls.start(event)}
              className="touch-none md:touch-auto"
            >
              <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/20 md:hidden" aria-hidden="true" />
              <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-4 md:px-6 md:pt-6">
                <div>
                  <h2 id="history-heading" className="font-serif text-3xl text-ink italic">
                    History
                  </h2>
                  <p className="mt-1 text-xs text-ink/40">Your last 10 results. They stay on this device only.</p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close history"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-white/5 text-ink/70 transition-colors duration-200 hover:bg-white/10 hover:text-ink"
                >
                  <XIcon size={18} />
                </button>
              </header>
            </div>

            <AnimatePresence>
              {lastRemoved && (
                <motion.div
                  role="status"
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -6, height: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="px-3 md:px-4"
                >
                  <div className="mb-2 flex items-center gap-3 rounded-2xl bg-white/5 py-2 pr-2 pl-4 text-sm text-ink/70">
                    <span className="min-w-0 flex-1 truncate">Removed “{lastRemoved.entry.request.topic}”</span>
                    <button
                      type="button"
                      onClick={handleUndoRemove}
                      className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-ember transition-colors duration-200 hover:bg-ember/10"
                    >
                      <ArrowUUpLeftIcon size={15} />
                      Undo
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {entries.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-white/5 text-ink/60">
                  <ArchiveIcon size={22} />
                </span>
                <div>
                  <p className="text-sm text-ink/80">No releases yet</p>
                  <p className="mt-1 text-sm text-ink/45">Each result you generate is saved here.</p>
                </div>
                <button
                  type="button"
                  onClick={onTryExample}
                  className="h-10 rounded-full bg-ink px-5 text-sm font-medium text-black transition-opacity duration-200 hover:opacity-90"
                >
                  Try an Example
                </button>
              </div>
            ) : (
              <>
                <ul
                  data-lenis-prevent
                  className="flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-3 pb-3 md:px-4"
                >
                  <AnimatePresence initial={false}>
                    {entries.map((entry, index) => (
                      <motion.li
                        key={entry.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          transition: { delay: 0.08 + index * 0.035, duration: 0.45, ease: EASE_OUT_EXPO },
                        }}
                        exit={{ opacity: 0, x: 32, transition: { duration: 0.22 } }}
                        className="group relative"
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(entry)}
                          className="w-full rounded-2xl bg-white/2.5 p-4 pr-14 text-left transition-colors duration-200 hover:bg-white/6"
                        >
                          <p className="line-clamp-2 text-sm leading-snug text-ink">{entry.request.topic}</p>
                          <p className="mt-2 mono-label text-[0.625rem] text-ink/35">
                            {optionLabel(KIND_OPTIONS, entry.request.kind)} ·{' '}
                            {optionLabel(TONE_OPTIONS, entry.request.tone)} · {formatTimeAgo(entry.createdAt)}
                          </p>
                          {entry.content.titles?.[0] && (
                            <p className="mt-2 truncate text-xs text-ink/45">{entry.content.titles[0]}</p>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(entry, index)}
                          aria-label={`Remove “${entry.request.topic}” from history`}
                          className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-ink/40 transition-[color,background-color,opacity] duration-200 hover:bg-white/10 hover:text-ink [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
                        >
                          <TrashIcon size={16} />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                <footer className="border-t border-line px-5 py-3 md:px-6">
                  <button
                    type="button"
                    onClick={handleClear}
                    className={`flex h-10 items-center gap-2 rounded-full px-3 text-sm transition-colors duration-200 ${
                      isConfirmingClear ? 'bg-ember/15 text-ember' : 'text-ink/50 hover:text-ink'
                    }`}
                  >
                    <TrashIcon size={16} />
                    {isConfirmingClear ? 'Click Again to Clear All' : 'Clear All'}
                  </button>
                </footer>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
