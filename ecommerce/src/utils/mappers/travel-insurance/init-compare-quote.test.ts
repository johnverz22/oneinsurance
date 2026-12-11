import { describe, expect, it } from 'vitest'
import type { TravelInsuranceFormData } from '@/types/travel-insurance/travel-insurance-request'
import { travelInsuranceSchemaToInitCompareQuote } from './init-compare-quote'

const makeForm = (
  partyType: TravelInsuranceFormData['partyType'],
  travellers: TravelInsuranceFormData['travellers'],
  extra?: Partial<TravelInsuranceFormData>
): TravelInsuranceFormData => ({
  partyType,
  travellers,
  travelDetailList: [
    {
      DisplaySequence: 1,
      TravelCountry: 'JAPAN',
      PlaceOfOrgin: 'PHILIPPINES',
      TravelCoverageArea: 'APAC',
    },
  ],
  departureDate: new Date(2026, 11, 20), // 2026-12-20
  returnDate: new Date(2026, 11, 23), // 2026-12-23
  isAnnualMultiTrip: false,
  agreedToTerms: true,
  ...extra,
})

describe('travelInsuranceSchemaToInitCompareQuote', () => {
  it('maps Individual x1', () => {
    const req = travelInsuranceSchemaToInitCompareQuote(
      makeForm('individual', [{ id: '1', dateOfBirth: '1990-01-01', isLead: true }]),
      'AGT-0001'
    )
    expect(req).toEqual({
      origin_country: 'PH',
      destination_countries: ['JP'],
      departure_date: '2026-12-20',
      return_date: '2026-12-23',
      party_type: 'individual',
      travellers: [{ date_of_birth: '1990-01-01', age_group: 'adult', is_lead: true }],
      agent_code: 'AGT-0001',
      slug: 'travel-insurance',
    })
  })

  it('maps Individual x2 with lead moved to index 0', () => {
    const req = travelInsuranceSchemaToInitCompareQuote(
      makeForm('individual', [
        { id: '1', dateOfBirth: '2018-02-20', isLead: false },
        { id: '2', dateOfBirth: '1964-03-12', isLead: true },
      ]),
      'AGT-0001'
    )
    expect(req.party_type).toBe('individual')
    expect(req.travellers).toEqual([
      { date_of_birth: '1964-03-12', age_group: 'adult', is_lead: true },
      { date_of_birth: '2018-02-20', age_group: 'child', is_lead: false },
    ])
  })

  it('maps Family x3 and Group x4 and preserves trip_type annual & return_destination', () => {
    const familyReq = travelInsuranceSchemaToInitCompareQuote(
      makeForm('family', [
        { id: '1', dateOfBirth: '1988-01-01', isLead: true },
        { id: '2', dateOfBirth: '1990-01-01', isLead: false },
        { id: '3', dateOfBirth: '2019-05-01', isLead: false },
      ]),
      'DIRECT'
    )
    expect(familyReq.party_type).toBe('family')
    expect(familyReq.travellers).toHaveLength(3)

    const groupReq = travelInsuranceSchemaToInitCompareQuote(
      makeForm(
        'group',
        [
          { id: '1', dateOfBirth: '1988-01-01', isLead: true },
          { id: '2', dateOfBirth: '1989-01-01', isLead: false },
          { id: '3', dateOfBirth: '1990-01-01', isLead: false },
          { id: '4', dateOfBirth: '1991-01-01', isLead: false },
        ],
        {
          isAnnualMultiTrip: true,
          returnDestination: 'SINGAPORE',
          travelDetailList: [
            { DisplaySequence: 1, TravelCountry: 'JAPAN', PlaceOfOrgin: 'PHILIPPINES', TravelCoverageArea: 'APAC' },
            { DisplaySequence: 2, TravelCountry: 'SINGAPORE', PlaceOfOrgin: 'JAPAN', TravelCoverageArea: 'APAC' },
          ],
        }
      ),
      'DIRECT'
    )
    expect(groupReq.party_type).toBe('group')
    expect(groupReq.travellers).toHaveLength(4)
    expect(groupReq.trip_type).toBe('annual')
    expect(groupReq.return_destination).toBe('SG')
    expect(groupReq.destination_countries).toEqual(['JP'])
  })
})
