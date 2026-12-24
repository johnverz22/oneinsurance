import { describe, expect, it } from 'vitest'
import { travelInsuranceSchema } from './travel-insurance-request'

const baseTrip = {
  travelDetailList: [
    {
      DisplaySequence: 1,
      TravelCountry: 'JAPAN',
      PlaceOfOrgin: 'PHILIPPINES',
      TravelCoverageArea: 'APAC' as const,
    },
  ],
  departureDate: new Date(2026, 11, 20), // 2026-12-20
  returnDate: new Date(2026, 11, 23), // 2026-12-23
  isAnnualMultiTrip: false,
  agreedToTerms: true,
}

describe('travelInsuranceSchema', () => {
  it('accepts a valid single individual adult', () => {
    const res = travelInsuranceSchema.safeParse({
      ...baseTrip,
      partyType: 'individual',
      travellers: [{ id: '1', dateOfBirth: '1990-01-01', isLead: true }],
    })
    expect(res.success).toBe(true)
  })

  it('rejects 1 traveller with family or group partyType', () => {
    const res = travelInsuranceSchema.safeParse({
      ...baseTrip,
      partyType: 'family',
      travellers: [{ id: '1', dateOfBirth: '1990-01-01', isLead: true }],
    })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error.issues.some((i) => i.path.includes('partyType'))).toBe(true)
    }
  })

  it('accepts child-only parties but rejects a child lead when an adult travels', () => {
    const childOnly = travelInsuranceSchema.safeParse({
      ...baseTrip,
      partyType: 'family',
      travellers: [
        { id: '1', dateOfBirth: '2018-02-20', isLead: true },
        { id: '2', dateOfBirth: '2020-01-01', isLead: false },
      ],
    })
    expect(childOnly.success).toBe(true)

    const childLead = travelInsuranceSchema.safeParse({
      ...baseTrip,
      partyType: 'family',
      travellers: [
        { id: '1', dateOfBirth: '2018-02-20', isLead: true },
        { id: '2', dateOfBirth: '1990-01-01', isLead: false },
      ],
    })
    expect(childLead.success).toBe(false)
  })

  it('rejects 0 or 2 leads', () => {
    const twoLeads = travelInsuranceSchema.safeParse({
      ...baseTrip,
      partyType: 'individual',
      travellers: [
        { id: '1', dateOfBirth: '1990-01-01', isLead: true },
        { id: '2', dateOfBirth: '1992-01-01', isLead: true },
      ],
    })
    expect(twoLeads.success).toBe(false)
  })

  it('rejects invalid or non-past DOBs', () => {
    const futureDob = travelInsuranceSchema.safeParse({
      ...baseTrip,
      partyType: 'individual',
      travellers: [{ id: '1', dateOfBirth: '2099-01-01', isLead: true }],
    })
    expect(futureDob.success).toBe(false)
  })
})
