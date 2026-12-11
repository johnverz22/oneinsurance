import { handleServerSideAxiosError } from '@/utils/server-side-axios-error-handler'
import {
  type IgwCompareQuoteResponse,
  mapIgwResponseToInternal,
} from '@/utils/mappers/travel-insurance/compare-quote'
import axios from 'axios'
import { NextRequest, NextResponse } from 'next/server'

// GET ?id={ClientRequestId} — polls the async compare-quote result.
// Returns 202 while still pending (browser should keep polling / waiting for WS event),
// or the mapped internal plan list on 200.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json(
        { error: 'id query parameter is required' },
        { status: 400 }
      )
    }

    const url = `${process.env.BASE_URL}/travel/compare-quote/${id}`

    const response = await axios.get<IgwCompareQuoteResponse>(url, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.BACKEND_TOKEN}`,
      },
    })

    // Backend returns 202 while insurers are still being queried
    if (response.status === 202) {
      return NextResponse.json(response.data, { status: 202 })
    }

    const mapped = mapIgwResponseToInternal(response.data)
    return NextResponse.json(mapped, { status: 200 })
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      return handleServerSideAxiosError(error)
    }

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}

// POST — legacy synchronous compare-quote (old endpoint, holds connection ~25s).
// Kept for backward compatibility; prefer the init → WebSocket → GET flow.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    if (!body) {
      return NextResponse.json(
        { error: 'Request body is required' },
        { status: 400 }
      )
    }

    const url = `${process.env.BASE_URL}/travel/compare-quote`

    const response = await axios.post<IgwCompareQuoteResponse>(url, body, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.BACKEND_TOKEN}`,
      },
      timeout: 60000,
    })

    const mapped = mapIgwResponseToInternal(response.data)

    return NextResponse.json(mapped, { status: 200 })
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      return handleServerSideAxiosError(error)
    }

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
