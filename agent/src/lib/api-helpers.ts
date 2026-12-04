import { AxiosError } from 'axios'
import { NextResponse } from 'next/server'
import { NextRequest } from 'next/server'

/** Resolve the backend base URL (server-side only) */
export const BASE_URL =
  process.env.BASE_URL ??
  process.env.NEXT_PUBLIC_BASE_URL ??
  'https://dev-one-insurance.intel-soln.com.ph/api/v1'

/**
 * The canonical origin of this Next.js app (server-only env var).
 * Set APP_URL in .env to the deployed URL (e.g. https://agent.oneinsurance.shop).
 * Cross-origin requests from any other origin will be blocked by the browser.
 */
const APP_URL = process.env.APP_URL ?? 'http://localhost:4000'

/**
 * Build CORS + JSON response headers scoped to this app's origin.
 * Only echoes the request origin back when it matches APP_URL.
 * Any other origin gets an empty Allow-Origin — the browser will block it.
 */
export function buildApiHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') ?? ''
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': origin === APP_URL ? origin : '',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }
}

/**
 * Extract and validate the Authorization header from a request.
 * Returns the token string or null if missing.
 */
export function getAuthToken(req: NextRequest): string | null {
  return req.headers.get('Authorization')
}

/**
 * Map Axios errors to structured NextResponse objects.
 * Preserves the upstream status code and error body.
 */
export function handleAxiosError(error: AxiosError, req: NextRequest): NextResponse {
  const status = error.response?.status ?? 500
  const body = error.response?.data ?? { message: 'Internal server error' }
  return NextResponse.json(body, { status, headers: buildApiHeaders(req) })
}

/** Convenience: 401 Unauthorized */
export function unauthorized(req: NextRequest): NextResponse {
  return NextResponse.json(
    { success: false, message: 'Unauthorized' },
    { status: 401, headers: buildApiHeaders(req) }
  )
}

/**
 * Stream a binary/file download (e.g. CSV) from the upstream API through the BFF,
 * preserving Content-Type and Content-Disposition without parsing or re-encoding.
 */
export async function proxyFileDownload(
  req: NextRequest,
  upstreamPath: string
): Promise<Response> {
  const token = getAuthToken(req)
  if (!token) return unauthorized(req)

  const url = `${BASE_URL}${upstreamPath}${req.nextUrl.search}`

  try {
    const upstream = await fetch(url, {
      headers: {
        Authorization: token,
        Accept: 'text/csv, application/json',
      },
      cache: 'no-store',
    })

    if (!upstream.ok) {
      const raw = await upstream.text()
      let body: unknown = { success: false, message: 'Export failed' }
      try {
        body = JSON.parse(raw)
      } catch {
        if (raw) body = { success: false, message: raw }
      }
      return NextResponse.json(body, {
        status: upstream.status,
        headers: buildApiHeaders(req),
      })
    }

    const headers = new Headers(buildApiHeaders(req))
    headers.set(
      'Content-Type',
      upstream.headers.get('Content-Type') ?? 'text/csv; charset=UTF-8'
    )
    headers.set('Cache-Control', 'no-store')
    const disposition = upstream.headers.get('Content-Disposition')
    if (disposition) headers.set('Content-Disposition', disposition)

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    })
  } catch {
    return NextResponse.json(
      { success: false, message: 'Export failed' },
      { status: 500, headers: buildApiHeaders(req) }
    )
  }
}
