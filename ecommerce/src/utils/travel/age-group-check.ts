import type { InitCompareQuoteRequest } from '@/utils/mappers/travel-insurance/init-compare-quote'
import type { PartyType } from '@/types/travel-insurance/travellers'

export interface AgeGroupValidateInsurerResult {
  insurer?: string | { code?: string; name?: string }
  code?: string
  name?: string
  is_valid?: boolean
  insurable_age?: {
    status?: string
    min_age?: number | null
    max_age?: number | null
    message?: string | null
  }
  age_group?: {
    status?: string
    expected?: string | null
    adult_min_age?: number | null
    sent?: string
    message?: string | null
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
  /**
   * Row indexes (backend request order, principal first) for which at least one insurer
   * will not offer a plan, so some plans are view only for that traveller.
   * Only meaningful when `checked` is true.
   */
  viewOnlyRows?: number[]
}

const INSURER_LABELS: Record<string, string> = {
  MIC: 'Malayan',
  MALAYAN: 'Malayan',
  OONA: 'Oona',
}

type InsurerRef = string | { code?: string; name?: string } | AgeGroupValidateInsurerResult

function insurerName(codeOrObj: InsurerRef): string {
  if (typeof codeOrObj === 'string') {
    return INSURER_LABELS[codeOrObj.toUpperCase()] || codeOrObj
  }
  if ('insurer' in codeOrObj && codeOrObj.insurer) {
    return insurerName(codeOrObj.insurer)
  }
  if (codeOrObj.name) return codeOrObj.name
  if (codeOrObj.code) return INSURER_LABELS[codeOrObj.code.toUpperCase()] || codeOrObj.code
  return 'Insurer'
}

function insurerCode(codeOrObj: InsurerRef): string {
  if (typeof codeOrObj === 'string') return codeOrObj
  if ('insurer' in codeOrObj && codeOrObj.insurer) {
    return insurerCode(codeOrObj.insurer)
  }
  return codeOrObj.code || codeOrObj.name || ''
}

function expectedGroupLabel(expected?: string | null): string {
  if (!expected) return 'in another age group'
  return expected.toLowerCase() === 'adult' ? 'an Adult' : 'a Child'
}

function formatUninsurableWarning(
  ins: InsurerRef,
  rowIdx: number,
  ownMessage: string | null | undefined,
  partyType: PartyType,
  travellerCount: number
): string {
  const name = insurerName(ins)
  const suffix =
    partyType === 'individual'
      ? travellerCount > 1
        ? `${name} won't cover this traveller, but may still offer plans for the others.`
        : `${name} won't offer plans for this traveller.`
      : `${name} won't offer plans for this party.`

  if (ownMessage) {
    const trimmed = ownMessage.trim()
    const withPeriod = trimmed.endsWith('.') ? trimmed : `${trimmed}.`
    return `${withPeriod} ${suffix}`
  }
  return `Traveller ${rowIdx + 1} is not insurable: ${suffix}`
}

/**
 * Pure interpreter for POST /api/v1/travel/travellers/age-groups/validate responses
 * per travel-fe-contract.md §0 & Step 18.
 */
export function interpretAgeGroupValidation(
  status: number,
  body: AgeGroupValidateResponse | null | undefined,
  partyType: PartyType = 'individual'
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
          ? body?.message || 'Please check your traveller details.'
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
  const viewOnlyRows = new Set<number>()

  const rows = data.travellers ?? []

  // Live API returns `data.insurable_by` + per-traveller `insurers[].insurer`
  // rather than a top-level `data.insurers` array. Derive the insurer list from
  // `data.insurers` when present, or fall back to `travellers[].insurers` /
  // `data.insurable_by`.
  let allInsurers: InsurerRef[] = []
  if (Array.isArray(data.insurers)) {
    allInsurers = data.insurers
  } else {
    const seen = new Map<string, InsurerRef>()
    for (const row of rows) {
      for (const ins of row.insurers ?? []) {
        const code = insurerCode(ins).toUpperCase()
        if (code && !seen.has(code)) {
          seen.set(code, ins)
        }
      }
    }
    for (const code of data.insurable_by ?? []) {
      const upper = code.toUpperCase()
      if (upper && !seen.has(upper)) {
        seen.set(upper, code)
      }
    }
    allInsurers = Array.from(seen.values())
  }

  if (Array.isArray(data.insurers) && data.insurers.length === 0) {
    warnings.push('No insurer serves this trip.')
  } else if (allInsurers.length === 0 && Array.isArray(data.insurable_by) && data.insurable_by.length === 0) {
    warnings.push('No insurer serves this trip.')
  } else if (Array.isArray(data.insurable_by) && data.insurable_by.length === 0) {
    if (partyType === 'individual') {
      // Top-level insurable_by lists only insurers covering *everyone*.
      // For an Individual party, only warn when no insurer can cover any traveller.
      const anyInsurerCoversSomeone = rows.some(
        (r) => Array.isArray(r.insurable_by) && r.insurable_by.length > 0
      )
      if (!anyInsurerCoversSomeone) {
        warnings.push('No insurer will offer a plan for this party.')
      }
    } else {
      warnings.push('No insurer will offer a plan for this party.')
    }
  }

  rows.forEach((row, i) => {
    const rowIdx = typeof row.index === 'number' ? row.index : i

    if (row.not_checked) {
      return
    }

    // Block only when age_group_is_valid is explicitly false.
    // Step 12: use the insurer's own age_group.message when status is 'invalid';
    // fall back to the generated text so the UI always shows something.
    if (row.age_group_is_valid === false) {
      const failingInsurer = row.insurers?.find(
        (ins) => ins.age_group?.status === 'invalid' && ins.age_group.message
      )
      const ownMessage = failingInsurer?.age_group?.message
      if (ownMessage) {
        rowErrors[`travellers.${rowIdx}.ageGroup`] = ownMessage
      } else {
        // Fallback: build a message from the expected group and age
        const anyFailing = row.insurers?.find((ins) => ins.age_group?.expected)
        const expected = anyFailing?.age_group?.expected ?? row.age_group?.expected
        const agePart = typeof row.age === 'number' ? `At ${row.age} on departure, ` : ''
        rowErrors[`travellers.${rowIdx}.ageGroup`] = `${agePart}this traveller is ${expectedGroupLabel(expected)}.`
      }
    }

    // Warn (don't block) when an insurer is missing from a row's insurable_by.
    // Step 12: use the insurer's own insurable_age.message when status is 'invalid';
    // skip not_checked messages (they are for support, not customers).
    if (allInsurers.length > 0 && Array.isArray(row.insurable_by)) {
      const rowSet = new Set(row.insurable_by.map((c) => c.toUpperCase()))
      for (const ins of allInsurers) {
        const code = insurerCode(ins).toUpperCase()
        if (!code || rowSet.has(code)) continue

        // Find this insurer's per-row detail from row.insurers
        const detail =
          row.insurers?.find((ri) => insurerCode(ri).toUpperCase() === code) ??
          (ins as AgeGroupValidateInsurerResult)

        const ownMessage =
          detail.insurable_age?.status === 'invalid' ? detail.insurable_age.message : null

        viewOnlyRows.add(rowIdx)
        warnings.push(
          formatUninsurableWarning(ins, rowIdx, ownMessage, partyType, rows.length)
        )
      }
    }

    // Also warn (don't block) when per-insurer is_valid is false (e.g. insurer age band mismatch)
    // but age_group_is_valid is not false (that case is already handled above as a block).
    // Step 12: same insurable_age.message preference, skip not_checked.
    if (row.age_group_is_valid !== false && Array.isArray(row.insurers)) {
      for (const ins of row.insurers) {
        if (ins.is_valid !== false) continue
        // Skip if already warned via the insurable_by path
        const code = insurerCode(ins).toUpperCase()
        const alreadyWarned =
          allInsurers.length > 0 &&
          Array.isArray(row.insurable_by) &&
          !row.insurable_by.map((c) => c.toUpperCase()).includes(code)
        if (alreadyWarned) continue

        const ownMessage =
          ins.insurable_age?.status === 'invalid' ? ins.insurable_age.message : null

        viewOnlyRows.add(rowIdx)
        warnings.push(
          formatUninsurableWarning(ins, rowIdx, ownMessage, partyType, rows.length)
        )
      }
    }
  })

  return {
    canProceed: Object.keys(rowErrors).length === 0,
    checked: true,
    rowErrors,
    blockingMessage: null,
    warnings: Array.from(new Set(warnings)),
    viewOnlyRows: Array.from(viewOnlyRows),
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
    return interpretAgeGroupValidation(res.status, body, payload.party_type)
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
