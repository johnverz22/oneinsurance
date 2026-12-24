import {
  PersonalInfoFormData,
  PolicyHolderFormData,
  formatValidators,
  policyHolderSchema,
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
  _departureIso?: string,
  leftOutIndices?: ReadonlySet<number>,
  requiredEmailIndex = 0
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
      // Left-out travellers are excluded on /quote and sent in short form.
      if (leftOutIndices?.has(idx)) {
        continue
      }
      // Only the effective lead requires an email; other covered travellers may omit it.
      if (path[1] === 'email' && idx !== requiredEmailIndex && !travellers[idx]?.email?.trim()) {
        continue
      }
      const isBeneficiaryGroup = path[1] === 'beneficiary' && (path.length === 2 || path[2] === 'name')
      add(isBeneficiaryGroup ? `${path[0]}.beneficiary` : path.join('.'), issue.message)
    }
  }

  travellers.forEach((t, i) => {
    if (leftOutIndices?.has(i)) return

    // Date of birth: must be set, valid, and match canonical search DOB if provided
    if (!(t.dateOfBirth instanceof Date) || isNaN(t.dateOfBirth.getTime())) {
      add(`${i}.dateOfBirth`, 'Date of birth is required')
    } else if (canonicalDobs?.[i] && toLocalIsoDate(t.dateOfBirth) !== canonicalDobs[i]) {
      add(`${i}.dateOfBirth`, 'Birth date does not match your search')
    }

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

export const emptyPolicyHolder = (): PolicyHolderFormData => ({
  relationship: '',
  firstName: '',
  middleName: '',
  lastName: '',
  suffix: 'No Suffix',
  // Left blank so the user must choose; the schema rejects blanks before submission.
  gender: '' as 'M' | 'F',
  dateOfBirth: null as unknown as Date,
  idType: 'PAS',
  idNumber: '',
  idFrontUploaded: false,
  idBackUploaded: false,
  email: '',
  mobileNumber: '',
  address: { province: '', city: '', zipCode: '', line1: '', line2: '' },
  is_data_sharing_consent: false,
})

/** Flat `"holder.<index>.<field path>"` → message. First message per field wins. */
export function validatePolicyHolders(
  holders: readonly PolicyHolderFormData[],
  rules: TravellerFieldRules,
  departureIso: string
): Record<string, string> {
  const errors: Record<string, string> = {}
  const add = (key: string, message: string) => {
    if (!(key in errors)) errors[key] = message
  }

  holders.forEach((h, i) => {
    const prefix = `holder.${i}`
    const dob = h.dateOfBirth
    if (!(dob instanceof Date) || isNaN(dob.getTime())) {
      add(`${prefix}.dateOfBirth`, 'Date of birth is required')
    } else {
      const age = ageOn(toLocalIsoDate(dob), departureIso)
      if (age !== null && age < 18) {
        add(`${prefix}.dateOfBirth`, 'Policy holder must be 18 or older on the departure date.')
      }
    }

    const result = policyHolderSchema.safeParse(h)
    if (!result.success) {
      for (const issue of result.error.issues) {
        add(`${prefix}.${issue.path.join('.')}`, issue.message)
      }
    }

    if (rules.requiresIdFront && !h.idFrontUploaded) {
      add(`${prefix}.idFrontUploaded`, 'Front ID upload is required')
    }
    if (rules.requiresIdBack && !h.idBackUploaded) {
      add(`${prefix}.idBackUploaded`, 'Back ID upload is required')
    }
    if (rules.requiresAddressLine2 && !h.address.line2?.trim()) {
      add(`${prefix}.address.line2`, 'Address Line 2 is required')
    }
  })

  return errors
}

export const travellerOf = (key: string) => Number(key.split('.')[0])
