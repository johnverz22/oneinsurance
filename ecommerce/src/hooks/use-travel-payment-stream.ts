'use client'

import { useEffect, useEffectEvent } from 'react'
import { resolveOiStreamUrl } from '@/lib/oi-stream'
import type { TravelPaymentState, TravelPaymentStreamEvent } from '@/types/payment'

const FINAL_STATES = new Set<TravelPaymentState>(['paid', 'expired', 'needs_review'])

interface UseTravelPaymentStreamOptions {
  streamPath: string | null | undefined
  enabled?: boolean
  onEvent: (event: TravelPaymentStreamEvent) => void
  onStreamClosed?: () => void
}

/**
 * Subscribes to `GET /api/v1/travel/payments/{payment_id}/stream`.
 *
 * Unlike compare/issue streams, the payment stream sends the current state
 * once and closes, and the browser reconnects roughly every 3s. `onerror`
 * with `readyState === EventSource.CONNECTING` is normal; only a final
 * event or `EventSource.CLOSED` terminates the subscription.
 */
export function useTravelPaymentStream({
  streamPath,
  enabled = true,
  onEvent,
  onStreamClosed,
}: UseTravelPaymentStreamOptions) {
  const handleEvent = useEffectEvent((ev: TravelPaymentStreamEvent) => {
    onEvent(ev)
  })
  const handleClosed = useEffectEvent(() => {
    onStreamClosed?.()
  })

  useEffect(() => {
    if (!enabled || !streamPath || typeof EventSource === 'undefined') return
    const url = resolveOiStreamUrl(streamPath)
    if (!url) return

    let es: EventSource | null = null
    let closed = false

    const teardown = () => {
      if (closed) return
      closed = true
      try {
        es?.close()
      } catch {
        /* ignore */
      }
      es = null
    }

    try {
      es = new EventSource(url)
    } catch {
      handleClosed()
      return
    }

    const onPaymentEvent = (eventName: TravelPaymentState) => (raw: MessageEvent) => {
      if (closed) return
      let parsed: TravelPaymentStreamEvent | null = null
      if (raw.data) {
        try {
          parsed = JSON.parse(raw.data) as TravelPaymentStreamEvent
        } catch {
          parsed = null
        }
      }
      const payload: TravelPaymentStreamEvent = parsed ?? {
        state: eventName,
        payment_id: '',
        proposal_number: '',
        provider: 'xchange',
        expires_at: null,
        message: '',
      }
      if (FINAL_STATES.has(payload.state)) {
        teardown()
      }
      handleEvent(payload)
    }

    const events: TravelPaymentState[] = [
      'awaiting_payment',
      'processing',
      'paid',
      'expired',
      'rejected',
      'needs_review',
    ]
    for (const name of events) {
      es.addEventListener(name, onPaymentEvent(name))
    }

    es.onerror = () => {
      if (closed || !es) return
      if (es.readyState === EventSource.CLOSED) {
        teardown()
        handleClosed()
      }
      // EventSource.CONNECTING is the normal ~3s reconnect cycle.
    }

    return teardown
  }, [streamPath, enabled])
}
