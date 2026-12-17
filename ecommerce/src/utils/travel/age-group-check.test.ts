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
      'At 30 on departure, this traveller is an Adult.'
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
      'At 30 on departure, this traveller is an Adult.'
    )
  })

  it('splits insurable_by warnings between Individual and Family/Group parties (Step 18)', () => {
    const body = {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['OONA'],
        travellers: [
          {
            index: 0,
            age: 40,
            age_group_is_valid: true,
            insurable_by: ['MIC', 'OONA'],
          },
          {
            index: 1,
            age: 78,
            age_group_is_valid: true,
            insurable_by: ['OONA'],
          },
        ],
      },
    }

    const individual = interpretAgeGroupValidation(200, body, 'individual')
    expect(individual.canProceed).toBe(true)
    expect(individual.warnings).toContain(
      "Traveller 2 is not insurable: Malayan won't cover this traveller, but may still offer plans for the others."
    )

    const family = interpretAgeGroupValidation(200, body, 'family')
    expect(family.canProceed).toBe(true)
    expect(family.warnings).toContain(
      "Traveller 2 is not insurable: Malayan won't offer plans for this party."
    )

    // Individual party where top-level insurable_by is [] because each insurer
    // covers a different traveller: do NOT emit a "No insurer will offer a plan" warning.
    const splitInsurers = interpretAgeGroupValidation(
      200,
      {
        success: true,
        data: {
          insurers: ['MIC', 'OONA'],
          insurable_by: [],
          travellers: [
            { index: 0, age: 40, age_group_is_valid: true, insurable_by: ['MIC'] },
            { index: 1, age: 78, age_group_is_valid: true, insurable_by: ['OONA'] },
          ],
        },
      },
      'individual'
    )
    expect(splitInsurers.canProceed).toBe(true)
    expect(splitInsurers.warnings).not.toContain('No insurer will offer a plan for this party.')

    // Individual party where NO insurer can insure anyone -> warn
    const individualNone = interpretAgeGroupValidation(
      200,
      {
        success: true,
        data: {
          insurers: ['MIC'],
          insurable_by: [],
          travellers: [{ index: 0, age: 78, age_group_is_valid: true, insurable_by: [] }],
        },
      },
      'individual'
    )
    expect(individualNone.canProceed).toBe(true)
    expect(individualNone.warnings).toContain('No insurer will offer a plan for this party.')

    const familyNone = interpretAgeGroupValidation(
      200,
      {
        success: true,
        data: {
          insurers: ['MIC'],
          insurable_by: [],
          travellers: [],
        },
      },
      'family'
    )
    expect(familyNone.canProceed).toBe(true)
    expect(familyNone.warnings).toContain('No insurer will offer a plan for this party.')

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

  it('Step 12 + 18: uses insurable_age.message with party-specific suffix when status is invalid', () => {
    const ownMessage =
      'Traveller 1 is not insurable: born 12 March 1946, 80 years old on the departure date (10 January 2027), above Malayan Insurance\'s maximum age of 75 (it insures ages 1 to 75).'
    const body = {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['OONA'],
        travellers: [
          {
            index: 0,
            age: 40,
            age_group_is_valid: true,
            insurable_by: ['MIC', 'OONA'],
          },
          {
            index: 1,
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
    }
    const indRes = interpretAgeGroupValidation(200, body, 'individual')
    expect(indRes.canProceed).toBe(true)
    expect(indRes.warnings).toContain(
      `${ownMessage} Malayan won't cover this traveller, but may still offer plans for the others.`
    )

    const famRes = interpretAgeGroupValidation(200, body, 'family')
    expect(famRes.canProceed).toBe(true)
    expect(famRes.warnings).toContain(
      `${ownMessage} Malayan won't offer plans for this party.`
    )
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
    expect(res.warnings).toContain("Traveller 1 is not insurable: Oona won't offer plans for this traveller.")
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

describe('interpretAgeGroupValidation viewOnlyRows', () => {
  it('flags only the rows an insurer will not cover', () => {
    const res = interpretAgeGroupValidation(
      200,
      {
        success: true,
        data: {
          insurers: ['MIC', 'OONA'],
          insurable_by: ['OONA'],
          travellers: [
            { index: 0, age: 30, insurable_by: ['MIC', 'OONA'] },
            { index: 1, age: 80, insurable_by: ['OONA'] },
          ],
        },
      },
      'individual'
    )

    expect(res.checked).toBe(true)
    expect(res.canProceed).toBe(true)
    expect(res.viewOnlyRows).toEqual([1])
  })

  it('returns no view-only rows when every insurer covers every traveller', () => {
    const res = interpretAgeGroupValidation(200, {
      success: true,
      data: {
        insurers: ['MIC', 'OONA'],
        insurable_by: ['MIC', 'OONA'],
        travellers: [{ index: 0, age: 30, insurable_by: ['MIC', 'OONA'] }],
      },
    })

    expect(res.viewOnlyRows).toEqual([])
  })
})
