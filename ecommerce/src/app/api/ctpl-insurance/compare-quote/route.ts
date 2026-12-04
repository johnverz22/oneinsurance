import { getPersistedAgentCode } from '@/lib/agent-code-server'
import { buildCtplComparePayload } from '@/utils/mappers/ctpl-insurance/compare-quote'
import { handleServerSideAxiosError } from '@/utils/server-side-axios-error-handler'
import { CtplVehicleClassSchema } from '@/types/ctpl-insurance'
import axios from 'axios'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

// ---------------------------------------------------------------------------
// Request body schema
// ---------------------------------------------------------------------------

const RequestBodySchema = z.object({
  vehicleClass: CtplVehicleClassSchema,
})

// ---------------------------------------------------------------------------
// POST — initiates an async CTPL compare-quote.
// Returns 202 { ClientRequestId, channel } while insurers are queried.
// The browser subscribes to the WebSocket channel and polls /api/ctpl-insurance/plans.
//
// Security:
//   - AgentCode resolved server-side from the persisted cookie; never trust
//     a client-supplied raw value.
//   - Authorization header forwarded to upstream; never echoed to the client.
//   - No PII logged (body is not logged).
//   - No `Access-Control-Allow-Origin: *` on this route.
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  // 1. Parse and validate request body
  let parsed: z.infer<typeof RequestBodySchema>
  try {
    const raw = await req.json()
    const result = RequestBodySchema.safeParse(raw)
    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid request body', details: result.error.flatten() },
        { status: 400 }
      )
    }
    parsed = result.data
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON' }, { status: 400 })
  }

  // 2. Resolve agent code server-side (cookie → primary fallback)
  const agentCode = await getPersistedAgentCode()

  // 3. Build the backend payload
  const payload = buildCtplComparePayload(parsed.vehicleClass, agentCode)

  // 4. Forward to upstream
  try {
    const url = `${process.env.BASE_URL}/quote/motor/ctpl/compare-quote`

    const response = await axios.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.BACKEND_TOKEN}`,
      },
      timeout: 60_000,
    })

    // Relay upstream status (usually 202 Accepted for async flow)
    return NextResponse.json(response.data, { status: response.status })
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      return handleServerSideAxiosError(error)
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
