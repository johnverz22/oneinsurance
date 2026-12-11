import type { InitCompareQuoteRequest } from '@/utils/mappers/travel-insurance/init-compare-quote'

export interface AgeGroupValidateInsurerResult {
  insurer?: string
  code?: string
  name?: string
  is_valid?: boolean
  age_group?: {
    expected?: string
    sent?: string
  }
}

export interface AgeGroupValidateTravellerResult {
  index?: number
  age?: number
  age_group_is_valid?: boolean
  age_group?: {
    expected?: string
    sent?: string
  }
  insurable_by?: string[]
  insurers?: AgeGroupValidateInsurerResult[]
  not_checked?: boolean
}

export interface AgeGroupValidateResponse {
  success?: boolean
  message?: string
  errors?: Record<string, string[] | string>
  data?: {
    insurers?: Array<string | { code?: string; name?: string }>
    insurable_by?: string[]
    travellers?: AgeGroupValidateTravellerResult[]
    not_checked?: boolean
  }
}

export interface AgeGroupCheckOutcome {
  /** True when user may proceed to compare (including skipped on 429/503/404/network). */
  canProceed: boolean
  /** True when the check actually ran and was not skipped. */
  checked: boolean
  /** Blocking errors keyed by row (`travellers.N.ageGroup` / `travellers.N.dateOfBirth`) or `general`. */
  rowErrors: Record<string, string>
  /** Blocking top-level message (e.g. 422 gateway refusal without field errors). */
  blockingMessage: string | null
  /** Non-blocking warnings (e.g. insurer missing from row's insurable_by, empty insurable_by, empty insurers). */
  warnings: string[]
}

const INSURER_LABELS: Record<string, string> = {
  MIC: 'Malayan',
  MALAYAN: 'Malayan',
  OONA: 'Oona',
}

function insurerName(codeOrObj: string | { code?: string; name?: string }): string {
  if (typeof codeOrObj === 'string') {
    return INSURER_LABELS[codeOrObj.toUpperCase()] || codeOrObj
  }
  if (codeOrObj.name) return codeOrObj.name
  if (codeOrObj.code) return INSURER_LABELS[codeOrObj.code.toUpperCase()] || codeOrObj.code
  return 'Insurer'
}

function insurerCode(codeOrObj: string | { code?: string; name?: string }): string {
  return typeof codeOrObj === 'string' ? codeOrObj : codeOrObj.code || codeOrObj.name || ''
}

function expectedGroupLabel(expected?: string): string {
  if (!expected) return 'in another age group'
  return expected.toLowerCase() === 'adult' ? 'an Adult' : 'a Child'
}

/**
 * Pure interpreter for POST /api/v1/travel/travellers/age-groups/validate responses
 * per Step 7 FE change note.
 */
export function interpretAgeGroupValidation(
  status: number,
  body: AgeGroupValidateResponse | null | undefined
): AgeGroupCheckOutcome {
  // Never block on 429, 503, or 404 (route not yet deployed)
  if (status === 429 || status === 503 || status === 404 || status >= 500) {
    return {
      canProceed: true,
      checked: false,
      rowErrors: {},
      blockingMessage: null,
      warnings: [],
    }
  }

  // 422: field errors or gateway message
  if (status === 422) {
    const rowErrors: Record<string, string> = {}
    const rawErrors = body?.errors ?? {}
    for (const [key, val] of Object.entries(rawErrors)) {
      const msg = Array.isArray(val) ? val[0] : String(val)
      if (!msg) continue
      const dobMatch = key.match(/^travellers\.(\d+)\.date_of_birth$/)
      if (dobMatch) {
        rowErrors[`travellers.${dobMatch[1]}.dateOfBirth`] = msg
        continue
      }
      const agMatch = key.match(/^travellers\.(\d+)\.age_group$/)
      if (agMatch) {
        rowErrors[`travellers.${agMatch[1]}.ageGroup`] = msg
        continue
      }
      rowErrors[key] = msg
    }

    return {
      canProceed: false,
      checked: true,
      rowErrors,
      blockingMessage:
        Object.keys(rowErrors).length === 0
          ? body?.message || 'Please check your traveler details.'
          : null,
      warnings: [],
    }
  }

  const data = body?.data
  if (!data || data.not_checked) {
    return {
      canProceed: true,
      checked: false,
      rowErrors: {},
      blockingMessage: null,
      warnings: [],
    }
  }

  const rowErrors: Record<string, string> = {}
  const warnings: string[] = []

  const allInsurers = data.insurers ?? []
  if (allInsurers.length === 0) {
    warnings.push('No insurer serves this trip.')
  } else if (Array.isArray(data.insurable_by) && data.insurable_by.length === 0) {
    warnings.push('No plan can be bought for this party.')
  }

  const rows = data.travellers ?? []
  rows.forEach((row, i) => {
    const rowIdx = typeof row.index === 'number' ? row.index : i

    if (row.not_checked) {
      return
    }

    // Block only when age_group_is_valid is explicitly false
    if (row.age_group_is_valid === false) {
      const failingInsurer = row.insurers?.find((ins) => ins.age_group?.expected)
      const expected = failingInsurer?.age_group?.expected ?? row.age_group?.expected
      const agePart = typeof row.age === 'number' ? `At ${row.age} on departure, ` : ''
      rowErrors[`travellers.${rowIdx}.ageGroup`] = `${agePart}this traveler is ${expectedGroupLabel(expected)}.`
    }

    // Warn (don't block) when an insurer is missing from a row's insurable_by
    if (allInsurers.length > 0 && Array.isArray(row.insurable_by)) {
      const rowSet = new Set(row.insurable_by.map((c) => c.toUpperCase()))
      for (const ins of allInsurers) {
        const code = insurerCode(ins).toUpperCase()
        if (code && !rowSet.has(code)) {
          warnings.push(`${insurerName(ins)} plans will be view-only for Traveler ${rowIdx + 1}.`)
        }
      }
    }

    // Also warn (don't block) when per-insurer is_valid is false (e.g. insurer age band mismatch)
    if (row.age_group_is_valid !== false && Array.isArray(row.insurers)) {
      for (const ins of row.insurers) {
        if (ins.is_valid === false) {
          warnings.push(`${insurerName(ins)} plans will be view-only for Traveler ${rowIdx + 1}.`)
        }
      }
    }
  })

  return {
    canProceed: Object.keys(rowErrors).length === 0,
    checked: true,
    rowErrors,
    blockingMessage: null,
    warnings: Array.from(new Set(warnings)),
  }
}

/**
 * Calls the BFF age-group validation endpoint.
 * Never throws or blocks on network / 429 / 503 / 404 errors.
 */
export async function validateTravellerAgeGroups(
  payload: InitCompareQuoteRequest,
  signal?: AbortSignal
): Promise<AgeGroupCheckOutcome> {
  try {
    const res = await fetch('/api/travel-insurance/age-groups/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
    const body = (await res.json().catch(() => null)) as AgeGroupValidateResponse | null
    return interpretAgeGroupValidation(res.status, body)
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return {
      canProceed: true,
      checked: false,
      rowErrors: {},
      blockingMessage: null,
      warnings: [],
    }
  }
}
