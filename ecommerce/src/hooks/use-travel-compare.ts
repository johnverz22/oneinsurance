'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getEcho } from '@/lib/echo'
import { TravelInsuranceApiResponse } from '@/types/plan'
import {
  type IgwCompareQuoteResponse,
  mapIgwResponseToInternal,
} from '@/utils/mappers/travel-insurance/compare-quote'
import { InitCompareQuoteRequest } from '@/utils/mappers/travel-insurance/init-compare-quote'

const MAX_WAIT_MS = 60_000 // give up after 60 s
const POLL_DELAYS_MS = [300, 500, 700, 1_000, 1_000, 1_500, 2_000]
const INIT_TIMEOUT_MS = 20_000
const INIT_RETRY_DELAYS_MS = [1_000, 2_000] // 3 attempts total

function isRetryableInitStatus(status: number): boolean {
  return status === 409 || status >= 500
}

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export type TravelCompareStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface TravelCompareError {
  code?: number
  message: string
  /** Field-keyed validation errors returned by a 422 from compare-quote init. */
  errors?: Record<string, string[]>
  /** User-facing field errors mapped from 422 keys (e.g. `travellers.1.dateOfBirth`). */
  mappedFieldErrors?: Record<string, string>
}

export function mapCompare422Errors(
  errors?: Record<string, string[]>
): { banner?: string; fieldErrors: Record<string, string> } {
  if (!errors) return { fieldErrors: {} }
  const fieldErrors: Record<string, string> = {}
  let banner: string | undefined

  for (const [key, messages] of Object.entries(errors)) {
    const firstMsg = messages?.[0]
    if (!firstMsg) continue

    const dobMatch = key.match(/^travellers\.(\d+)\.date_of_birth$/)
    if (dobMatch) {
      const idx = Number(dobMatch[1])
      fieldErrors[`travellers.${idx}.dateOfBirth`] = 'Birth date must be before today'
      continue
    }

    if (key === 'travellers') {
      const msg = firstMsg.toLowerCase()
      if (msg.includes('lead') || msg.includes('principal')) {
        fieldErrors['travellers.lead'] = firstMsg
        banner = firstMsg
      } else {
        banner = banner ?? 'Check your travellers'
      }
      continue
    }

    if (key === 'party_type') {
      banner = banner ?? 'Check your travellers'
      continue
    }

    fieldErrors[key] = firstMsg
  }

  return { banner, fieldErrors }
}

export interface UseTravelCompareReturn {
  compare: (payload: InitCompareQuoteRequest) => void
  status: TravelCompareStatus
  cards: TravelInsuranceApiResponse | null
  clientRequestId: string | null
  error: TravelCompareError | null
}

export interface CompareInitAttemptResult {
  aborted?: boolean
  networkError?: boolean
  timedOut?: boolean
  ok?: boolean
  status?: number
  body?: any
  retryable?: boolean
}

export function createCompareKeyManager(
  uuidFn: () => string = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : ''
) {
  let lastRetryable: { body: string; key: string } | null = null

  return {
    getKey(bodyStr: string): string {
      if (lastRetryable && lastRetryable.body === bodyStr) {
        return lastRetryable.key
      }
      lastRetryable = null
      return uuidFn()
    },
    markRetryable(bodyStr: string, key: string) {
      if (key) {
        lastRetryable = { body: bodyStr, key }
      }
    },
    clear() {
      lastRetryable = null
    },
  }
}

export async function postCompareInitWithRetry(
  bodyStr: string,
  idempotencyKey: string,
  opts?: {
    signal?: AbortSignal
    retryDelaysMs?: number[]
    timeoutMs?: number
    fetchFn?: typeof fetch
  }
): Promise<CompareInitAttemptResult> {
  const retryDelays = opts?.retryDelaysMs ?? INIT_RETRY_DELAYS_MS
  const timeoutMs = opts?.timeoutMs ?? INIT_TIMEOUT_MS
  const fetchFn = opts?.fetchFn ?? fetch

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    if (opts?.signal?.aborted) return { aborted: true }

    const attemptController = new AbortController()
    let timedOut = false
    const onOuterAbort = () => attemptController.abort()
    opts?.signal?.addEventListener('abort', onOuterAbort, { once: true })
    const timer = setTimeout(() => {
      timedOut = true
      attemptController.abort()
    }, timeoutMs)

    let initRes: Response
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      }
      if (idempotencyKey) {
        headers['Idempotency-Key'] = idempotencyKey
      }
      initRes = await fetchFn('/api/travel-insurance/init-compare', {
        method: 'POST',
        headers,
        body: bodyStr,
        signal: attemptController.signal,
      })
    } catch {
      clearTimeout(timer)
      opts?.signal?.removeEventListener('abort', onOuterAbort)
      if (opts?.signal?.aborted) return { aborted: true }
      if (attempt < retryDelays.length) {
        const woke = await sleepWithAbort(retryDelays[attempt], opts?.signal ?? new AbortController().signal)
        if (!woke) return { aborted: true }
        continue
      }
      return { networkError: true, timedOut, retryable: true }
    }

    clearTimeout(timer)
    opts?.signal?.removeEventListener('abort', onOuterAbort)
    if (opts?.signal?.aborted) return { aborted: true }

    const initBody = await initRes.json().catch(() => null)
    if (initRes.ok) {
      return { ok: true, status: initRes.status, body: initBody }
    }

    const retryable = isRetryableInitStatus(initRes.status)
    if (retryable && attempt < retryDelays.length) {
      const woke = await sleepWithAbort(retryDelays[attempt], opts?.signal ?? new AbortController().signal)
      if (!woke) return { aborted: true }
      continue
    }

    return { ok: false, status: initRes.status, body: initBody, retryable }
  }

  return { networkError: true, retryable: true }
}

