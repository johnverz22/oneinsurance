import { describe, expect, it } from 'vitest'
import { interpretAgeGroupValidation } from './age-group-check'

describe('interpretAgeGroupValidation (Step 7)', () => {
  it('blocks a row whose age_group_is_valid is false and shows failing insurer expected group', () => {
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['MIC', 'OONA'],
        travellers: [
          {
            index: 0,
            age: 30,
            age_group_is_valid: false,
            insurable_by: ['MIC', 'OONA'],
            insurers: [
              {
                code: 'MIC',
                is_valid: false,
                age_group: { expected: 'adult', sent: 'child' },
              },
            ],
          },
        ],
      },
    })

    expect(res.canProceed).toBe(false)
    expect(res.rowErrors['travellers.0.ageGroup']).toBe(
      'At 30 on departure, this traveler is an Adult.'
    )
  })

  it('Step 12: uses insurer own age_group.message when status is invalid', () => {
    const ownMessage =
      'Traveller 1 is marked as child but is adult to Oona Insurance, which counts ages 18 and over as adult: born 1 May 1996, 30 years old on the departure date (10 January 2027). Change the age group to adult, or correct the birth date.'
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['MIC', 'OONA'],
        travellers: [
          {
            index: 0,
            age: 30,
            age_group_is_valid: false,
            insurable_by: ['MIC', 'OONA'],
            insurers: [
              {
                code: 'OONA',
                is_valid: false,
                age_group: { status: 'invalid', expected: 'adult', sent: 'child', message: ownMessage },
              },
            ],
          },
        ],
      },
    })

    expect(res.canProceed).toBe(false)
    expect(res.rowErrors['travellers.0.ageGroup']).toBe(ownMessage)
  })

  it('Step 12: falls back to generated text when age_group.message is absent', () => {
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC'],
        insurable_by: ['MIC'],
        travellers: [
          {
            index: 0,
            age: 30,
            age_group_is_valid: false,
            insurable_by: ['MIC'],
            insurers: [
              { code: 'MIC', is_valid: false, age_group: { expected: 'adult', sent: 'child' } },
            ],
          },
        ],
      },
    })

    expect(res.canProceed).toBe(false)
    expect(res.rowErrors['travellers.0.ageGroup']).toBe(
      'At 30 on departure, this traveler is an Adult.'
    )
  })

  it('warns without blocking when an insurer is missing from a row insurable_by, or top-level insurable_by / insurers is empty', () => {
    const partial = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['OONA'],
        travellers: [
          {
            index: 0,
            age: 78,
            age_group_is_valid: true,
            insurable_by: ['OONA'],
          },
        ],
      },
    })
    expect(partial.canProceed).toBe(true)
    expect(partial.warnings).toContain('Malayan plans will be view-only for Traveler 1.')

    const noneBuyable = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC'],
        insurable_by: [],
        travellers: [],
      },
    })
    expect(noneBuyable.canProceed).toBe(true)
    expect(noneBuyable.warnings).toContain('No plan can be bought for this party.')

    const noInsurers = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: [],
        insurable_by: [],
        travellers: [],
      },
    })
    expect(noInsurers.canProceed).toBe(true)
    expect(noInsurers.warnings).toContain('No insurer serves this trip.')
  })

  it('Step 12: uses insurable_age.message for warn when status is invalid', () => {
    const ownMessage =
      'Traveller 1 is not insurable: born 12 March 1946, 80 years old on the departure date (10 January 2027), above Malayan Insurance\'s maximum age of 75 (it insures ages 1 to 75).'
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['OONA'],
        travellers: [
          {
            index: 0,
            age: 80,
            age_group_is_valid: true,
            insurable_by: ['OONA'],
            insurers: [
              {
                code: 'MIC',
                is_valid: false,
                insurable_age: { status: 'invalid', min_age: 1, max_age: 75, message: ownMessage },
              },
            ],
          },
        ],
      },
    })
    expect(res.canProceed).toBe(true)
    expect(res.warnings).toContain(ownMessage)
  })

  it('Step 12: does not show not_checked insurable_age.message to customers', () => {
    const notCheckedMessage = 'Oona Insurance has no insurable age range on file.'
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['MIC'],
        travellers: [
          {
            index: 0,
            age: 30,
            age_group_is_valid: true,
            insurable_by: ['MIC'],
            insurers: [
              {
                code: 'OONA',
                is_valid: false,
                insurable_age: { status: 'not_checked', message: notCheckedMessage },
              },
            ],
          },
        ],
      },
    })
    expect(res.canProceed).toBe(true)
    // Falls back to generated text; never shows the not_checked message
    for (const w of res.warnings) {
      expect(w).not.toContain(notCheckedMessage)
    }
  })

  it('never blocks on not_checked, 429, 503, or 404', () => {
    expect(
      interpretAgeGroupValidation(200, { data: { not_checked: true } }).canProceed
    ).toBe(true)
    expect(
      interpretAgeGroupValidation(200, {
        data: {
          insurers: ['MIC', 'OONA'],
          travellers: [{ index: 0, not_checked: true, insurable_by: [] }],
        },
      })
    ).toMatchObject({ canProceed: true, warnings: [] })
    expect(interpretAgeGroupValidation(429, null).canProceed).toBe(true)
    expect(interpretAgeGroupValidation(503, null).canProceed).toBe(true)
    expect(interpretAgeGroupValidation(404, null).canProceed).toBe(true)
  })

  it('treats per-insurer is_valid=false as a non-blocking warning when age_group_is_valid is not false', () => {
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['MIC', 'OONA'],
        travellers: [
          {
            index: 0,
            age: 76,
            age_group_is_valid: true,
            insurable_by: ['MIC', 'OONA'],
            insurers: [
              { code: 'MIC', is_valid: true },
              { code: 'OONA', is_valid: false },
            ],
          },
        ],
      },
    })
    expect(res.canProceed).toBe(true)
    expect(res.warnings).toContain('Oona plans will be view-only for Traveler 1.')
  })

  it('maps 422 field errors and gateway-only messages', () => {
    const field422 = interpretAgeGroupValidation(422, {
      success: false,
      errors: {
        'travellers.1.date_of_birth': ['Birth date must be before today.'],
      },
    })
    expect(field422.canProceed).toBe(false)
    expect(field422.rowErrors['travellers.1.dateOfBirth']).toBe(
      'Birth date must be before today.'
    )

    const msg422 = interpretAgeGroupValidation(422, {
      success: false,
      message: 'Gateway refused request.',
    })
    expect(msg422.canProceed).toBe(false)
    expect(msg422.blockingMessage).toBe('Gateway refused request.')
  })

  it('handles live API shape without top-level data.insurers without emitting false "No insurer serves this trip."', () => {
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurable_by: ['MIC', 'OONA'],
        travellers: [
          {
            index: 0,
            age: 37,
            age_group_is_valid: true,
            insurable_by: ['MIC', 'OONA'],
            insurers: [
              { insurer: { code: 'MIC', name: 'Malayan Insurance' }, is_valid: true },
              { insurer: { code: 'OONA', name: 'Oona Insurance' }, is_valid: true },
            ],
          },
        ],
      },
    })

    expect(res.canProceed).toBe(true)
    expect(res.warnings).toEqual([])
  })
})
