import { NextRequest, NextResponse } from 'next/server'
import axios from 'axios'

/**
 * BFF proxy for POST /api/v1/travel/travellers/age-groups/validate
 * Checks each traveller's age and Adult/Child selection before compare.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    if (!body) {
      return NextResponse.json({ error: 'Request body is required' }, { status: 400 })
    }

    const baseUrl = process.env.BASE_URL
    if (!baseUrl) {
      return NextResponse.json({ error: 'BASE_URL is not configured' }, { status: 500 })
    }

    const forwardedFor = req.headers.get('x-forwarded-for')
    const url = `${baseUrl}/travel/travellers/age-groups/validate`
    const backendToken = process.env.BACKEND_TOKEN

    const response = await axios.post(url, body, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(backendToken ? { Authorization: `Bearer ${backendToken}` } : {}),
        ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
      },
      timeout: 15_000,
    })

    return NextResponse.json(response.data, { status: response.status })
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response) {
      return NextResponse.json(error.response.data, { status: error.response.status })
    }
    return NextResponse.json(
      {
        success: false,
        message: 'Age-group validation service unavailable.',
      },
      { status: 503 }
    )
  }
}