export function resolveCompareStreamUrl(
  streamPath?: string | null,
  baseUrl: string | undefined = process.env.NEXT_PUBLIC_BASE_URL
): string | null {
  if (!streamPath || typeof streamPath !== 'string') return null
  const trimmed = streamPath.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (!trimmed.startsWith('/')) return null
  if (baseUrl) {
    try {
      return new URL(trimmed, baseUrl).toString()
    } catch {
      return `${baseUrl.replace(/\/+$/, '')}${trimmed}`
    }
  }
  return trimmed
}

export function useTravelCompare(): UseTravelCompareReturn {
  const [status, setStatus] = useState<TravelCompareStatus>('idle')
  const [cards, setCards] = useState<TravelInsuranceApiResponse | null>(null)
  const [clientRequestId, setClientRequestId] = useState<string | null>(null)
  const [error, setError] = useState<TravelCompareError | null>(null)

  const cleanupRef = useRef<() => void>(() => {})
  const keyManagerRef = useRef(createCompareKeyManager())
  useEffect(() => () => cleanupRef.current(), [])

  const compare = useCallback(async (payload: InitCompareQuoteRequest) => {
    cleanupRef.current()

    const initController = new AbortController()
    cleanupRef.current = () => {
      initController.abort()
    }

    setStatus('loading')
    setCards(null)
    setError(null)
    setClientRequestId(null)

    const bodyStr = JSON.stringify(payload)
    const idempotencyKey = keyManagerRef.current.getKey(bodyStr)

    const initOutcome = await postCompareInitWithRetry(bodyStr, idempotencyKey, {
      signal: initController.signal,
    })

    if (initOutcome.aborted) return

    if (initOutcome.networkError) {
      keyManagerRef.current.markRetryable(bodyStr, idempotencyKey)
      setStatus('error')
      setError({
        code: initOutcome.timedOut ? 504 : undefined,
        message: initOutcome.timedOut
          ? 'The comparison request timed out. Please try again.'
          : 'Unable to connect to the server. Check your connection and try again.',
      })
      return
    }

    const initBody = initOutcome.body

    if (!initOutcome.ok) {
      if (initOutcome.retryable) {
        keyManagerRef.current.markRetryable(bodyStr, idempotencyKey)
      } else {
        // Never reuse a key after 422 or other non-retryable 4xx
        keyManagerRef.current.clear()
      }
      const statusCode = initOutcome.status ?? 500
      const mapped = statusCode === 422 ? mapCompare422Errors(initBody?.errors) : undefined
      setStatus('error')
      setError({
        code: statusCode,
        message:
          mapped?.banner ??
          initBody?.message ??
          initBody?.error ??
          'Failed to start comparison.',
        errors: initBody?.errors,
        mappedFieldErrors: mapped?.fieldErrors,
      })
      return
    }

    keyManagerRef.current.clear()

    // snake_case per api_docs_latest/compare-quote-flat-payload-fe.md;
    // ClientRequestId kept as a fallback while the backend rolls out.
    const id: string = initBody?.data?.client_request_id ?? initBody?.data?.ClientRequestId
    if (!id) {
      setStatus('error')
      setError({ message: 'Unexpected response from server: missing client_request_id.' })
      return
    }

    setClientRequestId(id)

    let done = false
    let ready = false
    let pollTimer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0

    const schedulePoll = () => {
      if (done || ready) return
      pollTimer = setTimeout(async () => {
        await fetchResult()
        if (!done && !ready) schedulePoll()
      }, POLL_DELAYS_MS[Math.min(attempt++, POLL_DELAYS_MS.length - 1)])
    }

    const fetchResult = async () => {
      if (done) return
      let r: Response
      try {
        r = await fetch(`/api/travel-insurance/compare-quote?id=${id}`, {
          headers: { Accept: 'application/json' },
        })
      } catch {
        return
      }

      if (r.status === 202) return

      const j = await r.json()

      if (r.ok) {
        if (ready || done) return
        ready = true
        teardown()
        setCards(j)
        setStatus('ready')
      } else if (!ready && !done) {
        done = true
        teardown()
        setError({ code: r.status, message: j?.message ?? 'Failed to retrieve quotes.' })
        setStatus('error')
      }
    }

    // SSE compare stream: built and ready, but the stage build keeps the
    // WebSocket path until the backend sends a go-ahead note (a server setting
    // must be changed before many streams can be open simultaneously).
    // Once the go-ahead arrives, flip COMPARE_STREAM_ENABLED to true.
    // The stream_path value is preserved in initBody so the switch is instant.
    const COMPARE_STREAM_ENABLED = false
    const streamUrl = COMPARE_STREAM_ENABLED
      ? (resolveCompareStreamUrl(initBody?.data?.stream_url) ??
         resolveCompareStreamUrl(initBody?.data?.stream_path))
      : null

    let eventSource: EventSource | null = null
    if (streamUrl && typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(streamUrl)
        const onPlanEvent = (ev: Event) => {
          if (ready || done) return
          const rawData = (ev as MessageEvent)?.data
          if (typeof rawData === 'string' && rawData.trim().startsWith('{')) {
            try {
              const parsed = JSON.parse(rawData) as IgwCompareQuoteResponse
              if (Array.isArray(parsed?.data)) {
                ready = true
                teardown()
                setCards(mapIgwResponseToInternal(parsed) as unknown as TravelInsuranceApiResponse)
                setStatus('ready')
                return
              }
            } catch {
              // fall through to fetchResult()
            }
          }
          void fetchResult()
        }
        eventSource.addEventListener('completed', onPlanEvent)
        eventSource.addEventListener('ready', onPlanEvent)
        eventSource.addEventListener('plan.received', onPlanEvent)
        eventSource.addEventListener('message', onPlanEvent)
        eventSource.addEventListener('failed', (ev) => {
          if (ready || done) return
          done = true
          teardown()
          let msg = 'Failed to retrieve quotes.'
          let code: number | undefined
          try {
            const parsed = JSON.parse((ev as MessageEvent).data)
            if (parsed?.message) msg = parsed.message
            if (typeof parsed?.code === 'number') code = parsed.code
          } catch { /* ignore non-JSON */ }
          setError({ code, message: msg })
          setStatus('error')
        })
        // If SSE closes or stalls, fall back to polling immediately.
        // We don't distinguish CLOSED vs CONNECTING here — either way, the
        // stream isn't delivering results, so start polling.
        eventSource.onerror = () => {
          if (ready || done) return
          eventSource?.close()
          eventSource = null
          schedulePoll()
        }
      } catch {
        eventSource = null
      }
    }

    // WebSocket + polling path — primary until COMPARE_STREAM_ENABLED is true.
    // Also runs when eventSource failed to construct.
    let wsChannel: string | null = null
    if (!eventSource) {
      const channelName: string = initBody?.data?.channel ?? id
      wsChannel = channelName
      try {
        const echo = getEcho()
        const channel = echo.channel(channelName)

        channel.listen('.insurance.plan.received', () => {
          if (ready || done) return
          void fetchResult()
        })

        channel.listen('.insurance.plan.failed', (e: { code: number; message: string }) => {
          if (ready || done) return
          done = true
          teardown()
          setError({ code: e.code, message: e.message })
          setStatus('error')
        })
      } catch {
        // Echo unavailable (missing credentials or SSR) — polling handles it
      }

      void fetchResult()
      schedulePoll()
    }

    const timeout = setTimeout(() => {
      done = true
      teardown()
      if (!ready) {
        setError({ code: 504, message: 'Timed out waiting for quotes. Please try again.' })
        setStatus('error')
      }
    }, MAX_WAIT_MS)

    function teardown() {
      if (pollTimer) clearTimeout(pollTimer)
      clearTimeout(timeout)
      if (eventSource) {
        eventSource.close()
        eventSource = null
      }
      if (wsChannel) {
        try {
          getEcho().leave(wsChannel)
        } catch {
          // ignore
        }
      }
    }

    cleanupRef.current = () => {
      done = true
      teardown()
    }
  }, [])

  return { compare, status, cards, clientRequestId, error }
}
