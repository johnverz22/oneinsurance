'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getEcho } from '@/lib/echo'
import type { CtplVehicleClass, CtplPlan, CtplPlanEvent } from '@/types/ctpl-insurance'

// ---------------------------------------------------------------------------
// Timing constants
// ---------------------------------------------------------------------------

/** Hard timeout — give up and show an error if no plans arrive. */
const HARD_TIMEOUT_MS = 30_000
/** Grace period — once the last plan arrives, wait this long for stragglers. */
const GRACE_PERIOD_MS = 20_000
/** Maximum concurrent cache-key fetches. */
const MAX_CONCURRENT_FETCHES = 5

// ---------------------------------------------------------------------------
// Status & error types
// ---------------------------------------------------------------------------

export type CtplCompareStatus = 'idle' | 'loading' | 'partial' | 'ready' | 'error'

export interface CtplCompareError {
  code?: number
  message: string
  /** Field-keyed validation errors from a 422 response. */
  errors?: Record<string, string[]>
}

export interface UseCtplCompareReturn {
  /**
   * Trigger a fresh compare for the given vehicle class.
   * Cancels any in-progress comparison automatically.
   */
  compare: (vehicleClass: CtplVehicleClass) => void
  status: CtplCompareStatus
  plans: CtplPlan[]
  clientRequestId: string | null
  error: CtplCompareError | null
  /** Resets status to idle, clears plans, and cancels timers. */
  reset: () => void
}

// ---------------------------------------------------------------------------
// Deduplication key — prevents duplicate plan cards (v1 bug fix).
// ---------------------------------------------------------------------------

