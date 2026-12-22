import {
  clearResumeToken,
  getResumeToken,
  withClientIp,
} from '@/lib/resume-token-server'
import axios from 'axios'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const TravelPaymentBodySchema = z.object({
  proposal_number: z.string().min(1, 'proposal_number is required'),
  provider: z.enum(['xchange', 'dlt']),
  method: z.string().min(1).optional(),
})

/**
 * POST /api/travel-insurance/payments
 *
 * Thin BFF proxy for OI's POST /api/v1/travel/payments.
 * Reads the proposal-scoped httpOnly resume token cookie and forwards it as
 * `X-Resume-Token`, along with the server-side Bearer token.
 */
export async function POST(req: NextRequest) {
  if (!process.env.BASE_URL) {
    return NextResponse.json(
      { success: false, message: 'Server configuration error: BASE_URL is not set' },
      { status: 500 }
    )
  }

  let rawBody: unknown
  try {
    rawBody = await req.json()
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid JSON body' },
      { status: 400 }
    )
  }

  const parsed = TravelPaymentBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message || 'Invalid payment request',
      },
      { status: 422 }
    )
  }

  const { proposal_number, provider, method } = parsed.data
  const resumeToken = await getResumeToken(proposal_number)
  const url = `${process.env.BASE_URL}/travel/payments`

  try {
    const response = await axios.post(
      url,
      {
        proposal_number,
        provider,
        ...(method ? { method } : {}),
      },
      {
        headers: withClientIp(
          {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${process.env.BACKEND_TOKEN}`,
            ...(resumeToken ? { 'X-Resume-Token': resumeToken } : {}),
          },
          req
        ),
        validateStatus: () => true,
        timeout: 20_000,
      }
    )

    const res = NextResponse.json(response.data, { status: response.status })
    if (response.status === 404 && resumeToken) {
      clearResumeToken(res, proposal_number)
    }
    return res
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[travel-payments] backend unreachable:', message)
    return NextResponse.json(
      {
        success: false,
        code: 'unavailable',
        message: 'Could not reach the payment service. Please try again.',
      },
      { status: 503 }
    )
  }
}
