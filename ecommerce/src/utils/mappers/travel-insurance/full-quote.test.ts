import { describe, expect, it } from 'vitest'
import { fullQuoteGroup201 } from '../../../../tests/fixtures/travel'
import { emptyPolicyHolder, emptyTraveller } from '@/utils/traveller-form'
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
    expect(req.travellers[0]).toMatchObject({
      is_principal_applicant: true,
      date_of_birth: '1956-03-12',
      email: 'maria.santos@example.com',
      selected_addons: ['covid19'],
    })

    expect(req.travellers[1]).toMatchObject({
      is_principal_applicant: false,
      date_of_birth: '2018-02-20',
      email: null,
      selected_addons: [],
    })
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

  it('sends shortened left-out rows in compare order while keeping lead email when lead is left out (Step 18)', () => {
    const partialCoverage: CoverageOptionFormData = {
      carrierCode: 'MALAYAN',
      selectedPlan: {
        ...baseCoverageOption.selectedPlan!,
        TravellerPremiums: [
          {
            index: 0,
            is_lead: true,
            age_group: 'adult',
            age: 76,
            age_band: null,
            premium: null,
            is_insurable: false,
          },
          {
            index: 1,
            is_lead: false,
            age_group: 'adult',
            age: 70,
            age_band: { min_age: 68, max_age: 70 },
            premium: '408.00',
            is_insurable: true,
          },
          {
            index: 2,
            is_lead: false,
            age_group: 'adult',
            age: 30,
            age_band: { min_age: 1, max_age: 64 },
            premium: '408.00',
            is_insurable: true,
          },
        ],
      },
    }

    const travelDetails3: TravelInsuranceFormData = {
      ...baseTravelDetails,
      travellers: [
        { id: '1', dateOfBirth: '1950-12-23', isLead: true },
        { id: '2', dateOfBirth: '1956-03-12', isLead: false },
        { id: '3', dateOfBirth: '1996-02-02', isLead: false },
      ],
    }

    const travelersInfo3 = [
      {
        ...emptyTraveller(),
        dateOfBirth: new Date(1950, 11, 23),
        isPrincipalApplicant: true,
        email: '',
      },
      { ...baseTravelersInfo[0], email: 'covered-lead@example.com' },
      { ...baseTravelersInfo[1], dateOfBirth: new Date(1996, 1, 2) },
    ]

    const req = mapToIgwFullQuoteRequest(
      {
        travelDetails: travelDetails3,
        coverageOption: partialCoverage,
        travelersInfo: travelersInfo3,
      },
      'req-partial',
      'AGT-0001'
    )

    expect(req.travellers).toHaveLength(3)
    expect(req.travellers[0]).toEqual({
      is_principal_applicant: true,
      date_of_birth: '1950-12-23',
      email: 'covered-lead@example.com',
    })
    expect((req.travellers[1] as { first_name: string }).first_name).toBe('Maria')
    expect(req.travellers[1].is_principal_applicant).toBe(false)
    expect((req.travellers[2] as { first_name: string }).first_name).toBe('Luis')
    expect(req.travellers[2].is_principal_applicant).toBe(false)
  })

  it('excludes left-out travellers from PolicyCustomerList, PolicyRiskList, and counts for group and single responses (Step 18)', () => {
    const partialCoverage: CoverageOptionFormData = {
      carrierCode: 'MALAYAN',
      selectedPlan: {
        ...baseCoverageOption.selectedPlan!,
        TravellerPremiums: [
          { index: 0, is_lead: true, age_group: 'adult', age: 76, age_band: null, premium: null, is_insurable: false },
          { index: 1, is_lead: false, age_group: 'adult', age: 70, age_band: { min_age: 68, max_age: 70 }, premium: '408.00', is_insurable: true },
          { index: 2, is_lead: false, age_group: 'adult', age: 30, age_band: { min_age: 1, max_age: 64 }, premium: '408.00', is_insurable: true },
        ],
      },
    }
    const travelDetails3: TravelInsuranceFormData = {
      ...baseTravelDetails,
      travellers: [
        { id: '1', dateOfBirth: '1950-12-23', isLead: true },
        { id: '2', dateOfBirth: '1956-03-12', isLead: false },
        { id: '3', dateOfBirth: '1996-02-02', isLead: false },
      ],
    }
    const travelersInfo3 = [
      { ...emptyTraveller(), dateOfBirth: new Date(1950, 11, 23), isPrincipalApplicant: true, email: 'lead76@example.com' },
      { ...baseTravelersInfo[0], email: '' }, // covered lead omitted email -> falls back to original lead's email
      { ...baseTravelersInfo[1], dateOfBirth: new Date(1996, 1, 2) },
    ]

    // Group answer (2 covered travellers: 70 and 30)
    const groupPolicy = igwFullQuoteToPolicyData(
      {
        ...fullQuoteGroup201.data,
        proposal_number: 'MIC-TMPHPC2-261210-000042',
        premium: { amount: '816.00', currency: 'PHP' },
        quotes: [
          {
            id: 'q-1',
            proposal_number: 'MIC-TMPHPC2-261210-000042',
            status: 'draft',
            premium: { amount: '408.00', currency: 'PHP' },
            travellers: [{ is_principal_applicant: true, first_name: 'Maria', last_name: 'Santos', date_of_birth: '1956-03-12' }],
          },
          {
            id: 'q-2',
            proposal_number: 'MIC-TMPHPC2-261210-000043',
            status: 'draft',
            premium: { amount: '408.00', currency: 'PHP' },
            travellers: [{ is_principal_applicant: true, first_name: 'Luis', last_name: 'Santos', date_of_birth: '1996-02-02' }],
          },
        ],
      },
      { travelDetails: travelDetails3, coverageOption: partialCoverage, travelersInfo: travelersInfo3 }
    )

    expect(groupPolicy.NoOfTravellers).toBe(2)
    expect(groupPolicy.NoOfAdults).toBe(2)
    expect(groupPolicy.NoOfChildren).toBe(0)
    expect(groupPolicy.PolicyCustomerList).toHaveLength(2)
    expect(groupPolicy.PolicyCustomerList[0].FirstName).toBe('Maria')
    expect(groupPolicy.PolicyCustomerList[0].IsPolicyHolder).toBe('Y')
    expect(groupPolicy.PolicyCustomerList[0].Email).toBe('lead76@example.com')
    expect(groupPolicy.PolicyLobList[0].PolicyRiskList).toHaveLength(2)
    expect(groupPolicy.GroupMembers).toEqual([
      { proposalNo: 'MIC-TMPHPC2-261210-000042', premium: '408.00', travellerIndex: 1 },
      { proposalNo: 'MIC-TMPHPC2-261210-000043', premium: '408.00', travellerIndex: 2 },
    ])

    // Single-quote answer (1 covered traveller: 30)
    const singleCoverage: CoverageOptionFormData = {
      carrierCode: 'MALAYAN',
      selectedPlan: {
        ...baseCoverageOption.selectedPlan!,
        TravellerPremiums: [
          { index: 0, is_lead: true, age_group: 'adult', age: 76, age_band: null, premium: null, is_insurable: false },
          { index: 1, is_lead: false, age_group: 'adult', age: 30, age_band: { min_age: 1, max_age: 64 }, premium: '408.00', is_insurable: true },
        ],
      },
    }
    const singlePolicy = igwFullQuoteToPolicyData(
      {
        id: 'single-1',
        proposal_number: 'MIC-TMPHPC2-261210-000099',
        party_type: 'individual',
        status: 'draft',
        insurer: { code: 'MIC', name: 'Malayan Insurance' },
        product: { code: 'MIC-TRAVEL-MASTER', name: 'Travel Master' },
        plan: { code: 'TMPHPC2', name: 'TM CSL ASIAN W/ COVID 500K' },
        premium: { amount: '408.00', currency: 'PHP' },
        trip: { traveler_count: 1, party_type: 'individual' },
        travellers: [{ is_principal_applicant: true, first_name: 'Luis', last_name: 'Santos', date_of_birth: '1996-02-02' }],
        expires_at: '2026-12-15T02:00:00.000000Z',
      },
      {
        travelDetails: { ...baseTravelDetails, travellers: [travelDetails3.travellers[0], travelDetails3.travellers[2]] },
        coverageOption: singleCoverage,
        travelersInfo: [travelersInfo3[0], travelersInfo3[2]],
      }
    )

    expect(singlePolicy.GroupMembers).toBeUndefined()
    expect(singlePolicy.NoOfTravellers).toBe(1)
    expect(singlePolicy.PolicyCustomerList).toHaveLength(1)
    expect(singlePolicy.PolicyCustomerList[0].FirstName).toBe('Luis')
    expect(singlePolicy.PolicyCustomerList[0].IsPolicyHolder).toBe('Y')
    expect(singlePolicy.PolicyCustomerList[0].Email).toBe('lead76@example.com')
    expect(singlePolicy.PolicyLobList[0].PolicyRiskList).toHaveLength(1)
  })
})

