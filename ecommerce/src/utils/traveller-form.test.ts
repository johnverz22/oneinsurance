import { describe, expect, it } from 'vitest'
import { emptyTraveller, validateTravellers } from './traveller-form'

const validBase = () => ({
  ...emptyTraveller(),
  firstName: 'Maria',
  lastName: 'Santos',
  gender: 'F' as const,
  email: 'maria@example.com',
  mobileNumber: '9171234567',
  idType: 'PAS' as const,
  idNumber: 'AB123456B',
  idFrontUploaded: true,
  address: {
    province: 'Metro Manila',
    city: 'Makati',
    zipCode: '1200',
    line1: '12 Mabini St',
    line2: 'Brgy Poblacion',
  },
  dateOfBirth: new Date(1990, 0, 1),
  is_data_sharing_consent: true,
})

describe('validateTravellers', () => {
  it('requires email on lead (index 0) but allows empty email on non-lead (index 1)', () => {
    const lead = { ...validBase(), email: '' }
    const member = { ...validBase(), email: '' }

    const errs = validateTravellers([lead, member], undefined, ['1990-01-01', '1990-01-01'])
    expect(errs['0.email']).toBeTruthy()
    expect(errs['1.email']).toBeUndefined()
  })

  it('flags DOB mismatch against canonical search DOBs', () => {
    const lead = validBase()
    const errs = validateTravellers([lead], undefined, ['1991-02-02'])
    expect(errs['0.dateOfBirth']).toBe('Birth date does not match your search')
  })
})
