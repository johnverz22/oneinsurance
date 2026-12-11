/**
 * Full-quote and resume fixtures derived from travel-fe-contract.md (sample values only).
 */

export const fullQuoteSingle201 = {
  success: true,
  message: 'Successful',
  data: {
    proposal_number: 'OONA-ESS-261210-000011',
    id: '11111111-1111-4111-8111-111111111111',
    group_id: null,
    party_type: 'family' as const,
    status: 'draft',
    issue_unconfirmed: false,
    issue_incomplete_since: null,
    insurer: { code: 'OONA', name: 'Oona Insurance' },
    product: { code: 'OONA-TRAVEL', name: 'Oona Travel Protect' },
    plan: { code: 'OONA-ESSENTIAL', name: 'Essential Asia', sum_insured: '1000000.00' },
    premium: { amount: '1240.00', currency: 'PHP' },
    trip: {
      origin_country: 'PH',
      destination_countries: ['JP'],
      return_destination: null,
      trip_type: 'single',
      departure_date: '2026-12-20',
      return_date: '2026-12-23',
      traveler_count: 2,
      party_type: 'family' as const,
    },
    travellers: [
      {
        is_principal_applicant: true,
        first_name: 'Maria',
        last_name: 'Santos',
        date_of_birth: '1988-03-12',
        age_group: 'adult' as const,
        email: 'maria.santos@example.com',
        mobile: '+639171234567',
        selected_addons: ['covid19'],
      },
      {
        is_principal_applicant: false,
        first_name: 'Luis',
        last_name: 'Santos',
        date_of_birth: '2018-02-20',
        age_group: 'child' as const,
        email: null,
        mobile: '+639171234567',
        selected_addons: [],
      },
    ],
    payment: null,
    expires_at: '2026-12-15T02:00:00.000000Z',
    issued_at: null,
    created_at: '2026-12-10T02:00:00.000000Z',
    resume_token: '7d4f2b9e-single',
    resume_token_expires_at: '2027-01-09T02:00:00+00:00',
  },
}

export const fullQuoteGroup201 = {
  success: true,
  message: 'Successful',
  data: {
    proposal_number: 'MIC-TMPHPC2-261210-000042',
    id: '4e1d2c3b-8a9f-4b7e-9c6d-1a2b3c4d5e6f',
    party_type: 'individual' as const,
    status: 'draft',
    issue_unconfirmed: false,
    issue_incomplete_since: null,
    insurer: { code: 'MIC', name: 'Malayan Insurance' },
    product: { code: 'MIC-TRAVEL-MASTER', name: 'Travel Master' },
    plan: { code: 'TMPHPC2', name: 'TM CSL ASIAN W/ COVID 500K', sum_insured: '500000.00' },
    premium: { amount: '648.00', currency: 'PHP' },
    trip: {
      origin_country: 'PH',
      destination_countries: ['JP'],
      return_destination: null,
      trip_type: 'single',
      departure_date: '2026-12-20',
      return_date: '2026-12-23',
      traveler_count: 2,
      party_type: 'individual' as const,
    },
    payment: null,
    expires_at: '2026-12-15T02:00:00.000000Z',
    issued_at: null,
    created_at: '2026-12-10T02:00:00.000000Z',
    quotes: [
      {
        id: 'a1b2c3d4-0000-4000-8000-000000000001',
        group_id: '4e1d2c3b-8a9f-4b7e-9c6d-1a2b3c4d5e6f',
        proposal_number: 'MIC-TMPHPC2-261210-000042',
        status: 'draft',
        premium: { amount: '390.00', currency: 'PHP' },
        trip: { traveler_count: 1, party_type: 'individual' as const },
        travellers: [
          {
            is_principal_applicant: true,
            first_name: 'Maria',
            last_name: 'Santos',
            date_of_birth: '1956-03-12',
            age_group: 'adult' as const,
            email: 'maria.santos@example.com',
            mobile: '+639171234567',
            id_type: 'PASSPORT',
            id_number: '*****567A',
            certificate_number: null,
          },
        ],
        policy_no: null,
        expires_at: '2026-12-15T02:00:00.000000Z',
      },
      {
        id: 'a1b2c3d4-0000-4000-8000-000000000002',
        group_id: '4e1d2c3b-8a9f-4b7e-9c6d-1a2b3c4d5e6f',
        proposal_number: 'MIC-TMPHPC2-261210-000043',
        status: 'draft',
        premium: { amount: '258.00', currency: 'PHP' },
        trip: { traveler_count: 1, party_type: 'individual' as const },
        travellers: [
          {
            is_principal_applicant: true,
            first_name: 'Luis',
            last_name: 'Santos',
            date_of_birth: '2018-02-20',
            age_group: 'child' as const,
            email: null,
            mobile: '+639171234567',
            id_type: 'BIRTH_CERT',
            id_number: '*******0042',
            certificate_number: null,
          },
        ],
        policy_no: null,
        expires_at: '2026-12-15T02:00:00.000000Z',
      },
    ],
    resume_token: '7d4f2b9e-group',
    resume_token_expires_at: '2027-01-09T02:00:00+00:00',
  },
}

export const fullQuote422DobMismatch = {
  success: false,
  message: 'The given data was invalid.',
  errors: {
    'travellers.1.date_of_birth': [
      'Traveller 1 was compared with the birth date 2018-02-20. Compare again to quote a different birth date.',
    ],
  },
}

export const fullQuote422ViewOnlyPlan = {
  success: false,
  message: 'The given data was invalid.',
  errors: {
    plan_code: [
      'This plan was priced for viewing only: Traveller(s) 0 are outside the ages this plan insures.',
    ],
  },
}

export const fullQuote422AddonInvalid = {
  success: false,
  message: 'The given data was invalid.',
  errors: {
    'travellers.0.selected_addons': ['This plan does not offer: cruise.'],
  },
}

export const fullQuote422PrincipalMismatch = {
  success: false,
  message: 'The given data was invalid.',
  errors: {
    'travellers.1.is_principal_applicant': [
      'The principal applicant must be traveller 0, the lead at compare-quote.',
    ],
  },
}

export const resumeGroupResumable = {
  success: true,
  message: 'This quotation can be resumed.',
  data: {
    ...fullQuoteGroup201.data,
    state: 'resumable' as const,
    resumable: true,
  },
}
