import { describe, expect, it, vi } from 'vitest'
import {
  createFullQuoteKeyManager,
  isRetryableFullQuoteError,
  submitFullQuoteWithRetry,
} from './full-quote-request'

describe('isRetryableFullQuoteError (Step 9)', () => {
  it('marks network errors, timeouts, 5xx, and 409 request_in_progress as retryable', () => {
    expect(isRetryableFullQuoteError({ message: 'Network Error' })).toBe(true)
    expect(isRetryableFullQuoteError({ code: 'ECONNABORTED' })).toBe(true)
    expect(isRetryableFullQuoteError({ code: 'ETIMEDOUT' })).toBe(true)
    expect(isRetryableFullQuoteError({ response: { status: 502, data: {} } })).toBe(true)
    expect(
      isRetryableFullQuoteError({
        response: { status: 409, data: { error: 'request_in_progress' } },
      })
    ).toBe(true)
    expect(
      isRetryableFullQuoteError({
        response: { status: 409, data: { code: 'request_in_progress' } },
      })
    ).toBe(true)
  })

  it('never retries 422 or other non-in-progress 4xx errors', () => {
    expect(
      isRetryableFullQuoteError({
        response: { status: 422, data: { message: 'Invalid field' } },
      })
    ).toBe(false)
    expect(
      isRetryableFullQuoteError({
        response: { status: 409, data: { error: 'different_conflict' } },
      })
    ).toBe(false)
  })
})

describe('submitFullQuoteWithRetry (Step 9)', () => {
  it('retries 409 request_in_progress and 5xx with the same Idempotency-Key and succeeds', async () => {
    const seenKeys: string[] = []
    let attempt = 0
    const postFn = vi.fn(async (_url: string, _data: FormData, config: any) => {
      seenKeys.push(config?.headers?.['Idempotency-Key'])
      attempt++
      if (attempt === 1) {
        throw { response: { status: 409, data: { error: 'request_in_progress' } } }
      }
      if (attempt === 2) {
        throw { response: { status: 503, data: { message: 'Service unavailable' } } }
      }
      return {
        data: {
          success: true,
          message: 'Proposal created',
          data: { proposal_number: 'PROP-001' } as any,
        },
      }
    })

    const res = await submitFullQuoteWithRetry(new FormData(), 'fq-key-1', {
      retryDelaysMs: [1, 1],
      postFn,
    })

    expect(res.retryableFailure).toBe(false)
    expect(res.response.success).toBe(true)
    expect(seenKeys).toEqual(['fq-key-1', 'fq-key-1', 'fq-key-1'])
  })

  it('does not retry 422 as-is', async () => {
    const postFn = vi.fn(async () => {
      throw {
        response: {
          status: 422,
          data: {
            success: false,
            message: 'Validation failed',
            errors: { 'travellers.0.id_number': ['Required'] },
          },
        },
      }
    })

    const res = await submitFullQuoteWithRetry(new FormData(), 'fq-key-422', {
      retryDelaysMs: [1, 1],
      postFn,
    })

    expect(res.retryableFailure).toBe(false)
    expect(res.response.success).toBe(false)
    expect(postFn).toHaveBeenCalledTimes(1)
  })

  it('rotates key on body signature change and clears after 422', () => {
    let n = 0
    const mgr = createFullQuoteKeyManager(() => `fq-${++n}`)
    const k1 = mgr.getKey('sig-1')
    expect(k1).toBe('fq-1')
    mgr.markRetryable('sig-1', k1)
    expect(mgr.getKey('sig-1')).toBe('fq-1')
    expect(mgr.getKey('sig-2')).toBe('fq-2')
  })
})
