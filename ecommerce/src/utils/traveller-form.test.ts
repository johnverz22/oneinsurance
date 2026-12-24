import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TRAVELLER_FIELD_RULES,
  emptyPolicyHolder,
  emptyTraveller,
  validatePolicyHolders,
  validateTravellers,
} from './traveller-form'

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

  it('skips left-out travellers and requires email on the covered lead when original lead is left out', () => {
    const leftOutLead = {
      ...emptyTraveller(),
      dateOfBirth: new Date(1950, 11, 23),
      isPrincipalApplicant: true,
      email: '',
    }
    const coveredLeadMissingEmail = { ...validBase(), email: '' }
    const leftOutOther = {
      ...emptyTraveller(),
      dateOfBirth: new Date(1949, 0, 1),
      isPrincipalApplicant: false,
    }

    const errsMissingEmail = validateTravellers(
      [leftOutLead, coveredLeadMissingEmail, leftOutOther],
      undefined,
      ['1950-12-23', '1990-01-01', '1949-01-01'],
      '2027-01-10',
      new Set([0, 2]),
      1
    )
    expect(errsMissingEmail['1.email']).toBeTruthy()
    expect(Object.keys(errsMissingEmail)).toEqual(['1.email'])

    const errsValid = validateTravellers(
      [leftOutLead, validBase(), leftOutOther],
      undefined,
      ['1950-12-23', '1990-01-01', '1949-01-01'],
      '2027-01-10',
      new Set([0, 2]),
      1
    )
    expect(errsValid).toEqual({})
  })
})

const validHolder = () => ({
  ...emptyPolicyHolder(),
  relationship: 'Parent',
  firstName: 'Ana',
  lastName: 'Cruz',
  gender: 'F' as const,
  dateOfBirth: new Date(1990, 0, 1),
  idNumber: 'AB123456B',
  idFrontUploaded: true,
  email: 'ana@example.com',
  mobileNumber: '9171234567',
  address: { province: '1339', city: '133900', zipCode: '1000', line1: '1 Rizal St', line2: 'Brgy 1' },
  is_data_sharing_consent: true,
})

describe('validatePolicyHolders', () => {
  const run = (holder: ReturnType<typeof validHolder>) =>
    validatePolicyHolders([holder], DEFAULT_TRAVELLER_FIELD_RULES, '2027-01-10')

  it('accepts a complete adult holder', () => {
    expect(run(validHolder())).toEqual({})
  })

  it('rejects a minor, a missing relationship and a missing ID image', () => {
    const errors = run({
      ...validHolder(),
      dateOfBirth: new Date(2015, 0, 1),
      relationship: '',
      idFrontUploaded: false,
    })
    expect(errors['holder.0.dateOfBirth']).toContain('18 or older')
    expect(errors['holder.0.relationship']).toBeTruthy()
    expect(errors['holder.0.idFrontUploaded']).toBeTruthy()
  })

  it('allows a solo child traveller', () => {
    const child = { ...validBase(), dateOfBirth: new Date(2018, 0, 1) }
    expect(validateTravellers([child], undefined, ['2018-01-01'], '2027-01-10')).toEqual({})
  })
})
