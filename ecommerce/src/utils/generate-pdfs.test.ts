import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createQuotePDF } from './generate-quote-pdf'
import { buildCoverageSummaryDoc, buildReceiptDoc } from './generate-policy-pdfs'
import { emptyTraveller } from './traveller-form'
import type { FullQuoteResponse } from '@/types/travel-insurance/policy-types'
import type { TravelInsuranceFormData } from '@/types/travel-insurance/travel-insurance-request'

function makeTravelDetails(
  partyType: 'individual' | 'family' | 'group',
  dobs: string[]
): TravelInsuranceFormData {
  return {
    partyType,
    travellers: dobs.map((dob, i) => ({
      id: `t-${i}`,
      dateOfBirth: dob,
      isLead: i === 0,
    })),
    travelDetailList: [
      {
        DisplaySequence: 1,
        PlaceOfOrgin: 'PHILIPPINES',
        TravelCountry: 'JAPAN',
        TravelCoverageArea: 'APAC',
      },
    ],
    departureDate: new Date(2026, 11, 20),
    returnDate: new Date(2026, 11, 23),
    isAnnualMultiTrip: false,
    agreedToTerms: true,
  }
}

function makeTravellerInfo(firstName: string, dob: string, isLead: boolean, addons: string[] = []) {
  return {
    ...emptyTraveller(),
    firstName,
    lastName: 'Santos',
    gender: 'F' as const,
    email: isLead ? 'lead@example.com' : '',
    mobileNumber: '9171234567',
    idNumber: 'P1234567A',
    dateOfBirth: new Date(`${dob}T00:00:00`),
    isPrincipalApplicant: isLead,
    selectedAddons: addons,
    is_data_sharing_consent: true,
    address: {
      line1: '123 Rizal St',
      line2: 'Brgy 1',
      city: '137404',
      province: '1374',
      zipCode: '1630',
    },
  }
}

