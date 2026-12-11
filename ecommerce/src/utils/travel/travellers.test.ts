import { describe, expect, it } from 'vitest'
import type { TravellerEntry } from '@/types/travel-insurance/travellers'
import {
  countAdultsChildren,
  ensureLead,
  MAX_TRAVELLERS,
  minTravellers,
  normalizeTravellerOrder,
  reconcilePartyAndCount,
  toCompareTravellers,
  validateTravellerSet,
} from './travellers'

const DEP = '2026-12-20'
const TODAY = '2026-12-11'

const makeTraveller = (
  id: string,
  dateOfBirth: string,
  isLead = false
): TravellerEntry => ({ id, dateOfBirth, isLead })

describe('traveller rules', () => {
  it('enforces minTravellers and party/count reconciliation', () => {
    expect(minTravellers('individual')).toBe(1)
    expect(minTravellers('family')).toBe(2)
    expect(minTravellers('group')).toBe(2)

    expect(reconcilePartyAndCount('family', 1, 'count')).toEqual({
      partyType: 'individual',
      count: 1,
      partyResetToIndividual: true,
    })

    expect(reconcilePartyAndCount('family', 1, 'party')).toEqual({
      partyType: 'family',
      count: 2,
      partyResetToIndividual: false,
    })

    expect(reconcilePartyAndCount('group', 25, 'count')).toEqual({
      partyType: 'group',
      count: MAX_TRAVELLERS,
      partyResetToIndividual: false,
    })
  })

  it('auto-reassigns lead when current lead becomes a child', () => {
    const list = [
      makeTraveller('1', '2015-01-01', true), // child
      makeTraveller('2', '1990-05-10', false), // adult
      makeTraveller('3', '1988-03-12', false), // adult
    ]
    const res = ensureLead(list, DEP)
    expect(res.reassignedToIndex).toBe(1)
    expect(res.travellers.map((t) => t.isLead)).toEqual([false, true, false])
  })

  it('moves lead to index 0 while preserving order of other travellers', () => {
    const list = [
      makeTraveller('a', '2018-02-20', false),
      makeTraveller('b', '1964-03-12', true),
      makeTraveller('c', '1990-01-01', false),
    ]
    const ordered = normalizeTravellerOrder(list)
    expect(ordered.map((t) => t.id)).toEqual(['b', 'a', 'c'])
    expect(ordered.map((t) => t.isLead)).toEqual([true, false, false])
  })

  it('validates all error keys: count, departure, dateOfBirth, adult, lead', () => {
    const noDep = validateTravellerSet(
      [makeTraveller('1', '1990-01-01', true)],
      'individual',
      '',
      TODAY
    )
    expect(noDep['travellers.departure']).toBeTruthy()

    const childOnly = validateTravellerSet(
      [
        makeTraveller('1', '2018-02-20', true),
        makeTraveller('2', '2020-01-01', false),
      ],
      'family',
      DEP,
      TODAY
    )
    expect(childOnly['travellers.adult']).toBeTruthy()

    const badDobsAndCount = validateTravellerSet(
      [makeTraveller('1', '', false)],
      'family',
      DEP,
      TODAY
    )
    expect(badDobsAndCount['travellers.count']).toBeTruthy()
    expect(badDobsAndCount['travellers.0.dateOfBirth']).toBe(
      'Enter the traveller’s birth date'
    )
    expect(badDobsAndCount['travellers.lead']).toBeTruthy()

    const futureDob = validateTravellerSet(
      [makeTraveller('1', '2026-12-11', true)],
      'individual',
      DEP,
      TODAY
    )
    expect(futureDob['travellers.0.dateOfBirth']).toBe(
      'Birth date must be in the past'
    )
  })

  it('maps canonical travellers to compare payload and counts adults/children', () => {
    const list = [
      makeTraveller('1', '2018-02-20', false),
      makeTraveller('2', '1964-03-12', true),
    ]
    expect(toCompareTravellers(list, DEP)).toEqual([
      { date_of_birth: '1964-03-12', age_group: 'adult', is_lead: true },
      { date_of_birth: '2018-02-20', age_group: 'child', is_lead: false },
    ])
    expect(countAdultsChildren(list, DEP)).toEqual({
      adults: 1,
      children: 1,
      total: 2,
    })
  })
})
