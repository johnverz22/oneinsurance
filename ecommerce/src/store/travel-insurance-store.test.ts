import { describe, expect, it } from 'vitest'
import {
  idFilesStore,
  migrateTravelStoreState,
  useTravelInsuranceStore,
} from './travel-insurance-store'
import {
  selectCounts,
  selectIsMalayanIndividualGroup,
  selectIsMultiTraveller,
} from './travel-selectors'

describe('travel-insurance-store v2 & selectors', () => {
  it('migrates v1 state with unpopulated travelersInfo to a single empty lead', () => {
    const v1 = {
      travelDetails: {
        travelType: 'FAMILY',
        noOfAdults: 2,
        noOfChildren: 1,
        dateOfBirth: '1990-01-01T00:00:00.000Z',
        departureDate: '2026-12-20T00:00:00.000Z',
        returnDate: '2026-12-23T00:00:00.000Z',
      },
      coverageOption: {
        carrierCode: 'MIC',
        selectedAddonBenefits: ['covid19'],
      },
      travelersInfo: [{ firstName: '', lastName: '', idNumber: '', email: '' }],
    }

    const migrated = migrateTravelStoreState(v1, 1)
    expect(migrated.travelDetails.partyType).toBe('individual')
    expect(migrated.travelDetails.travellers).toHaveLength(1)
    expect(migrated.travelDetails.travellers[0].dateOfBirth).toBe('')
    expect(migrated.travelDetails.travellers[0].isLead).toBe(true)
    expect('selectedAddonBenefits' in migrated.coverageOption).toBe(false)
  })

  it('migrates v1 state with populated travelersInfo preserving lead DOB and placeholders', () => {
    const v1 = {
      travelDetails: {
        travelType: 'FAMILY',
        noOfAdults: 2,
        noOfChildren: 1,
        dateOfBirth: '1988-05-12',
      },
      travelersInfo: [
        { firstName: 'Maria', lastName: 'Santos', idNumber: 'P123', email: 'm@example.com' },
      ],
    }

    const migrated = migrateTravelStoreState(v1, 1)
    expect(migrated.travelDetails.partyType).toBe('family')
    expect(migrated.travelDetails.travellers).toHaveLength(3)
    expect(migrated.travelDetails.travellers[0]).toMatchObject({
      dateOfBirth: '1988-05-12',
      isLead: true,
    })
    expect(migrated.travelDetails.travellers[1].dateOfBirth).toBe('')
    expect(migrated.travelDetails.travellers[1].isLead).toBe(false)
    expect(migrated.travelersInfo[0].selectedAddons).toEqual([])
  })

  it('computes counts, multi-traveller, and Malayan individual group selectors', () => {
    const state = {
      travelDetails: {
        partyType: 'individual' as const,
        travellers: [
          { id: '1', dateOfBirth: '1964-03-12', isLead: true },
          { id: '2', dateOfBirth: '2018-02-20', isLead: false },
        ],
        travelDetailList: [],
        departureDate: new Date(2026, 11, 20),
        returnDate: new Date(2026, 11, 23),
        isAnnualMultiTrip: false,
        agreedToTerms: true,
      },
      coverageOption: {
        carrierCode: 'MIC',
      },
    }

    expect(selectCounts(state)).toEqual({ adults: 1, children: 1, total: 2 })
    expect(selectIsMultiTraveller(state)).toBe(true)
    expect(selectIsMalayanIndividualGroup(state)).toBe(true)
  })

  it('clears idFilesStore and travelersInfo on resetAvailForm', () => {
    idFilesStore.set(0, { frontId: null, backId: null })
    useTravelInsuranceStore.getState().resetAvailForm()
    expect(idFilesStore.size).toBe(0)
    expect(useTravelInsuranceStore.getState().travelersInfo).toHaveLength(1)
  })
})
