import { useCallback, useRef, useState } from 'react'
import { ApiRequestError, createGeneration } from '../lib/api'
import type { GenerationRequest, Section } from '../types'
import type { HistoryEntry } from './useHistory'

type Status = 'idle' | 'loading' | 'success' | 'error'
/** How a run ended; "aborted" means a newer action replaced it, so nothing should be shown for it. */
export type GenerationOutcome =
  | { kind: 'success' | 'error' | 'aborted' }
  /** The AI judged the idea to be gibberish; it offers ideas to write instead. */
  | { kind: 'unclear'; message: string; suggestions: string[] }

interface GenerationState {
  status: Status
  entry: HistoryEntry | null
  error: ApiRequestError | null
  regenerating: Section | null
  /** The result before the last section regenerate, so the user can undo it. */
  beforeRegenerate: { section: Section; entry: HistoryEntry } | null
  /** How long the last full generation took, shown to the user as system status. */
  durationMs: number | null
}

const INITIAL_STATE: GenerationState = {
  status: 'idle',
  entry: null,
  error: null,
  regenerating: null,
  beforeRegenerate: null,
  durationMs: null,
}

function createEntryId(): string {
  // crypto.randomUUID needs a secure context; plain-http LAN testing on a phone does not have one.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function toApiError(error: unknown): ApiRequestError {
  return error instanceof ApiRequestError
    ? error
    : new ApiRequestError(0, 'unknown_error', 'Something went wrong. Try again.')
}

/** Reads the AI's idea suggestions from an error's details; anything malformed gives none. */
function readSuggestions(details: unknown): string[] {
  if (typeof details !== 'object' || details === null || !('suggestions' in details)) return []
  const { suggestions } = details
  return Array.isArray(suggestions) ? suggestions.filter((item): item is string => typeof item === 'string') : []
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** The state and actions of one generation flow, passed whole to the UI that shows it. */
export type GenerationController = ReturnType<typeof useGeneration>

export function useGeneration(onResult: (entry: HistoryEntry) => void) {
  const [state, setState] = useState<GenerationState>(INITIAL_STATE)
  const inFlight = useRef<AbortController | null>(null)

  const startRequest = () => {
    inFlight.current?.abort()
    inFlight.current = new AbortController()
    return inFlight.current.signal
  }

  const generate = useCallback(
    async (request: Omit<GenerationRequest, 'sections'>): Promise<GenerationOutcome> => {
      const signal = startRequest()
      const startedAt = performance.now()
      setState({ ...INITIAL_STATE, status: 'loading' })
      try {
        const content = await createGeneration(request, signal)
        if (signal.aborted) return { kind: 'aborted' }
        const entry: HistoryEntry = {
          id: createEntryId(),
          createdAt: new Date().toISOString(),
          request,
          content,
        }
        setState({ ...INITIAL_STATE, status: 'success', entry, durationMs: performance.now() - startedAt })
        onResult(entry)
        return { kind: 'success' }
      } catch (error) {
        // Check the signal too: some cancels surface as other errors, and a stale run must not overwrite state.
        if (isAbort(error) || signal.aborted) return { kind: 'aborted' }
        const apiError = toApiError(error)
        if (apiError.code === 'topic_unclear') {
          // Nothing failed: the idea needs rewording, so go back to idle and let the input show the message.
          setState(INITIAL_STATE)
          return { kind: 'unclear', message: apiError.message, suggestions: readSuggestions(apiError.details) }
        }
        setState({ ...INITIAL_STATE, status: 'error', error: apiError })
        return { kind: 'error' }
      }
    },
    [onResult],
  )

  const regenerate = useCallback(
    async (section: Section) => {
      const entry = state.entry
      if (!entry) return
      const signal = startRequest()
      setState((current) => ({ ...current, error: null, regenerating: section }))
      try {
        const content = await createGeneration({ ...entry.request, sections: [section] }, signal)
        if (signal.aborted) return
        const updated: HistoryEntry = { ...entry, content: { ...entry.content, [section]: content[section] } }
        setState((current) => ({
          ...current,
          status: 'success',
          entry: updated,
          error: null,
          regenerating: null,
          beforeRegenerate: { section, entry },
        }))
        onResult(updated)
      } catch (error) {
        if (isAbort(error) || signal.aborted) return
        // Keep the current result on screen; only the failed section stays as it was.
        setState((current) => ({ ...current, error: toApiError(error), regenerating: null }))
      }
    },
    [state.entry, onResult],
  )

  const restore = useCallback((entry: HistoryEntry) => {
    inFlight.current?.abort()
    setState({ ...INITIAL_STATE, status: 'success', entry })
  }, [])

  /** Puts back the section that the last regenerate replaced. */
  const undoRegenerate = useCallback(() => {
    const previous = state.beforeRegenerate
    if (!previous) return
    setState((current) => ({ ...current, entry: previous.entry, beforeRegenerate: null }))
    onResult(previous.entry)
  }, [state.beforeRegenerate, onResult])

  /** Stops a running request. A first generation goes back to idle; a regeneration keeps the result. */
  const cancel = useCallback(() => {
    inFlight.current?.abort()
    setState((current) => ({
      ...current,
      status: current.status === 'loading' ? 'idle' : current.status,
      regenerating: null,
    }))
  }, [])

  const dismissError = useCallback(() => {
    setState((current) => ({
      ...current,
      error: null,
      status: current.status === 'error' ? 'idle' : current.status,
    }))
  }, [])

  return { ...state, generate, regenerate, restore, undoRegenerate, cancel, dismissError }
}
