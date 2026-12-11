import { describe, expect, it } from 'vitest'
import { fullQuoteGroup201 } from '../../../../tests/fixtures/travel'
import { emptyTraveller } from '@/utils/traveller-form'
import type {
  CoverageOptionFormData,
  TravelInsuranceFormData,
} from '@/types/travel-insurance/travel-insurance-request'
import {
  igwFullQuoteToPolicyData,
  isGroupResponse,
  mapToIgwFullQuoteRequest,
} from './full-quote'

const baseTravelDetails: TravelInsuranceFormData = {
  partyType: 'individual',
  travellers: [
    { id: '1', dateOfBirth: '1956-03-12', isLead: true },
    { id: '2', dateOfBirth: '2018-02-20', isLead: false },
  ],
  travelDetailList: [
    {
      DisplaySequence: 1,
      TravelCountry: 'JAPAN',
      PlaceOfOrgin: 'PHILIPPINES',
      TravelCoverageArea: 'APAC',
    },
  ],
  departureDate: new Date(2026, 11, 20),
  returnDate: new Date(2026, 11, 23),
  isAnnualMultiTrip: false,
  agreedToTerms: true,
}

const baseCoverageOption: CoverageOptionFormData = {
  carrierCode: 'MALAYAN',
  selectedPlan: {
    AddonBenefits: [],
    BeforeVatPremium: '648.00',
    CarrierPlanCode: 'TMPHPC2',
    CarrierPlanDesc: 'TM CSL ASIAN W/ COVID 500K',
    CarrierProductCode: 'MIC-TRAVEL-MASTER',
    CarrierProductName: 'Travel Master',
    InsurerCode: 'MIC',
    DiscountAmount: null,
    DuePremium: '648.00',
    GrossPremium: '648.00',
    LGTAmount: '0',
    MainBenefits: [],
    PremiumTaxAmt: null,
    StampDuty: null,
    SumInsured: '500000.00',
    TaxAmount: null,
    VatAmount: null,
  },
}

const baseTravelersInfo = [
  {
    ...emptyTraveller(),
    firstName: 'Maria',
    lastName: 'Santos',
    gender: 'F' as const,
    email: 'maria.santos@example.com',
    mobileNumber: '9171234567',
    idNumber: 'P1234567A',
    idFrontUploaded: true,
    dateOfBirth: new Date(1956, 2, 12),
    isPrincipalApplicant: false, // Even if false in stale state, mapper forces index 0 = true
    selectedAddons: ['covid19'],
    address: { province: 'Metro Manila', city: 'Makati', zipCode: '1200', line1: '12 Mabini St', line2: '' },
    is_data_sharing_consent: true,
  },
  {
    ...emptyTraveller(),
    firstName: 'Luis',
    lastName: 'Santos',
    gender: 'M' as const,
    email: '',
    mobileNumber: '9171234567',
    idNumber: 'BC2018-0042',
    idFrontUploaded: true,
    dateOfBirth: new Date(2018, 1, 20),
    isPrincipalApplicant: true,
    selectedAddons: [],
    address: { province: 'Metro Manila', city: 'Makati', zipCode: '1200', line1: '12 Mabini St', line2: '' },
    is_data_sharing_consent: true,
  },
]

describe('full-quote mapper', () => {
  it('maps canonical DOBs, fixed principal at index 0, optional non-lead email, and per-traveller addons', () => {
    const req = mapToIgwFullQuoteRequest(
      {
        travelDetails: baseTravelDetails,
        coverageOption: baseCoverageOption,
        travelersInfo: baseTravelersInfo,
      },
      'req-123',
      'AGT-0001'
    )

    expect(req.travellers).toHaveLength(2)
    expect(req.travellers[0].is_principal_applicant).toBe(true)
    expect(req.travellers[0].date_of_birth).toBe('1956-03-12')
    expect(req.travellers[0].email).toBe('maria.santos@example.com')
    expect(req.travellers[0].selected_addons).toEqual(['covid19'])

    expect(req.travellers[1].is_principal_applicant).toBe(false)
    expect(req.travellers[1].date_of_birth).toBe('2018-02-20')
    expect(req.travellers[1].email).toBeNull()
    expect(req.travellers[1].selected_addons).toEqual([])
  })

  it('stores lead proposal number, group total, and GroupMembers from group response', () => {
    expect(isGroupResponse(fullQuoteGroup201.data)).toBe(true)

    const policyData = igwFullQuoteToPolicyData(fullQuoteGroup201.data, {
      travelDetails: baseTravelDetails,
      coverageOption: baseCoverageOption,
      travelersInfo: baseTravelersInfo,
    })

    expect(policyData.ProposalNo).toBe('MIC-TMPHPC2-261210-000042')
    expect(policyData.DuePremium).toBe(648)
    expect(policyData.PartyType).toBe('individual')
    expect(policyData.NoOfAdults).toBe(1)
    expect(policyData.NoOfChildren).toBe(1)
    expect(policyData.GroupMembers).toEqual([
      { proposalNo: 'MIC-TMPHPC2-261210-000042', premium: '390.00', travellerIndex: 0 },
      { proposalNo: 'MIC-TMPHPC2-261210-000043', premium: '258.00', travellerIndex: 1 },
    ])
  })
})