function planKey(plan: CtplPlan): string {
  return `${plan.CarrierCode}::${plan.CarrierPlanCode}`
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useCtplCompare(): UseCtplCompareReturn {
  const [status, setStatus] = useState<CtplCompareStatus>('idle')
  const [plans, setPlans] = useState<CtplPlan[]>([])
  const [clientRequestId, setClientRequestId] = useState<string | null>(null)
  const [error, setError] = useState<CtplCompareError | null>(null)

  // Stable teardown ref — cleaned up on unmount AND before each new compare.
  const cleanupRef = useRef<() => void>(() => {})
  useEffect(() => () => cleanupRef.current(), [])

  const reset = useCallback(() => {
    cleanupRef.current()
    setStatus('idle')
    setPlans([])
    setClientRequestId(null)
    setError(null)
  }, [])

  const compare = useCallback(async (vehicleClass: CtplVehicleClass) => {
    // Cancel any previous run
    cleanupRef.current()

    setStatus('loading')
    setPlans([])
    setClientRequestId(null)
    setError(null)

    // -----------------------------------------------------------------------
    // 1. POST /api/ctpl-insurance/compare-quote → 202 { ClientRequestId, channel }
    // -----------------------------------------------------------------------

    let initRes: Response
    try {
      initRes = await fetch('/api/ctpl-insurance/compare-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ vehicleClass }),
      })
    } catch {
      setStatus('error')
      setError({
        message: 'Unable to connect to the server. Check your connection and try again.',
      })
      return
    }

    const initBody = await initRes.json().catch(() => ({}))

    if (!initRes.ok) {
      setStatus('error')

      // 401 / 403 → attribution-specific message
      if (initRes.status === 401 || initRes.status === 403) {
        setError({
          code: initRes.status,
          message: 'CTPL insurance is not available through this link. Please contact your agent.',
        })
        return
      }

      // 422 → expose field errors
      setError({
        code: initRes.status,
        message: initBody?.message ?? initBody?.error ?? 'Failed to start comparison.',
        errors: initBody?.errors,
      })
      return
    }

    // snake_case (new API) with PascalCase fallback (legacy)
    const clientRequestId: string =
      initBody?.data?.client_request_id ??
      initBody?.ClientRequestId ??
      initBody?.data?.ClientRequestId

    if (!clientRequestId) {
      setStatus('error')
      setError({ message: 'Unexpected response from server: missing client_request_id.' })
      return
    }

    setClientRequestId(clientRequestId)

    // WebSocket channel name falls back to the request id itself
    const wsChannel: string = initBody?.data?.channel ?? clientRequestId

    // -----------------------------------------------------------------------
    // 2. Queue of cache_keys received from WebSocket events
    // -----------------------------------------------------------------------

    let done = false
    let plansReceived = false
    const keyQueue: string[] = []
    let activeFetches = 0

    // Dedup set so we never store the same plan twice
    const seenKeys = new Set<string>()

    // Grace-period timer handle — reset each time a plan arrives
    let graceTimer: ReturnType<typeof setTimeout> | undefined

    function markReady() {
      if (done) return
      done = true
      teardown()
      setStatus('ready')
    }

    function resetGrace() {
      if (graceTimer) clearTimeout(graceTimer)
      graceTimer = setTimeout(markReady, GRACE_PERIOD_MS)
    }

    // -----------------------------------------------------------------------
    // 3. Per-plan fetcher — called for each cache_key
    // -----------------------------------------------------------------------

    async function fetchPlan(cacheKey: string): Promise<void> {
      if (done) return
      activeFetches++
      try {
        const res = await fetch(
          `/api/ctpl-insurance/plans?cacheKey=${encodeURIComponent(cacheKey)}`,
          { headers: { Accept: 'application/json' } }
        )
        if (done) return

        if (!res.ok) {
          // A single plan failure is non-fatal — keep streaming other plans.
          return
        }

        const data = await res.json()
        // Backend may return a plan or an array; normalise to array.
        const incoming: CtplPlan[] = Array.isArray(data) ? data : data ? [data] : []

        const fresh = incoming.filter((p) => {
          const k = planKey(p)
          if (seenKeys.has(k)) return false
          seenKeys.add(k)
          return true
        })

        if (fresh.length > 0) {
          plansReceived = true
          setPlans((prev) => [...prev, ...fresh])
          setStatus('partial')
          resetGrace()
        }
      } finally {
        activeFetches--
        drainQueue()
      }
    }

    function drainQueue() {
      while (keyQueue.length > 0 && activeFetches < MAX_CONCURRENT_FETCHES) {
        const key = keyQueue.shift()!
        fetchPlan(key)
      }
    }

    function enqueue(cacheKey: string) {
      keyQueue.push(cacheKey)
      drainQueue()
    }

    // -----------------------------------------------------------------------
    // 4. Subscribe to WebSocket channel
    // -----------------------------------------------------------------------

    try {
      const echo = getEcho()
      const channel = echo.channel(wsChannel)

      channel.listen('.insurance.plan.received', (e: CtplPlanEvent) => {
        if (done) return
        if (e?.cache_key) enqueue(e.cache_key)
      })

      channel.listen('.insurance.plan.failed', (e: { code: number; message: string }) => {
        if (done) return
        // Only fail hard if we haven't received any plans yet
        if (!plansReceived) {
          done = true
          teardown()
          setError({ code: e.code, message: e.message })
          setStatus('error')
        }
      })
    } catch {
      // Echo unavailable (missing credentials or SSR) — hard timeout will handle it
    }

    // -----------------------------------------------------------------------
    // 5. Hard timeout — 30 s overall
    // -----------------------------------------------------------------------

    const hardTimeout = setTimeout(() => {
      if (done) return
      done = true
      teardown()
      if (!plansReceived) {
        setError({
          code: 504,
          message: 'This is taking longer than expected. Please try again.',
        })
        setStatus('error')
      } else {
        // We already have some plans — surface them rather than showing an error.
        setStatus('ready')
      }
    }, HARD_TIMEOUT_MS)

    // -----------------------------------------------------------------------
    // 6. Teardown — called on unmount, reset, or new compare
    // -----------------------------------------------------------------------

    function teardown() {
      if (graceTimer) clearTimeout(graceTimer)
      clearTimeout(hardTimeout)
      try {
        // Leave only this channel; never disconnect the shared Echo instance.
        getEcho().leave(wsChannel)
      } catch {
        // ignore — Echo may not be initialised in all environments
      }
    }

    cleanupRef.current = () => {
      done = true
      teardown()
    }
  }, [])

  return { compare, status, plans, clientRequestId, error, reset }
}
