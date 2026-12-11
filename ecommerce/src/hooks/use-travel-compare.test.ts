import { describe, expect, it } from 'vitest'
import { mapCompare422Errors } from './use-travel-compare'

describe('mapCompare422Errors', () => {
  it('maps travellers.1.date_of_birth to row 2 (index 1) dateOfBirth error', () => {
    const res = mapCompare422Errors({
      'travellers.1.date_of_birth': [
        'The travellers.1.date_of_birth field must be a date before today.',
      ],
    })
    expect(res.fieldErrors['travellers.1.dateOfBirth']).toBe(
      'Birth date must be before today'
    )
  })

  it('maps party_type and generic travellers errors to Check your travellers banner', () => {
    const res = mapCompare422Errors({
      party_type: ['A trip with one traveller is an Individual party.'],
    })
    expect(res.banner).toBe('Check your travellers')
  })

  it('maps lead error on travellers to travellers.lead', () => {
    const res = mapCompare422Errors({
      travellers: ['Exactly one traveller must be the lead.'],
    })
    expect(res.fieldErrors['travellers.lead']).toBe(
      'Exactly one traveller must be the lead.'
    )
    expect(res.banner).toBe('Exactly one traveller must be the lead.')
  })
})
