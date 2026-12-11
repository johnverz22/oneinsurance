import { differenceInYears, format, isValid, parseISO } from 'date-fns'
import type { AgeGroup } from '@/types/travel-insurance/travellers'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Parse a strict YYYY-MM-DD string as a local Date, returning null if invalid
 * or if the calendar date overflows (e.g. 2026-02-30).
 */
export function parseLocalIsoDate(iso: string | null | undefined): Date | null {
  if (!iso || typeof iso !== 'string' || !ISO_DATE_RE.test(iso)) {
    return null
  }
  const parsed = parseISO(iso)
  if (!isValid(parsed)) return null
  if (format(parsed, 'yyyy-MM-dd') !== iso) return null
  return parsed
}

/**
 * Format a Date as YYYY-MM-DD in local time.
 */
export function toLocalIsoDate(date: Date | null | undefined): string {
  if (!date || !(date instanceof Date) || !isValid(date)) return ''
  return format(date, 'yyyy-MM-dd')
}

/**
 * Completed years of age on `onIso` (e.g. departure date).
 * Returns null if either date is empty/invalid or if `dobIso` is after `onIso`.
 */
export function ageOn(
  dobIso: string | null | undefined,
  onIso: string | null | undefined
): number | null {
  const dob = parseLocalIsoDate(dobIso)
  const onDate = parseLocalIsoDate(onIso)
  if (!dob || !onDate) return null
  if (dob > onDate) return null
  return differenceInYears(onDate, dob)
}

/**
 * Derive contract age group (`adult` | `child`) from DOB on the departure date.
 * Infants (<1) and 1–17 map to `child`; 18+ map to `adult`.
 */
export function deriveAgeGroup(
  dobIso: string | null | undefined,
  departureIso: string | null | undefined
): AgeGroup | null {
  const age = ageOn(dobIso, departureIso)
  if (age === null) return null
  return age >= 18 ? 'adult' : 'child'
}

/**
 * Malayan Travel Master insures ages 1 to 75 inclusive.
 * Ages < 1 (infants) and 76+ are not insurable and trigger view-only cards.
 */
export function isInsurableMalayan(age: number | null | undefined): boolean {
  if (age === null || age === undefined) return false
  return age >= 1 && age <= 75
}

/**
 * Format an age band range for breakdown rows, e.g. "age band 1–64".
 */
export function ageBandLabel(minAge: number, maxAge: number): string {
  return `age band ${minAge}–${maxAge}`
}
