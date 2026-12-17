/**
 * Compare-quote fixture cards derived from travel-fe-contract.md (sample values only).
 * Typed against InsurancePlanSchema once T4.1 lands.
 */

export const malayanIndividualX2Card = {
  insurer: { code: 'MIC', name: 'Malayan Insurance', logo_url: null },
  product: { code: 'MIC-TRAVEL-MASTER', name: 'Travel Master' },
  plan: { code: 'TMPHPC2', name: 'TM CSL ASIAN W/ COVID 500K', sum_insured: '500000.00' },
  zone: { code: 'ASIAN', name: 'Asian' },
  party_type: 'individual' as const,
  premium: { amount: '648.00', currency: 'PHP' },
  traveller_premiums: [
    {
      index: 0,
      is_lead: true,
      age_group: 'adult' as const,
      age: 70,
      age_band: { min_age: 68, max_age: 70 },
      premium: '390.00',
      is_insurable: true,
    },
    {
      index: 1,
      is_lead: false,
      age_group: 'child' as const,
      age: 8,
      age_band: { min_age: 1, max_age: 64 },
      premium: '258.00',
      is_insurable: true,
    },
  ],
  is_view_only: false,
  view_only_reason: null,
  coverages: [
    {
      category: 'Emergency Medical Treatment',
      name: 'Coronavirus-19, Sickness and Accidents',
      is_included: true,
      addon_code: null,
      limit: {
        type: 'amount',
        amount: '500000.00',
        sub_limit_amount: null,
        sub_limit_per: null,
        per_unit: null,
        per_unit_size: null,
        max_units: null,
        waiting_period_hours: null,
        notes: null,
      },
    },
  ],
}

/**
 * Step 18 (IGW #64–#66): an Individual party where Malayan can insure only
 * some travellers. The card covers travellers 1 and 3 (premium = their total),
 * traveller 2 is left out with is_insurable:false, premium and age_band null.
 */
export const malayanPartialIndividualX3Card = {
  ...malayanIndividualX2Card,
  plan: { code: 'TMPHPC1', name: 'TM CSL ASIAN 500K', sum_insured: '500000.00' },
  premium: { amount: '816.00', currency: 'PHP' },
  traveller_premiums: [
    {
      index: 0,
      is_lead: true,
      age_group: 'adult' as const,
      age: 40,
      age_band: { min_age: 1, max_age: 64 },
      premium: '408.00',
      is_insurable: true,
    },
    {
      index: 1,
      is_lead: false,
      age_group: 'adult' as const,
      age: 76,
      age_band: null,
      premium: null,
      is_insurable: false,
    },
    {
      index: 2,
      is_lead: false,
      age_group: 'adult' as const,
      age: 30,
      age_band: { min_age: 1, max_age: 64 },
      premium: '408.00',
      is_insurable: true,
    },
  ],
  is_view_only: false,
  view_only_reason: null,
}

/** Partial uninsurable entry matching the card above (is_partial: true). */
export const malayanPartialUninsurableEntry = {
  insurer: { code: 'MIC', name: 'Malayan Insurance', logo_url: null },
  product: { code: 'MIC-TRAVEL-MASTER', name: 'Travel Master' },
  reason: 'age_outside_range',
  message:
    'Malayan Insurance will insure the other travellers only. Traveller 2 is not insurable: 76 years old on the departure date, above Malayan Insurance\u2019s maximum age of 75 (it insures ages 1 to 75).',
  travellers: [
    {
      index: 1,
      age: 76,
      message:
        'Traveller 2 is not insurable: 76 years old on the departure date, above Malayan Insurance\u2019s maximum age of 75 (it insures ages 1 to 75).',
    },
  ],
  plans: [],
  is_partial: true,
}

