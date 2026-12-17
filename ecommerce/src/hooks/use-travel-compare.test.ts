import { describe, expect, it, vi } from 'vitest'
import {
  createCompareKeyManager,
  mapCompare422Errors,
  postCompareInitWithRetry,
  resolveCompareStreamUrl,
} from './use-travel-compare'

describe('mapCompare422Errors', () => {
  it('maps travellers.1.date_of_birth to row 2 (index 1) dateOfBirth error', () => {
    const res = mapCompare422Errors({
      'travellers.1.date_of_birth': [
        'The travellers.1.date_of_birth field must be a date before today.',
      ],
    })
    expect(res.fieldErrors['travellers.1.dateOfBirth']).toBe(
      'Birth date must be before today'
    )
  })

  it('maps party_type and generic travellers errors to Check your travellers banner', () => {
    const res = mapCompare422Errors({
      party_type: ['A trip with one traveller is an Individual party.'],
    })
    expect(res.banner).toBe('Check your travellers')
  })

  it('maps lead error on travellers to travellers.lead', () => {
    const res = mapCompare422Errors({
      travellers: ['Exactly one traveller must be the lead.'],
    })
    expect(res.fieldErrors['travellers.lead']).toBe(
      'Exactly one traveller must be the lead.'
    )
    expect(res.banner).toBe('Exactly one traveller must be the lead.')
  })
})

describe('createCompareKeyManager (Step 9)', () => {
  it('generates a new UUID per submit, reuses only for identical retryable body, and rotates on body change', () => {
    let counter = 0
    const mgr = createCompareKeyManager(() => `uuid-${++counter}`)

    const k1 = mgr.getKey('{"a":1}')
    expect(k1).toBe('uuid-1')

    // Marked retryable -> same body reuses same key
    mgr.markRetryable('{"a":1}', k1)
    expect(mgr.getKey('{"a":1}')).toBe('uuid-1')

    // Body changed -> new key
    const k2 = mgr.getKey('{"a":2}')
    expect(k2).toBe('uuid-2')

    // Cleared (e.g. after 422 or success) -> new key even for same body
    mgr.markRetryable('{"a":2}', k2)
    mgr.clear()
    expect(mgr.getKey('{"a":2}')).toBe('uuid-3')
  })
})

describe('postCompareInitWithRetry (Step 9)', () => {
  it('retries 409 and 5xx with the exact same Idempotency-Key and succeeds', async () => {
    const seenKeys: string[] = []
    const statuses = [409, 503, 202]
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>
      seenKeys.push(headers['Idempotency-Key'])
      const status = statuses.shift() ?? 200
      return new Response(JSON.stringify({ data: { client_request_id: 'req-123' } }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as unknown as typeof fetch

    const res = await postCompareInitWithRetry('{"slug":"travel-insurance"}', 'key-abc', {
      retryDelaysMs: [1, 1],
      fetchFn: fetchMock,
    })

    expect(res.ok).toBe(true)
    expect(res.status).toBe(202)
    expect(seenKeys).toEqual(['key-abc', 'key-abc', 'key-abc'])
  })

  it('retries network errors with the same Idempotency-Key', async () => {
    const seenKeys: string[] = []
    let calls = 0
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>
      seenKeys.push(headers['Idempotency-Key'])
      calls++
      if (calls === 1) throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify({ data: { client_request_id: 'req-456' } }), {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as unknown as typeof fetch

    const res = await postCompareInitWithRetry('{"slug":"travel-insurance"}', 'key-net', {
      retryDelaysMs: [1, 1],
      fetchFn: fetchMock,
    })

    expect(res.ok).toBe(true)
    expect(seenKeys).toEqual(['key-net', 'key-net'])
  })

  it('never retries a 422 as-is', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({ message: 'Validation failed', errors: { party_type: ['Invalid'] } }),
        { status: 422, headers: { 'Content-Type': 'application/json' } }
      )
    }) as unknown as typeof fetch

    const res = await postCompareInitWithRetry('{"slug":"travel-insurance"}', 'key-422', {
      retryDelaysMs: [1, 1],
      fetchFn: fetchMock,
    })

    expect(res.ok).toBe(false)
    expect(res.status).toBe(422)
    expect(res.retryable).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('resolveCompareStreamUrl (#20 SSE)', () => {
  it('resolves relative stream_path against baseUrl origin without doubling /api/v1 and passes through absolute URLs', () => {
    expect(
      resolveCompareStreamUrl('/api/v1/travel/compare-quote/123/stream', 'https://api.example.com/api/v1')
    ).toBe('https://api.example.com/api/v1/travel/compare-quote/123/stream')
    expect(
      resolveCompareStreamUrl('https://stream.example.com/events')
    ).toBe('https://stream.example.com/events')
    expect(resolveCompareStreamUrl('/api/stream', '')).toBe('/api/stream')
    expect(resolveCompareStreamUrl('')).toBeNull()
    expect(resolveCompareStreamUrl('invalid-path')).toBeNull()
  })
})
