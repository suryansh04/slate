import { ArrowRightIcon } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { ArrowUpIcon } from '@phosphor-icons/react/dist/csr/ArrowUp'
import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react'
import { fitText, watchReveals } from '../lib/reveals'
import { scrollToTarget } from '../lib/scroll'

const CURRENT_YEAR = new Date().getFullYear()

/** Sets the stagger index that the [data-reveal] CSS reads. */
const revealIndex = (index: number) => ({ '--i': index }) as CSSProperties

function handleTopClick(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  scrollToTarget(0)
}

/** The closing band: one clear next step, then the name set edge to edge. */
export function Footer({ onStartNew }: { onStartNew: () => void }) {
  const footerRef = useRef<HTMLElement>(null)
  const wordmarkRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const stopReveals = footerRef.current ? watchReveals(footerRef.current) : () => {}
    const stopFit = wordmarkRef.current ? fitText(wordmarkRef.current) : () => {}
    return () => {
      stopReveals()
      stopFit()
    }
  }, [])

  return (
    <footer ref={footerRef} className="relative overflow-hidden border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 pt-20 pb-10 sm:px-8 md:flex-row md:items-end md:justify-between md:pt-28">
        <div>
          <p data-reveal className="mb-4 mono-label text-ink/40">
            Your next release
          </p>
          <h2
            data-reveal
            style={revealIndex(1)}
            className="max-w-xl text-[clamp(2rem,1.3rem+2.6vw,3.5rem)] leading-[1.02] font-medium tracking-[-0.03em] text-ink"
          >
            The cut is done. Now give it a{' '}
            <span className="font-serif font-normal tracking-[-0.01em] italic">name</span>.
          </h2>
        </div>
        <div data-reveal style={revealIndex(2)} className="flex shrink-0 flex-col items-start gap-3 md:items-end">
          <button
            type="button"
            onClick={onStartNew}
            className="group inline-flex h-12 items-center gap-2 rounded-full bg-ember px-6 text-[0.9375rem] font-medium text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-colors duration-200 hover:bg-[#ff9a55]"
          >
            Start a New Release
            <ArrowRightIcon
              size={17}
              weight="bold"
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </button>
          <p className="text-xs text-ink/40">About 4 seconds per kit. No sign-up.</p>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-5 sm:px-8" aria-hidden="true">
        <span
          ref={wordmarkRef}
          className="inline-block pr-[0.04em] font-serif leading-[0.85] tracking-[-0.04em] whitespace-nowrap text-ink/[0.07] italic select-none"
        >
          Slate<span className="text-ember/25">.</span>
        </span>
      </div>

      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 border-t border-line px-5 py-5 sm:px-8">
        <p className="mono-label text-ink/35">© {CURRENT_YEAR} Slate · For AI film &amp; music releases</p>
        <a
          href="#top"
          onClick={handleTopClick}
          className="flex shrink-0 items-center gap-1.5 rounded-full mono-label text-ink/35 transition-colors duration-200 hover:text-ink"
        >
          Back to top
          <ArrowUpIcon size={12} weight="bold" />
        </a>
      </div>
    </footer>
  )
}