/** Full-refusal entry: the insurer offers no plans for this party. */
export const malayanFullRefusalUninsurableEntry = {
  insurer: { code: 'MIC', name: 'Malayan Insurance', logo_url: null },
  product: { code: 'MIC-TRAVEL-MASTER', name: 'Travel Master' },
  reason: 'age_outside_range',
  message:
    'Not insurable by Malayan Insurance. Traveller 1 is not insurable: 80 years old on the departure date, above Malayan Insurance\u2019s maximum age of 75 (it insures ages 1 to 75).',
  travellers: [
    {
      index: 0,
      age: 80,
      message:
        'Traveller 1 is not insurable: 80 years old on the departure date, above Malayan Insurance\u2019s maximum age of 75 (it insures ages 1 to 75).',
    },
  ],
  plans: [],
  is_partial: false,
}

export const oonaCardWithAddons = {
  insurer: { code: 'OONA', name: 'Oona Insurance', logo_url: null },
  product: { code: 'OONA-TRAVEL', name: 'Oona Travel Protect' },
  plan: { code: 'OONA-ESSENTIAL', name: 'Essential Asia', sum_insured: '1000000.00' },
  zone: { code: 'ASIA', name: 'Asia' },
  premium: { amount: '820.00', currency: 'PHP' },
  coverages: [
    {
      category: 'Emergency Medical Treatment',
      name: 'Accidental & Sickness Medical',
      is_included: true,
      addon_code: null,
      limit: {
        type: 'amount',
        amount: '1000000.00',
        sub_limit_amount: null,
        sub_limit_per: null,
        per_unit: null,
        per_unit_size: null,
        max_units: null,
        waiting_period_hours: null,
        notes: null,
      },
    },
    {
      category: 'Optional Benefits',
      name: 'COVID-19 Medical Coverage',
      is_included: false,
      addon_code: 'covid19',
      limit: {
        type: 'amount',
        amount: '250000.00',
        sub_limit_amount: null,
        sub_limit_per: null,
        per_unit: null,
        per_unit_size: null,
        max_units: null,
        waiting_period_hours: null,
        notes: null,
      },
    },
    {
      category: 'Optional Benefits',
      name: 'COVID-19 Quarantine Allowance',
      is_included: false,
      addon_code: 'covid19',
      limit: {
        type: 'amount',
        amount: '15000.00',
        sub_limit_amount: null,
        sub_limit_per: null,
        per_unit: null,
        per_unit_size: null,
        max_units: null,
        waiting_period_hours: null,
        notes: null,
      },
    },
    {
      category: 'Optional Benefits',
      name: 'Cruise Cover',
      is_included: false,
      addon_code: 'cruise',
      limit: {
        type: 'amount',
        amount: '100000.00',
        sub_limit_amount: null,
        sub_limit_per: null,
        per_unit: null,
        per_unit_size: null,
        max_units: null,
        waiting_period_hours: null,
        notes: null,
      },
    },
    {
      category: 'Optional Benefits',
      name: 'Adventure / Non-Selectable Benefit',
      is_included: false,
      addon_code: null,
      limit: {
        type: 'amount',
        amount: '50000.00',
        sub_limit_amount: null,
        sub_limit_per: null,
        per_unit: null,
        per_unit_size: null,
        max_units: null,
        waiting_period_hours: null,
        notes: null,
      },
    },
  ],
}

export const malayanFamilyCard = {
  ...malayanIndividualX2Card,
  plan: { code: 'TMPHFAM1', name: 'TM FAMILY ASIAN 500K', sum_insured: '500000.00' },
  party_type: 'family' as const,
  premium: { amount: '1150.00', currency: 'PHP' },
  traveller_premiums: [
    {
      index: 0,
      is_lead: true,
      age_group: 'adult' as const,
      age: 38,
      age_band: { min_age: 18, max_age: 64 },
      premium: '1150.00',
      is_insurable: true,
    },
    {
      index: 1,
      is_lead: false,
      age_group: 'adult' as const,
      age: 36,
      age_band: { min_age: 18, max_age: 64 },
      premium: '0.00',
      is_insurable: true,
    },
    {
      index: 2,
      is_lead: false,
      age_group: 'child' as const,
      age: 8,
      age_band: { min_age: 1, max_age: 17 },
      premium: '0.00',
      is_insurable: true,
    },
  ],
}
