import { handleServerSideAxiosError } from '@/utils/server-side-axios-error-handler'
import axios, { type AxiosError, type AxiosResponse } from 'axios'
import { NextRequest, NextResponse } from 'next/server'

// ---------------------------------------------------------------------------
// Cache-key validation — only safe characters, capped at 128 chars.
// This prevents path traversal and log injection.
// ---------------------------------------------------------------------------

const CACHE_KEY_RE = /^[A-Za-z0-9_.:-]{1,128}$/

// ---------------------------------------------------------------------------
// Retry helper — 3 attempts with exponential back-off.
// Retries on ECONNRESET, ETIMEDOUT, and 5xx responses, which are transient
// during the async compare-quote fan-out window.
// ---------------------------------------------------------------------------

const RETRY_DELAYS_MS = [300, 600, 1_200]
const RETRYABLE_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'ECONNABORTED'])

async function fetchWithRetry(url: string): Promise<AxiosResponse> {
  let lastError: unknown

  for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt++) {
    try {
      const response = await axios.get<unknown>(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${process.env.BACKEND_TOKEN}`,
        },
        timeout: 15_000,
      })
      return response
    } catch (err: unknown) {
      lastError = err

      if (!axios.isAxiosError(err)) break

      const axiosErr = err as AxiosError
      const isRetryable =
        (axiosErr.code && RETRYABLE_CODES.has(axiosErr.code)) ||
        (axiosErr.response && axiosErr.response.status >= 500)

      if (!isRetryable || attempt === RETRY_DELAYS_MS.length - 1) break

      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]))
    }
  }

  throw lastError
}

// ---------------------------------------------------------------------------
// GET ?cacheKey=<key>
//
// Fetches a single plan result from the backend by cache key.
// Called by use-ctpl-compare on each `.insurance.plan.received` WebSocket event.
//
// Security:
//   - cacheKey validated against CACHE_KEY_RE before it touches the URL.
//   - Authorization header comes from env, not the client.
//   - No PII logged.
//   - No `Access-Control-Allow-Origin: *` on this route.
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const cacheKey = searchParams.get('cacheKey')

  if (!cacheKey || !CACHE_KEY_RE.test(cacheKey)) {
    return NextResponse.json(
      { error: 'cacheKey is required and must contain only safe characters (1–128)' },
      { status: 400 }
    )
  }

  try {
    const url = `${process.env.BASE_URL}/quote/compare/${cacheKey}`
    const response = await fetchWithRetry(url)

    return NextResponse.json(response.data, { status: response.status })
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      return handleServerSideAxiosError(error)
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
