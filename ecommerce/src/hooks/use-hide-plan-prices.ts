'use client'

import { useEffect, useState } from 'react'

// Resolved once per page load and shared across all consumers.
let cached: Promise<boolean> | null = null

function fetchHidePlanPrices(): Promise<boolean> {
  cached ??= fetch('/api/feature-flags')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => Boolean(j?.hidePlanPrices))
    .catch(() => false)
  return cached
}

/**
 * Runtime flag (server env HIDE_PLAN_PRICES) — defaults to false so prices
 * show unless explicitly hidden. Fetched once; safe to call anywhere.
 */
export function useHidePlanPrices(): boolean {
  const [hide, setHide] = useState(false)
  useEffect(() => {
    let alive = true
    void fetchHidePlanPrices().then((v) => {
      if (alive) setHide(v)
    })
    return () => {
      alive = false
    }
  }, [])
  return hide
}
