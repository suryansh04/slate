import { useEffect, useState } from 'react'

/**
 * useState that survives a reload, for small user choices (the draft idea, song or film, the tone).
 * isValid checks stored data, because it can be old or edited by hand.
 */
export function useStoredState<T>(key: string, fallback: T, isValid: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
      return isValid(stored) ? stored : fallback
    } catch {
      return fallback
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Storage can be full or blocked (private mode); the value still works for this visit.
    }
  }, [key, value])

  return [value, setValue] as const
}
