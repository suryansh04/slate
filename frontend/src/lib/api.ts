import type { ApiErrorBody, GeneratedContent, GenerationRequest, GenerationResponse } from '../types'

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '')
/** Longer than the backend's worst case (2 attempts x 20 s) plus a ~30 s cold start, so only a hung request hits it. */
const REQUEST_TIMEOUT_MS = 75_000

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly retryAfterSeconds: number | null
  /** Extra data from the server, for example idea suggestions; check its shape before use. */
  readonly details: unknown
  /** When the error happened, so a countdown can be computed from it. */
  readonly occurredAt = Date.now()

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds: number | null = null,
    details: unknown = null,
  ) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
    this.details = details
  }
}

function isApiErrorBody(body: unknown): body is ApiErrorBody {
  return typeof body === 'object' && body !== null && 'error' in body
}

function isGenerationResponse(body: unknown): body is GenerationResponse {
  return (
    typeof body === 'object' && body !== null && 'data' in body && typeof body.data === 'object' && body.data !== null
  )
}

/** The caller's cancel signal plus a timeout, so a hung server can never leave the dialog loading forever. */
function withTimeout(signal?: AbortSignal): AbortSignal | undefined {
  if (!('timeout' in AbortSignal)) return signal
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  if (!signal) return timeout
  return 'any' in AbortSignal ? AbortSignal.any([signal, timeout]) : signal
}

/** Rethrows a user cancel as-is and turns our own timeout into a clear error. Returns for anything else. */
function rethrowCancellation(error: unknown): void {
  if (error instanceof DOMException && error.name === 'AbortError') throw error
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    throw new ApiRequestError(0, 'timeout', 'The server took too long to answer. Try again.')
  }
}

export async function createGeneration(request: GenerationRequest, signal?: AbortSignal): Promise<GeneratedContent> {
  let response: Response
  try {
    response = await fetch(`${API_URL}/api/v1/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: withTimeout(signal),
    })
  } catch (error) {
    rethrowCancellation(error)
    // The free Render instance can take a few seconds to wake up.
    throw new ApiRequestError(
      0,
      'network_error',
      'Slate could not reach the server. It may be waking up. Try again in a few seconds.',
    )
  }

  // A body that is not JSON becomes null; a cancel or timeout while it downloads must stay a cancel.
  const body: unknown = await response.json().catch((error: unknown) => {
    rethrowCancellation(error)
    return null
  })

  if (!response.ok) {
    const retryAfter = Number(response.headers.get('Retry-After'))
    if (isApiErrorBody(body)) {
      throw new ApiRequestError(
        response.status,
        body.error.code,
        body.error.message,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
        body.error.details,
      )
    }
    throw new ApiRequestError(response.status, 'unknown_error', 'Something went wrong. Try again.')
  }

  if (!isGenerationResponse(body)) {
    throw new ApiRequestError(response.status, 'bad_response', 'Slate got an answer it could not read. Try again.')
  }
  return body.data
}

/** Sends a light request so a sleeping server starts to wake up before the first real request. */
export function wakeServer(): void {
  fetch(`${API_URL}/health`).catch(() => undefined)
}
