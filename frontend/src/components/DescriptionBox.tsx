import { Fragment } from 'react'

/** YouTube shows only the first lines of a description before the "more" link. */
const LINES_ABOVE_FOLD = 2

// Built once, not on every line of every render.
const PLACEHOLDER_SPLIT = /(\[[^\]]+\])/g
const PLACEHOLDER_WHOLE = /^\[[^\]]+\]$/

/** Shows [Placeholders] like [Director] in a marker style, so the user sees what to fill in. */
function highlightPlaceholders(line: string) {
  return line.split(PLACEHOLDER_SPLIT).map((part, index) =>
    PLACEHOLDER_WHOLE.test(part) ? (
      <mark key={index} className="rounded bg-ember/12 px-1 text-ember">
        {part}
      </mark>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}

export function DescriptionBox({ description }: { description: string }) {
  const lines = description.split('\n')
  const hook = lines.slice(0, LINES_ABOVE_FOLD)
  const rest = lines.slice(LINES_ABOVE_FOLD)

  return (
    <div className="text-[0.9375rem] leading-relaxed">
      <div className="text-ink">
        {hook.map((line, index) => (
          <p key={index}>{highlightPlaceholders(line)}</p>
        ))}
      </div>

      {rest.length > 0 && (
        <>
          <div className="my-4 flex items-center gap-3" aria-hidden="true">
            <span className="mono-label text-white/30">…more</span>
            <span className="h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
          </div>
          <div className="text-white/60">
            {rest.map((line, index) =>
              line.trim() === '' ? (
                <div key={index} className="h-3" />
              ) : (
                <p key={index}>{highlightPlaceholders(line)}</p>
              ),
            )}
          </div>
        </>
      )}
    </div>
  )
}
