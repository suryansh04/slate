import { useCallback, useEffect, useState } from 'react'
import { KIND_OPTIONS, TONE_OPTIONS } from '../lib/options'
import type { ContentKind, GeneratedContent, Tone } from '../types'

const STORAGE_KEY = 'slate.history.v1'
const MAX_ENTRIES = 10

export interface HistoryEntry {
  id: string
  createdAt: string
  request: { topic: string; kind: ContentKind; tone: Tone }
  content: GeneratedContent
}

const isStringList = (value: unknown) =>
  value === null || (Array.isArray(value) && value.every((item) => typeof item === 'string'))

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<HistoryEntry>
  const { request, content } = entry
  return (
    typeof entry.id === 'string' &&
    typeof entry.createdAt === 'string' &&
    typeof request?.topic === 'string' &&
    KIND_OPTIONS.some((option) => option.value === request.kind) &&
    TONE_OPTIONS.some((option) => option.value === request.tone) &&
    typeof content === 'object' &&
    content !== null &&
    isStringList(content.titles) &&
    isStringList(content.hashtags) &&
    (content.description === null || typeof content.description === 'string')
  )
}

function readStoredEntries(): HistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    // Stored data can be old or edited by hand, so keep only entries with the right shape.
    return Array.isArray(parsed) ? parsed.filter(isHistoryEntry).slice(0, MAX_ENTRIES) : []
  } catch {
    return []
  }
}

export function useHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>(readStoredEntries)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
    } catch {
      // Storage can be full or blocked (private mode). History is optional, so the app goes on.
    }
  }, [entries])

  const upsert = useCallback((entry: HistoryEntry) => {
    setEntries((current) => {
      const exists = current.some((item) => item.id === entry.id)
      const next = exists ? current.map((item) => (item.id === entry.id ? entry : item)) : [entry, ...current]
      return next.slice(0, MAX_ENTRIES)
    })
  }, [])

  const remove = useCallback((id: string) => {
    setEntries((current) => current.filter((item) => item.id !== id))
  }, [])

  const clear = useCallback(() => setEntries([]), [])

  /** Puts a removed entry back at its old position (for Undo). */
  const restoreAt = useCallback((entry: HistoryEntry, index: number) => {
    setEntries((current) => {
      if (current.some((item) => item.id === entry.id)) return current
      const next = [...current]
      next.splice(Math.min(index, next.length), 0, entry)
      return next.slice(0, MAX_ENTRIES)
    })
  }, [])

  return { entries, upsert, remove, restoreAt, clear }
}