describe('PDF generators (T7.1 & T7.2)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  })

  it('createQuotePDF generates Individual x1, Individual x2 group, and Family x3 PDFs', async () => {
    const baseApi: FullQuoteResponse = {
      success: true,
      message: 'OK',
      data: {
        ProposalNo: 'MIC-PROP-001',
        DuePremium: 390,
        GrossPremium: 390,
        BeforeVatPremium: 390,
        LGT: 0,
        ProductName: 'Travel Master',
        PlanCode: 'TMPHPC2',
        PolicyCustomerList: [],
        PolicyLobList: [],
      } as unknown as FullQuoteResponse['data'],
    }

    const res1 = await createQuotePDF({
      travelDetails: makeTravelDetails('individual', ['1988-03-12']),
      travelersInfo: [makeTravellerInfo('Maria', '1988-03-12', true)],
      apiResponse: baseApi,
      planName: 'TM CSL ASIAN',
      providerName: 'Malayan Insurance',
    })
    expect(res1.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)

    const res2 = await createQuotePDF({
      travelDetails: makeTravelDetails('individual', ['1988-03-12', '2018-02-20']),
      travelersInfo: [
        makeTravellerInfo('Maria', '1988-03-12', true),
        makeTravellerInfo('Luis', '2018-02-20', false),
      ],
      apiResponse: {
        ...baseApi,
        data: {
          ...baseApi.data,
          DuePremium: 648,
          GrossPremium: 648,
          BeforeVatPremium: 648,
          PartyType: 'individual',
          GroupMembers: [
            { proposalNo: 'MIC-PROP-001', premium: '390.00', travellerIndex: 0 },
            { proposalNo: 'MIC-PROP-002', premium: '258.00', travellerIndex: 1 },
          ],
        },
      },
      planName: 'TM CSL ASIAN',
      providerName: 'Malayan Insurance',
    })
    expect(res2.proposalNos).toEqual(['MIC-PROP-001', 'MIC-PROP-002'])
    expect(res2.doc.getNumberOfPages()).toBeGreaterThanOrEqual(2)

    const res3 = await createQuotePDF({
      travelDetails: makeTravelDetails('family', ['1988-03-12', '1986-05-01', '2018-02-20']),
      travelersInfo: [
        makeTravellerInfo('Maria', '1988-03-12', true, ['covid19']),
        makeTravellerInfo('Jose', '1986-05-01', false, []),
        makeTravellerInfo('Luis', '2018-02-20', false, ['cruise']),
      ],
      apiResponse: {
        ...baseApi,
        data: {
          ...baseApi.data,
          ProposalNo: 'OONA-PROP-001',
          DuePremium: 1850,
          GrossPremium: 1850,
          BeforeVatPremium: 1850,
          PartyType: 'family',
        },
      },
      planName: 'Essential Asia',
      providerName: 'Oona Insurance',
    })
    expect(res3.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })

  it('buildCoverageSummaryDoc and buildReceiptDoc support per-policy and group receipt data', async () => {
    const covDoc = await buildCoverageSummaryDoc({
      policyNo: 'POL-001',
      proposalNo: 'MIC-PROP-001',
      certificateNumbers: ['ECOC-001'],
      planName: 'TM CSL ASIAN',
      insurer: 'Malayan Insurance',
      route: 'Philippines - Japan',
      dates: '20 Dec - 23 Dec 2026',
      duration: '4 days',
      travellers: [
        { name: 'Maria Santos', ageGroup: 'Adult', certificateNumber: 'ECOC-001', isLead: true },
      ],
      recipient: 'Maria Santos',
      groups: [{ title: 'Medical', rows: [{ label: 'Emergency Medical', value: 'PHP 500,000' }] }],
      premium: 390,
      payment: {
        reference: 'PAY-123',
        total: 648,
        paidAt: '10 Dec 2026',
        method: 'GCash',
      },
    })
    expect(covDoc.getNumberOfPages()).toBeGreaterThanOrEqual(1)

    const recDoc = await buildReceiptDoc({
      policyNo: 'POL-001',
      proposalNo: 'MIC-PROP-001',
      planName: 'TM CSL ASIAN',
      insurer: 'Malayan Insurance',
      route: 'Philippines - Japan',
      dates: '20 Dec - 23 Dec 2026',
      duration: '4 days',
      travellers: '2 travellers',
      recipient: 'Maria Santos',
      groups: [],
      payment: {
        reference: 'PAY-123',
        total: 648,
        paidAt: '10 Dec 2026',
        method: 'GCash',
      },
      group: {
        policies: [
          { policyNo: 'POL-001', premium: 390, travellerName: 'Maria Santos' },
          { policyNo: 'POL-002', premium: 258, travellerName: 'Luis Santos' },
        ],
        total: 648,
      },
    })
    expect(recDoc.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })
  it('issues one cover-notes PDF per traveller and one shared receipt (N travellers = N policies)', async () => {
    const base = {
      planName: 'TM CSL ASIAN',
      insurer: 'Malayan Insurance',
      route: 'Philippines - Japan - Philippines',
      dates: '24 Dec - 31 Dec 2026',
      duration: '8 days',
      groups: [],
      payment: { reference: 'NUXKMD1', total: 816, paidAt: '17 Dec 2026', method: 'GCash' },
    }
    const policies = [
      { policyNo: 'P001', proposalNo: 'MIC-1', name: 'Steve Dela Cruz', premium: 408 },
      { policyNo: 'P002', proposalNo: 'MIC-2', name: 'Ana Dela Cruz', premium: 408 },
    ]

    const covDocs = await Promise.all(
      policies.map((p) =>
        buildCoverageSummaryDoc({
          ...base,
          policyNo: p.policyNo,
          proposalNo: p.proposalNo,
          travellers: [{ name: p.name, ageGroup: 'Adult', certificateNumber: null }],
          recipient: p.name,
          premium: p.premium,
        })
      )
    )
    expect(covDocs).toHaveLength(2)
    covDocs.forEach((d) => expect(d.getNumberOfPages()).toBeGreaterThanOrEqual(1))

    const receipt = await buildReceiptDoc({
      ...base,
      policyNo: 'P001',
      proposalNo: 'MIC-1',
      proposalNos: ['MIC-1', 'MIC-2'],
      travellers: '2 travellers',
      recipient: 'Steve Dela Cruz',
      group: {
        policies: policies.map((p) => ({ policyNo: p.policyNo, premium: p.premium, travellerName: p.name })),
        total: 816,
      },
    })
    expect(receipt.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })
})
