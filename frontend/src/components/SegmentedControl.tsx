import { motion } from 'motion/react'
import type { KeyboardEvent, ReactNode } from 'react'
import { SPRING_SNAPPY } from '../lib/motion'

interface SegmentOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

interface SegmentedControlProps<T extends string> {
  /** Unique per control on the page; the sliding pill uses it as its layout id. */
  name: string
  label: string
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
}

/** A radio group drawn as a recessed track with a sliding pill (adapted from Watermelon UI continuous-tabs, MIT). */
export function SegmentedControl<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
  className = '',
}: SegmentedControlProps<T>) {
  const selectedIndex = options.findIndex((option) => option.value === value)

  // Arrow keys move the selection, as in a native radio group.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()
    const next = options[(selectedIndex + step + options.length) % options.length]
    onChange(next.value)
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`flex w-full shrink-0 items-center gap-0.5 rounded-full border border-line surface-inset p-1 sm:w-auto ${className}`}
    >
      {options.map((option) => {
        const isActive = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            tabIndex={isActive ? 0 : -1}
            data-value={option.value}
            onClick={() => onChange(option.value)}
            className={`relative flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-200 sm:flex-none ${
              isActive ? 'text-black' : 'text-ink/55 hover:text-ink/90'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`${name}-pill`}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-full bg-ink shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.6)]"
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {option.icon}
              {option.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