describe('child-only trips', () => {
  const travelDetails: TravelInsuranceFormData = {
    ...baseTravelDetails,
    travellers: [{ id: '2', dateOfBirth: '2018-02-20', isLead: true }],
  }
  const state = {
    travelDetails,
    coverageOption: baseCoverageOption,
    travelersInfo: [{ ...baseTravelersInfo[1], dateOfBirth: new Date(2018, 1, 20) }],
  }
  const policyHolder = {
    ...emptyPolicyHolder(),
    relationship: 'Parent',
    firstName: 'Ana',
    lastName: 'Santos',
    gender: 'F' as const,
    dateOfBirth: new Date(1990, 4, 5),
    idNumber: 'P7654321A',
    email: 'ana@example.com',
    mobileNumber: '9179876543',
  }

  it('sends the holder beside the travellers, never inside them', () => {
    const request = mapToIgwFullQuoteRequest({ ...state, policyHolder }, 'req-1', 'AGENT')
    expect(request.travellers).toHaveLength(1)
    expect(request.policyholder).toMatchObject({
      relationship: 'Parent',
      first_name: 'Ana',
      middle_name: null,
      suffix: null,
      date_of_birth: '1990-05-05',
      gender: 'female',
      mobile: '9179876543',
    })
  })

  it('omits policyholder when there is none', () => {
    expect(mapToIgwFullQuoteRequest(state, 'req-1', 'AGENT')).not.toHaveProperty('policyholder')
  })

  it('lists the holder first in PolicyCustomerList and marks no traveller as holder', () => {
    const policy = igwFullQuoteToPolicyData(
      {
        id: 'q1',
        proposal_number: 'MIC-TMPHPC2-261224-000001',
        status: 'draft',
        insurer: { code: 'MIC', name: 'Malayan Insurance' },
        product: { code: 'MIC-TRAVEL-MASTER', name: 'Travel Master' },
        plan: { code: 'TMPHPC2', name: 'TM CSL' },
        premium: { amount: '408.00', currency: 'PHP' },
        expires_at: '2026-12-31T00:00:00Z',
      },
      { ...state, policyHolder }
    )
    expect(policy.PolicyCustomerList.map((c) => c.IsPolicyHolder)).toEqual(['Y', 'N'])
    expect(policy.PolicyCustomerList[0].FirstName).toBe('Ana')
    expect(policy.PolicyLobList[0].PolicyRiskList).toHaveLength(1)
  })
})
