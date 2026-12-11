import { describe, expect, it } from 'vitest'
import {
  ageBandLabel,
  ageOn,
  deriveAgeGroup,
  isInsurableMalayan,
  parseLocalIsoDate,
} from './age'

describe('age utilities', () => {
  it('treats exact 18th birthday on departure as adult', () => {
    expect(ageOn('2008-12-20', '2026-12-20')).toBe(18)
    expect(deriveAgeGroup('2008-12-20', '2026-12-20')).toBe('adult')
  })

  it('treats day before 18th birthday as child (17y364d)', () => {
    expect(ageOn('2008-12-21', '2026-12-20')).toBe(17)
    expect(deriveAgeGroup('2008-12-21', '2026-12-20')).toBe('child')
  })

  it('classifies infant (age 0) as child and uninsurable for Malayan', () => {
    const age = ageOn('2026-06-01', '2026-12-20')
    expect(age).toBe(0)
    expect(deriveAgeGroup('2026-06-01', '2026-12-20')).toBe('child')
    expect(isInsurableMalayan(age)).toBe(false)
  })

  it('classifies age 1 as insurable for Malayan and child', () => {
    const age = ageOn('2025-12-20', '2026-12-20')
    expect(age).toBe(1)
    expect(deriveAgeGroup('2025-12-20', '2026-12-20')).toBe('child')
    expect(isInsurableMalayan(age)).toBe(true)
  })

  it('distinguishes 75 (insurable) vs 76 (uninsurable)', () => {
    expect(isInsurableMalayan(75)).toBe(true)
    expect(isInsurableMalayan(76)).toBe(false)
  })

  it('handles leap-day birthdays accurately', () => {
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17)
    expect(deriveAgeGroup('2008-02-29', '2026-02-28')).toBe('child')
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18)
    expect(deriveAgeGroup('2008-02-29', '2026-03-01')).toBe('adult')
  })

  it('returns null when departure date is empty or invalid', () => {
    expect(ageOn('1990-01-01', '')).toBeNull()
    expect(deriveAgeGroup('1990-01-01', '')).toBeNull()
    expect(ageOn('1990-01-01', null)).toBeNull()
  })

  it('rejects invalid dates and future DOBs relative to departure', () => {
    expect(parseLocalIsoDate('2026-02-30')).toBeNull()
    expect(parseLocalIsoDate('not-a-date')).toBeNull()
    expect(ageOn('2026-02-30', '2026-12-20')).toBeNull()
    expect(ageOn('2027-01-01', '2026-12-20')).toBeNull()
  })

  it('formats age band label', () => {
    expect(ageBandLabel(1, 64)).toBe('age band 1–64')
  })
})
