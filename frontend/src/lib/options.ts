import type { ContentKind, Tone } from '../types'

export const KIND_OPTIONS: { value: ContentKind; label: string }[] = [
  { value: 'song', label: 'Song' },
  { value: 'film', label: 'Film' },
]

export const TONE_OPTIONS: { value: Tone; label: string }[] = [
  { value: 'cinematic', label: 'Cinematic' },
  { value: 'viral', label: 'Viral' },
  { value: 'lofi', label: 'Lo-fi' },
]

export const EXAMPLE_IDEAS: { topic: string; kind: ContentKind; tone: Tone; label: string }[] = [
  {
    label: 'Noir jazz short',
    topic: 'A noir jazz short film about a trumpet player who plays for a ghost',
    kind: 'film',
    tone: 'cinematic',
  },
  { label: 'Lo-fi rain song', topic: 'A lo-fi song about rain on a train window at 2am', kind: 'song', tone: 'lofi' },
  {
    label: 'Sci-fi love story',
    topic: 'A short sci-fi love story between two satellites',
    kind: 'film',
    tone: 'cinematic',
  },
  { label: 'Monsoon ballad', topic: 'A monsoon love ballad in Hindi and English', kind: 'song', tone: 'viral' },
  { label: 'Memory thief', topic: 'A neon-noir short about a thief who steals memories', kind: 'film', tone: 'viral' },
]

export const TOPIC_MIN_LENGTH = 3
export const TOPIC_MAX_LENGTH = 300
/** YouTube cuts off titles longer than this in most views. */
export const TITLE_SAFE_LENGTH = 70

export function optionLabel<T extends string>(options: { value: T; label: string }[], value: T): string {
  return options.find((option) => option.value === value)?.label ?? value
}
