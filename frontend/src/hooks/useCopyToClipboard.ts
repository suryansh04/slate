import { useCallback, useEffect, useRef, useState } from 'react'

const RESET_AFTER_MS = 1600

type CopyResult = { key: string; ok: boolean } | null

/**
 * Copies text and remembers, for a moment, which item was copied (or failed), so the UI can say
 * "Copied" next to the right button. One item at a time: copying another replaces the result.
 */
export function useCopyToClipboard() {
  const [result, setResult] = useState<CopyResult>(null)
  const resetTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(resetTimer.current), [])

  const copy = useCallback(async (text: string, key: string) => {
    let ok = true
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Blocked clipboard permission or an insecure context (plain-http LAN testing).
      ok = false
    }
    setResult({ key, ok })
    window.clearTimeout(resetTimer.current)
    resetTimer.current = window.setTimeout(() => setResult(null), RESET_AFTER_MS)
  }, [])

  const stateOf = (key: string): 'idle' | 'copied' | 'failed' =>
    result?.key === key ? (result.ok ? 'copied' : 'failed') : 'idle'

  return { copy, stateOf, lastResult: result }
}
