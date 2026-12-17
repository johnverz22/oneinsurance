import {
  PersonalInfoFormData,
  formatValidators,
  travelersInfoSchema,
} from '@/types/travel-insurance/travel-insurance-request'
import { toLocalIsoDate, ageOn } from '@/utils/travel/age'

export const emptyTraveller = (): PersonalInfoFormData => ({
  firstName: '',
  middleName: '',
  lastName: '',
  suffix: 'No Suffix',
  // Empty string so the user must explicitly choose; cast is safe because
  // validateTravellers enforces 'M' | 'F' before submission.
  gender: '' as 'M' | 'F',
  email: '',
  mobileNumber: '',
  idType: 'PAS',
  idNumber: '',
  idFrontUploaded: false,
  idBackUploaded: false,
  address: { province: '', city: '', zipCode: '', line1: '', line2: '' },
  selectedAddons: [],
  isCovidVaccinated: false,
  isPrincipalApplicant: false,
  is_data_sharing_consent: false,
  hasBeneficiary: false,
  beneficiary: { firstName: '', middleName: '', lastName: '', dateOfBirth: null, relationship: '' },
  dateOfBirth: null as unknown as Date,
})

export const principalIndex = (travellers: ReadonlyArray<{ isPrincipalApplicant?: boolean }> | undefined) =>
  Math.max(0, travellers?.findIndex((t) => t.isPrincipalApplicant === true) ?? 0)

export const getPrincipal = <T extends { isPrincipalApplicant?: boolean }>(travellers: readonly T[] | undefined): T | undefined =>
  travellers?.[principalIndex(travellers)]

/**
 * Per-insurer/per-product traveller field rules — the source of truth for
 * which fields are required on the quote step. Rules vary by carrier; add
 * overrides to FIELD_RULES_BY_CARRIER as insurers confirm their requirements.
 * Anything not listed falls back to DEFAULT_TRAVELLER_FIELD_RULES.
 */
export interface TravellerFieldRules {
  /** Front-of-ID image upload required for every traveller. */
  requiresIdFront: boolean
  /** Back-of-ID image required for every traveller. */
  requiresIdBack: boolean
  /** Address line 2 required. */
  requiresAddressLine2: boolean
}

export const DEFAULT_TRAVELLER_FIELD_RULES: TravellerFieldRules = {
  requiresIdFront: true,
  requiresIdBack: false,
  requiresAddressLine2: true,
}

const FIELD_RULES_BY_CARRIER: Record<string, Partial<TravellerFieldRules>> = {}

export function fieldRulesForCarrier(
  carrierCode: string | undefined
): TravellerFieldRules {
  return {
    ...DEFAULT_TRAVELLER_FIELD_RULES,
    ...(carrierCode ? FIELD_RULES_BY_CARRIER[carrierCode] : undefined),
  }
}

export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split('.')
  const source = obj as Record<string, unknown>
  return {
    ...source,
    [head]: rest.length ? setPath(source[head], rest.join('.'), value) : value,
  } as T
}

/** Flat `"<index>.<field path>"` → message. First message per field wins. */
export function validateTravellers(
  travellers: PersonalInfoFormData[],
  rules: TravellerFieldRules = DEFAULT_TRAVELLER_FIELD_RULES,
  canonicalDobs?: readonly string[],
  departureIso?: string,
  leftOutIndices?: ReadonlySet<number>
): Record<string, string> {
  const errors: Record<string, string> = {}
  const add = (key: string, message: string) => {
    if (!(key in errors)) errors[key] = message
  }

  const result = travelersInfoSchema.safeParse(travellers)
  if (!result.success) {
    for (const issue of result.error.issues) {
      const path = issue.path.map(String)
      const idx = Number(path[0])
      // Left-out travellers need only date_of_birth, is_principal_applicant,
      // and (for the lead at index 0) email.
      if (leftOutIndices?.has(idx) && !(idx === 0 && path[1] === 'email')) {
        continue
      }
      // Non-lead travellers (index > 0) may omit email; lead email is required.
      if (path[1] === 'email' && idx > 0 && !travellers[idx]?.email?.trim()) {
        continue
      }
      const isBeneficiaryGroup = path[1] === 'beneficiary' && (path.length === 2 || path[2] === 'name')
      add(isBeneficiaryGroup ? `${path[0]}.beneficiary` : path.join('.'), issue.message)
    }
  }

  const isSingleTraveller = travellers.length === 1

  travellers.forEach((t, i) => {
    const isLeftOut = leftOutIndices?.has(i) ?? false

    // Date of birth: must be set, valid, and match canonical search DOB if provided
    if (!(t.dateOfBirth instanceof Date) || isNaN(t.dateOfBirth.getTime())) {
      add(`${i}.dateOfBirth`, 'Date of birth is required')
    } else if (canonicalDobs?.[i] && toLocalIsoDate(t.dateOfBirth) !== canonicalDobs[i]) {
      add(`${i}.dateOfBirth`, 'Birth date does not match your search')
    } else if (isSingleTraveller && departureIso && !isLeftOut) {
      // A single-traveller policy must be for an adult (≥ 18 on departure).
      // Step 1 normally prevents this, but guard here as a fallback.
      const age = ageOn(toLocalIsoDate(t.dateOfBirth), departureIso)
      if (age !== null && age < 18) {
        add(
          `${i}.dateOfBirth`,
          'A solo traveller must be 18 or older on the departure date. Edit travellers to add an adult.'
        )
      }
    }

    if (isLeftOut) return

    // Gender must be explicitly selected
    if (!t.gender) add(`${i}.gender`, 'Gender is required')

    const validator = formatValidators[t.idType]
    if (t.idNumber && validator) {
      const idResult = validator.safeParse(t.idNumber)
      if (!idResult.success) add(`${i}.idNumber`, idResult.error.issues[0]?.message ?? 'Invalid ID number')
    }
    if (rules.requiresIdFront && !t.idFrontUploaded) {
      add(`${i}.idFrontUploaded`, 'Front ID upload is required')
    }
    if (rules.requiresIdBack && !t.idBackUploaded) {
      add(`${i}.idBackUploaded`, 'Back ID upload is required')
    }
    if (rules.requiresAddressLine2 && !t.address.line2?.trim()) {
      add(`${i}.address.line2`, 'Address Line 2 is required')
    }
  })

  return errors
}

export const travellerOf = (key: string) => Number(key.split('.')[0])
