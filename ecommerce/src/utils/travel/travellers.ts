import { format } from 'date-fns'
import type {
  AgeGroup,
  PartyType,
  TravellerEntry,
  TravellerView,
} from '@/types/travel-insurance/travellers'
import { ageOn, deriveAgeGroup, parseLocalIsoDate } from './age'

export const MAX_TRAVELLERS = 10

export function minTravellers(partyType: PartyType): number {
  return partyType === 'individual' ? 1 : 2
}

export function createEmptyTraveller(isLead = false): TravellerEntry {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `traveller-${Math.random().toString(36).slice(2, 10)}`
  return {
    id,
    dateOfBirth: '',
    isLead,
  }
}

export interface ReconcileResult {
  partyType: PartyType
  count: number
  partyResetToIndividual: boolean
}

/**
 * Reconcile party type and traveller count per §4.2:
 * - count === 1 forces `individual`
 * - `family` or `group` with count < 2 bumps count to 2
 * - count is clamped to [1, MAX_TRAVELLERS]
 */
export function reconcilePartyAndCount(
  partyType: PartyType,
  count: number,
  source: 'party' | 'count' = 'count'
): ReconcileResult {
  const clamped = Math.max(1, Math.min(MAX_TRAVELLERS, Math.floor(count)))

  if (source === 'party') {
    if (partyType !== 'individual' && clamped < 2) {
      return {
        partyType,
        count: 2,
        partyResetToIndividual: false,
      }
    }
    return {
      partyType,
      count: clamped,
      partyResetToIndividual: false,
    }
  }

  // source === 'count'
  if (clamped === 1 && partyType !== 'individual') {
    return {
      partyType: 'individual',
      count: 1,
      partyResetToIndividual: true,
    }
  }

  return {
    partyType,
    count: clamped,
    partyResetToIndividual: false,
  }
}

export interface EnsureLeadResult {
  travellers: TravellerEntry[]
  /** Index in `travellers` of the newly promoted lead, or null if unchanged. */
  reassignedToIndex: number | null
}

/**
 * Ensure exactly one lead exists, and if `departureIso` is valid and the
 * current lead is not an adult (>= 18 on departure), auto-reassign to the
 * first adult row.
 */
export function ensureLead(
  travellers: readonly TravellerEntry[],
  departureIso: string
): EnsureLeadResult {
  if (travellers.length === 0) {
    return { travellers: [], reassignedToIndex: null }
  }

  const currentLeadIdx = travellers.findIndex((t) => t.isLead)
  const hasDeparture = parseLocalIsoDate(departureIso) !== null

  const isAdultAt = (t: TravellerEntry) =>
    hasDeparture && deriveAgeGroup(t.dateOfBirth, departureIso) === 'adult'

  const firstAdultIdx = travellers.findIndex(isAdultAt)

  let targetLeadIdx = currentLeadIdx >= 0 ? currentLeadIdx : 0
  let reassignedToIndex: number | null = null

  if (hasDeparture && firstAdultIdx >= 0) {
    const currentLeadValid =
      currentLeadIdx >= 0 && isAdultAt(travellers[currentLeadIdx])
    if (!currentLeadValid) {
      targetLeadIdx = firstAdultIdx
      reassignedToIndex = firstAdultIdx
    }
  }

  const next = travellers.map((t, idx) => ({
    ...t,
    isLead: idx === targetLeadIdx,
  }))

  return { travellers: next, reassignedToIndex }
}

/**
 * Move the lead traveller to index 0 while preserving the relative entry order
 * of all other travellers.
 */
export function normalizeTravellerOrder(
  travellers: readonly TravellerEntry[]
): TravellerEntry[] {
  if (travellers.length === 0) return []

  const leadIdx = travellers.findIndex((t) => t.isLead)
  if (leadIdx <= 0) {
    return travellers.map((t, idx) => ({ ...t, isLead: idx === 0 }))
  }

  const lead = { ...travellers[leadIdx], isLead: true }
  const others = travellers
    .filter((_, idx) => idx !== leadIdx)
    .map((t) => ({ ...t, isLead: false }))

  return [lead, ...others]
}

