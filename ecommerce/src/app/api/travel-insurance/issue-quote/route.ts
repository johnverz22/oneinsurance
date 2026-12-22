import axios from 'axios'
import { NextRequest, NextResponse } from 'next/server'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Per-attempt cap so a hung IGW connection becomes a retryable failure
// instead of stalling the whole retry loop forever.
const ATTEMPT_TIMEOUT_MS = 30_000

/**
 * POST /api/travel-insurance/issue-quote
 *
 * Calls IGW /travel/issue-quote after DLT /sync has confirmed PAID.
 *
 * The IGW records payment via its own DLT webhook — there can be a short lag
 * between DLT confirming PAID to us via /sync and the IGW receiving that
 * notification.  We retry on 400 ("Payment not successful"), on 200 responses
 * with `success: false` (IGW still recording/processing), on any 5xx
 * (transient insurer failure), and on network-level errors with no response.
 * Only deterministic client errors (401/403/404/422, etc.) fail fast.
 *
 * Retry schedule: 2s, 4s, 6s, 8s, 10s, 12s, then 15s×4 → up to ~100s total.
 * The same proposal never issues two policies (IGW idempotent).
 */
export async function POST(req: NextRequest) {
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  if (!body?.proposal_number) {
    return NextResponse.json(
      { success: false, message: 'proposal_number is required' },
      { status: 400 }
    )
  }

  if (body?.payment !== undefined && body?.payment !== null) {
    if (!body.payment.reference) {
      return NextResponse.json(
        { success: false, message: 'payment.reference is required when payment is provided' },
        { status: 400 }
      )
    }

    if (typeof body.payment.reference === 'string' && body.payment.reference.length > 100) {
      return NextResponse.json(
        { success: false, message: 'payment.reference must not exceed 100 characters' },
        { status: 400 }
      )
    }
  }

  // Build the payment object when provided — QR Ph payments omit `payment`
  // because OI uses the payment it confirmed itself.
  let payment: Record<string, string> | undefined
  if (body?.payment?.reference) {
    payment = {
      reference: body.payment.reference,
    }
    if (typeof body.payment.status === 'string' && body.payment.status) {
      payment.status = body.payment.status
    }
    if (typeof body.payment.paid_at === 'string' && body.payment.paid_at) {
      payment.paid_at = body.payment.paid_at
    }
  }

  const requestBody = {
    proposal_number: body.proposal_number,
    ...(payment ? { payment } : {}),
    ...(body.custom_field ? { custom_field: body.custom_field } : {}),
  }

  const url = `${process.env.BASE_URL}/travel/issue-quote`
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${process.env.BACKEND_TOKEN}`,
  }

  // Issue is called ONCE per payment. No retry loop — every answer is forwarded
  // immediately. Retrying issue sends duplicate calls to the insurer and cannot
  // change the outcome after the payment is confirmed.
  //
  // The one exception: a network-level failure (no response at all) may be
  // retried once after a short delay, because the IGW's own idempotency key
  // (derived from proposal_number + payment.reference) guarantees no duplicates.
  const attempt = async () => {
    try {
      const response = await axios.post(url, requestBody, {
        headers,
        timeout: ATTEMPT_TIMEOUT_MS,
      })

      if (response.status === 202) {
        console.log('[issue-quote] 202 background issue', JSON.stringify({ proposal: body.proposal_number }))
        return NextResponse.json(response.data, { status: 202 })
      }

      if (response.data?.success !== false) {
        console.log('[issue-quote] ✓ policy issued', JSON.stringify({
          proposal: body.proposal_number,
          policy_no: response.data?.data?.policy_no,
        }))
        return NextResponse.json(response.data, { status: 200 })
      }

      // 200 success:false — forward as-is
      return NextResponse.json(response.data, { status: 200 })
    } catch (error: any) {
      if (!axios.isAxiosError(error)) {
        return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 })
      }

      const status = error.response?.status ?? 0
      const data = error.response?.data
      const message = data?.message || error.message || 'Issue quote failed'

      console.log('[issue-quote] attempt failed', JSON.stringify({
        proposal: body.proposal_number,
        status,
        message,
        code: data?.code,
        is_timeout: error.code === 'ECONNABORTED',
      }))

      if (status === 0) {
        // Network failure — no response reached the IGW; safe to retry once
        return null
      }

      // Any HTTP response (202, 4xx, 5xx) — forward immediately
      if (
        status === 202 ||
        (status === 409 &&
          (data?.code === 'issue_in_progress' || data?.code === 'request_in_progress'))
      ) {
        return NextResponse.json(data, { status })
      }

      if (status >= 400 && data?.code !== 'payment_not_confirmed') {
        console.error('[issue-quote][SUPPORT-ALERT] issuance failed after payment —',
          JSON.stringify({ proposal_number: body.proposal_number, status, message }))
      }

      return NextResponse.json(
        data && typeof data === 'object' && Object.keys(data).length > 0
          ? data
          : { success: false, message },
        { status: status >= 400 ? status : 502 }
      )
    }
  }

  const result = await attempt()
  if (result !== null) return result

  // Network failure — wait briefly and try once more
  await sleep(3000)
  const retry = await attempt()
  if (retry !== null) return retry

  return NextResponse.json(
    { success: false, message: 'Unable to reach the insurer. Please check the status of your policy.' },
    { status: 502 }
  )
}
