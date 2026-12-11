import {
  IgwFullQuoteRequest,
  IgwFullQuoteResponse,
} from '@/utils/mappers/travel-insurance/full-quote'
import { useMutation } from '@tanstack/react-query'
import axios from 'axios'
import { useRef } from 'react'

const FULL_QUOTE_TIMEOUT_MS = 60_000
const FULL_QUOTE_RETRY_DELAYS_MS = [1_000, 2_000]

export interface IdImage {
  fileName: string
  frontId: File
  backId: File
}

function isRequestInProgress409(status: number | undefined, data: any): boolean {
  if (status !== 409) return false
  if (data && typeof data === 'object') {
    if (data.error === 'request_in_progress' || data.code === 'request_in_progress') {
      return true
    }
    if (typeof data.message === 'string' && data.message.includes('request_in_progress')) {
      return true
    }
  }
  return false
}

export function isRetryableFullQuoteError(error: any): boolean {
  if (!error) return false
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return true
  if (!error.response) return true
  const status: number | undefined = error.response?.status
  if (typeof status === 'number' && status >= 500) return true
  return isRequestInProgress409(status, error.response?.data)
}

export function createFullQuoteKeyManager(
  uuidFn: () => string = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : ''
) {
  let lastRetryable: { sig: string; key: string } | null = null
  return {
    getKey(sig: string): string {
      if (lastRetryable && lastRetryable.sig === sig) {
        return lastRetryable.key
      }
      lastRetryable = null
      return uuidFn()
    },
    markRetryable(sig: string, key: string) {
      if (key) lastRetryable = { sig, key }
    },
    clear() {
      lastRetryable = null
    },
  }
}

function buildFullQuoteSignature(fullQuoteRequest: IgwFullQuoteRequest, idImages: IdImage[]): string {
  return JSON.stringify({
    fullQuoteRequest,
    idImages: idImages.map((img) => ({
      fileName: img.fileName,
      front: img.frontId ? `${img.frontId.name}:${img.frontId.size}:${img.frontId.lastModified}` : '',
      back: img.backId ? `${img.backId.name}:${img.backId.size}:${img.backId.lastModified}` : '',
    })),
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Flatten a nested object into FormData using bracket notation
// e.g. { travellers: [{ first_name: 'John' }] }
// becomes travellers[0][first_name] = 'John'
// Booleans become 1/0 — the IGW gateway rejects literal 'true'/'false'
// in multipart bodies.
function flattenToFormData(formData: FormData, obj: any, prefix = '') {
  for (const key in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue
    const value = obj[key]
    const formKey = prefix ? `${prefix}[${key}]` : key

    if (value === null || value === undefined) continue

    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === 'object' && item !== null && !(item instanceof File)) {
          flattenToFormData(formData, item, `${formKey}[${index}]`)
        } else {
          formData.append(`${formKey}[${index}]`, item instanceof File ? item : String(item))
        }
      })
    } else if (typeof value === 'object' && !(value instanceof File)) {
      flattenToFormData(formData, value, formKey)
    } else if (typeof value === 'boolean') {
      formData.append(formKey, value ? '1' : '0')
    } else {
      formData.append(formKey, value instanceof File ? value : String(value))
    }
  }
}

export async function submitFullQuoteWithRetry(
  formData: FormData,
  idempotencyKey: string,
  opts?: {
    retryDelaysMs?: number[]
    timeoutMs?: number
    postFn?: (url: string, data: FormData, config: any) => Promise<{ data: IgwFullQuoteResponse }>
  }
): Promise<{ response: IgwFullQuoteResponse; retryableFailure: boolean }> {
  const retryDelays = opts?.retryDelaysMs ?? FULL_QUOTE_RETRY_DELAYS_MS
  const timeoutMs = opts?.timeoutMs ?? FULL_QUOTE_TIMEOUT_MS
  const postFn = opts?.postFn ?? ((url, data, config) => axios.post(url, data, config))

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      // Do NOT set Content-Type manually — axios sets it with the correct boundary
      const response = await postFn(`/api/travel-insurance/full-quote`, formData, {
        timeout: timeoutMs,
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      })
      return { response: response.data, retryableFailure: false }
    } catch (error: any) {
      const retryable = isRetryableFullQuoteError(error)
      if (retryable && attempt < retryDelays.length) {
        await sleep(retryDelays[attempt])
        continue
      }

      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        return {
          retryableFailure: true,
          response: {
            success: false,
            message:
              'Generating your quote is taking longer than expected. Your details are saved — please try again in a moment.',
          },
        }
      }
      const status: number | undefined = error.response?.status
      const data = error.response?.data
      if (!error.response) {
        return {
          retryableFailure: true,
          response: {
            success: false,
            message: 'We could not reach the server. Check your internet connection and try again.',
          },
        }
      }
      // Backend error bodies ({ success:false, message, errors{} }) are
      // returned to the caller so field errors can be shown in the form.
      if (data && typeof data === 'object' && (data.message || data.errors)) {
        return { retryableFailure: retryable, response: data }
      }
      return {
        retryableFailure: retryable,
        response: {
          success: false,
          message:
            (data && typeof data === 'object' && typeof data.error === 'string' && status !== 500 && data.error) ||
            (status === 401 || status === 403
              ? 'Your session could not be verified. Please refresh the page and try again.'
              : status && status >= 500
                ? 'Our quote service is temporarily unavailable. Please try again in a few minutes.'
                : error.message ?? 'Unexpected error'),
        },
      }
    }
  }

  return {
    retryableFailure: true,
    response: {
      success: false,
      message: 'Our quote service is temporarily unavailable. Please try again in a few minutes.',
    },
  }
}

export function useFullQuoteRequest() {
  const keyManagerRef = useRef(createFullQuoteKeyManager())

  return useMutation({
    mutationFn: async ({
      fullQuoteRequest,
      idImages = [],
    }: {
      fullQuoteRequest: IgwFullQuoteRequest
      idImages?: IdImage[]
    }): Promise<IgwFullQuoteResponse> => {
      const formData = new FormData()

      // Flatten the entire payload directly into FormData (bracket notation)
      flattenToFormData(formData, fullQuoteRequest)

      // Append ID images under custom_field[id_images]
      idImages.forEach((idImage, index) => {
        formData.append(`custom_field[id_images][${index}][file_name]`, idImage.fileName)
        formData.append(`custom_field[id_images][${index}][front_id]`, idImage.frontId)
        formData.append(`custom_field[id_images][${index}][back_id]`, idImage.backId)
      })

      const sig = buildFullQuoteSignature(fullQuoteRequest, idImages)
      const idempotencyKey = keyManagerRef.current.getKey(sig)

      const { response, retryableFailure } = await submitFullQuoteWithRetry(
        formData,
        idempotencyKey
      )

      if (retryableFailure) {
        keyManagerRef.current.markRetryable(sig, idempotencyKey)
      } else {
        keyManagerRef.current.clear()
      }

      return response
    },
    retry: false,
  })
}