/**
 * Build derived TravellerView list with age and ageGroup on departure date.
 */
export function toTravellerViews(
  travellers: readonly TravellerEntry[],
  departureIso: string
): TravellerView[] {
  return travellers.map((t, index) => ({
    ...t,
    index,
    age: ageOn(t.dateOfBirth, departureIso),
    ageGroup: deriveAgeGroup(t.dateOfBirth, departureIso),
  }))
}

/**
 * Validate a traveller set against §4.1–§4.3 rules.
 * Returns a map of error keys (`travellers.count`, `travellers.departure`,
 * `travellers.N.dateOfBirth`, `travellers.adult`, `travellers.lead`).
 */
export function validateTravellerSet(
  travellers: readonly TravellerEntry[],
  partyType: PartyType,
  departureIso: string,
  todayIso: string = format(new Date(), 'yyyy-MM-dd')
): Record<string, string> {
  const errors: Record<string, string> = {}

  const min = minTravellers(partyType)
  if (travellers.length < min || travellers.length > MAX_TRAVELLERS) {
    errors['travellers.count'] =
      travellers.length < min
        ? `${partyType === 'individual' ? 'Individual' : 'Family or group'} trips require at least ${min} traveller${min > 1 ? 's' : ''}.`
        : `Maximum ${MAX_TRAVELLERS} travellers allowed.`
  }

  const hasDeparture = parseLocalIsoDate(departureIso) !== null
  if (!hasDeparture) {
    errors['travellers.departure'] = 'Choose a departure date first'
  }

  travellers.forEach((t, idx) => {
    if (!t.dateOfBirth) {
      errors[`travellers.${idx}.dateOfBirth`] = 'Enter the traveller’s birth date'
      return
    }
    const parsed = parseLocalIsoDate(t.dateOfBirth)
    if (!parsed || t.dateOfBirth >= todayIso) {
      errors[`travellers.${idx}.dateOfBirth`] = 'Birth date must be in the past'
    }
  })

  if (hasDeparture) {
    const hasAdult = travellers.some(
      (t) => deriveAgeGroup(t.dateOfBirth, departureIso) === 'adult'
    )
    if (!hasAdult) {
      errors['travellers.adult'] =
        'At least one traveller must be 18 or older on the departure date.'
    }
  }

  const leads = travellers.filter((t) => t.isLead)
  if (leads.length !== 1) {
    errors['travellers.lead'] = 'Exactly one traveller must be the lead.'
  } else if (
    hasDeparture &&
    !errors['travellers.adult'] &&
    deriveAgeGroup(leads[0].dateOfBirth, departureIso) !== 'adult'
  ) {
    errors['travellers.lead'] = 'Lead traveller must be 18 or older on the departure date.'
  }

  return errors
}

export interface CompareTravellerPayload {
  date_of_birth: string
  age_group: AgeGroup
  is_lead: boolean
}

/**
 * Convert canonical travellers to the compare-quote `travellers[]` payload.
 */
export function toCompareTravellers(
  travellers: readonly TravellerEntry[],
  departureIso: string
): CompareTravellerPayload[] {
  return normalizeTravellerOrder(travellers).map((t) => ({
    date_of_birth: t.dateOfBirth,
    age_group: t.ageGroup ?? deriveAgeGroup(t.dateOfBirth, departureIso) ?? 'adult',
    is_lead: t.isLead,
  }))
}

export function countAdultsChildren(
  travellers: readonly Pick<TravellerEntry, 'dateOfBirth'>[],
  departureIso: string
): { adults: number; children: number; total: number } {
  let adults = 0
  let children = 0
  for (const t of travellers) {
    const group = deriveAgeGroup(t.dateOfBirth, departureIso)
    if (group === 'child') {
      children++
    } else {
      adults++
    }
  }
  return {
    adults,
    children,
    total: travellers.length,
  }
}
