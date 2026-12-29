import { format } from 'date-fns'
import { z } from 'zod'
import {
  InsurancePlanSchema,
  TravelDetailSchema,
  TravelInsuranceDataSchema,
} from '../plan'
import { deriveAgeGroup, parseLocalIsoDate, toLocalIsoDate } from '@/utils/travel/age'
import { isChildOnlyTrip, MAX_TRAVELLERS } from '@/utils/travel/travellers'

export const TravelCoverageAreaEnum = z.enum([
  'APAC',
  'SCHENGEN',
  'DOMESTIC',
  'WORLD',
])

export type Country = { code: string; name: string; flag: string }
export type TravelCoverageArea = z.infer<typeof TravelCoverageAreaEnum>
export type TravelCoverage = Record<TravelCoverageArea, Country[]>

export const partyTypeSchema = z.enum(['individual', 'family', 'group'], {
  error: 'Please select a party type',
})

export const travellerEntrySchema = z.object({
  id: z.string().min(1),
  dateOfBirth: z.string(),
  isLead: z.boolean(),
  ageGroup: z.enum(['adult', 'child']).optional(),
  displayIndex: z.number().optional(),
})

export const travelInsuranceSchema = z
  .object({
    partyType: partyTypeSchema,
    travellers: z
      .array(travellerEntrySchema)
      .min(1, 'At least one traveller is required')
      .max(MAX_TRAVELLERS, `Maximum ${MAX_TRAVELLERS} travellers allowed`),
    travelDetailList: z
      .array(TravelDetailSchema)
      .min(1, 'Must have at least one pair of origin and destination'),
    departureDate: z.date({ message: 'Departure date is required' }),
    returnDate: z.date({ message: 'Return date is required' }),
    isAnnualMultiTrip: z.boolean(),
    returnDestination: z.string().optional(),
    agreedToTerms: z.boolean().refine((val) => val === true, {
      message: 'You must agree to the terms and conditions',
    }),
  })
  .refine(
    (data) => {
      if (!data.returnDate) return false

      const departure = new Date(data.departureDate)
      const returnDate = new Date(data.returnDate)
      return returnDate >= departure
    },
    {
      message: 'Return date must be on or after departure date',
      path: ['returnDate'],
    }
  )
  .superRefine((data, ctx) => {
    if (data.travellers.length === 1 && data.partyType !== 'individual') {
      ctx.addIssue({
        code: 'custom',
        path: ['partyType'],
        message: 'A trip with one traveller must be an Individual party',
      })
    }

    if (data.partyType !== 'individual' && data.travellers.length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['travellers'],
        message: 'Family or group trips require at least 2 travellers',
      })
    }

    const todayIso = format(new Date(), 'yyyy-MM-dd')
    const departureIso = toLocalIsoDate(data.departureDate)

    data.travellers.forEach((traveller, idx) => {
      if (!traveller.dateOfBirth) {
        ctx.addIssue({
          code: 'custom',
          path: ['travellers', idx, 'dateOfBirth'],
          message: 'Enter the traveller’s birth date',
        })
        return
      }
      const parsed = parseLocalIsoDate(traveller.dateOfBirth)
      if (!parsed || traveller.dateOfBirth >= todayIso) {
        ctx.addIssue({
          code: 'custom',
          path: ['travellers', idx, 'dateOfBirth'],
          message: 'Birth date must be in the past',
        })
      }
    })

    const leads = data.travellers.filter((t) => t.isLead)
    if (leads.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['travellers'],
        message: 'Exactly one traveller must be the principal',
      })
    }

    if (departureIso && !isChildOnlyTrip(data.travellers, departureIso)) {
      const hasAdult = data.travellers.some(
        (t) => deriveAgeGroup(t.dateOfBirth, departureIso) === 'adult'
      )
      if (!hasAdult) {
        ctx.addIssue({
          code: 'custom',
          path: ['travellers'],
          message:
            'At least one traveller must be 18 or older on the departure date.',
        })
      } else if (
        leads.length === 1 &&
        deriveAgeGroup(leads[0].dateOfBirth, departureIso) !== 'adult'
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['travellers'],
          message: 'Principal traveller must be 18 or older on the departure date.',
        })
      }
    }
  })

export type TravelInsuranceFormData = z.infer<typeof travelInsuranceSchema>

export const CoverageOptionSchema = z.object({
  selectedPlan: InsurancePlanSchema.optional(),
  carrierCode: z.string().min(1),
})

export type CoverageOptionFormData = z.infer<typeof CoverageOptionSchema>

export const PhilippineIdType = z.enum([
  'VOT', // VOTER'S ID
  'POS', // POSTAL ID
  'SSS', // SOCIAL SECURITY SYSTEM NUMBER
  'UMI', // UNIFIED MULTI-PURPOSE ID
  'PAS', // PASSPORT
  'TIN', // TAX IDENTIFICATION NUMBER
  'DRI', // DRIVER LICENSE NUMBER
  'PRC', // PROFESSIONAL REGULATION COMMISSION
  'PID', // PHILHEALTH
  'EPH', // E-PHILSYS
  'PHI', // PHILSYS
  'BID', // BARANGAY ID
  'SCC', // SENIOR CITIZEN ID
  'OTH', // OTHER
])

export type PhilippineIdTypeEnum = z.infer<typeof PhilippineIdType>

// ID Number format validators
export const formatValidators = {
  VOT: z
    .string()
    .min(1, 'Voter ID is required')
    .max(25, 'Voter ID must be at most 25 characters'),

  POS: z
    .string()
    .regex(
      /^[A-Z0-9]{8,12}$/,
      'Postal ID format: 8-12 alphanumeric characters'
    ),

  SSS: z.string().regex(/^\d{2}-\d{7}-\d{1}$/, 'SSS ID format: 00-0000000-0'),

  UMI: z.string().regex(/^\d{4}-\d{7}-\d{1}$/, 'UMID format: 0000-0000000-0'),

  PAS: z
    .string()
    .regex(
      /^[A-Z][A-Z0-9]\d{6}[A-Z0-9]$/,
      'Passport format: AB123456B, A01234565)'
    ),

  TIN: z
    .string()
    .regex(/^\d{3}-\d{3}-\d{3}-\d{3}$/, 'TIN format: 000-000-000-000'),

  DRI: z
    .string()
    .regex(
      /^[A-Z]\d{2}-\d{2}-\d{6}$/,
      "Driver's License format: A00-00-000000"
    ),

  PRC: z
    .string()
    .min(5, 'PRC ID format varies, minimum 5 characters')
    .max(20, 'PRC ID format varies, maximum 20 characters'),

  PID: z
    .string()
    .regex(/^\d{2}-\d{9}-\d{1}$/, 'PhilHealth ID format: 00-000000000-0'),

  EPH: z
    .string()
    .regex(
      /^\d{4}-\d{4}-\d{4}-\d{4}$/,
      'e-PhilSys ID format: 0000-0000-0000-0000'
    ),

  PHI: z
    .string()
    .regex(
      /^\d{4}-\d{4}-\d{4}-\d{4}$/,
      'PhilSys ID format: 0000-0000-0000-0000'
    ),

  BID: z
    .string()
    .min(5, 'Barangay ID format varies, minimum 5 characters')
    .max(20, 'Barangay ID format varies, maximum 20 characters'),

  SCC: z
    .string()
    .min(5, 'Senior Citizen ID format varies, minimum 5 characters')
    .max(20, 'Senior Citizen ID format varies, maximum 20 characters'),

  OTH: z.string().min(3, 'Other ID format varies, minimum 3 characters'),
}

export const PH_ID_TYPES = {
  VOT: "Voter's ID",
  POS: 'Postal ID',
  SSS: 'Social Security System Number',
  UMI: 'Unified Multi-Purpose ID',
  PAS: 'Passport',
  TIN: 'Tax Identification Number',
  DRI: "Driver's License Number",
  PRC: 'Professional Regulation Commission ID',
  PID: 'PhilHealth ID',
  EPH: 'E-PhilSys ID',
  PHI: 'PhilSys ID',
  BID: 'Barangay ID',
  SCC: 'Senior Citizen ID',
  OTH: 'Other',
}

export const getIdFormatDescription = (
  idType: z.infer<typeof PhilippineIdType>
): string => {
  const descriptions: Record<z.infer<typeof PhilippineIdType>, string> = {
    VOT: 'Format: 7501-00191-C145BCD', // Voter's ID (COMELEC VIN)
    POS: 'Format: ABC12345678', // Postal ID
    SSS: 'Format: 12-3456789-0', // Social Security System Number
    UMI: 'Format: 1234-5678-9012', // Unified Multi-Purpose ID
    PAS: 'Format: A0123456B or AB1234567', // Passport
    TIN: 'Format: 123-456-789-012', // Tax Identification Number
    DRI: 'Format: A12-34-567890', // Driver's License Number
    PRC: 'Format varies', // Professional Regulation Commission ID
    PID: 'Format: 12-345678901-2', // PhilHealth ID
    EPH: 'Format: 1234-5678-9012', // e-PhilSys ID
    PHI: 'Format: 1234-5678-9012', // PhilSys ID
    BID: 'Format varies', // Barangay ID
    SCC: 'Format varies', // Senior Citizen ID
    OTH: 'Format varies', // Other
  }

  return descriptions[idType]
}

export const SuffixEnum = z.enum([
  'JR',
  'SR',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'ETAL.',
  'No Suffix',
])

export const beneficiarySchema = z
  .object({
    firstName: z.string().optional(),
    middleName: z.string().optional(),
    lastName: z.string().optional(),
    dateOfBirth: z.date().nullable().optional(),
    relationship: z.string().optional(),
  })
  .refine(
    (data) => {
      // If any field has a value, all fields must be filled
      const hasAnyValue =
        data.firstName || data.lastName || data.dateOfBirth || data.relationship
      if (hasAnyValue) {
        return !!(
          data.firstName &&
          data.lastName &&
          data.dateOfBirth &&
          data.relationship
        )
      }
      // If no fields have values, that's okay (beneficiary is optional)
      return true
    },
    {
      message: 'All beneficiary fields are required if you have a beneficiary',
      path: ['name'], // Show error on name field
    }
  )

export const personalInfoSchema = z
  .object({
    idType: PhilippineIdType,
    idNumber: z.string().min(1, 'ID number is required'),
    /**
     * Set when a proposal was resumed and the backend only returned a masked
     * ID number.  The masked value is for display only — it must be re-entered
     * before the quote is submitted again.
     */
    idNumberMasked: z.boolean().optional(),
    // Requiredness is insurer-specific — enforced via TravellerFieldRules in
    // validateTravellers(), not here.
    idFrontUploaded: z.boolean(),
    idBackUploaded: z.boolean(),
    firstName: z.string().min(1, 'First name is required'),
    middleName: z.string().nullable().optional(),
    lastName: z.string().min(1, 'Last name is required'),
    email: z.string().email('Enter a valid email'),
    mobileNumber: z.string().regex(/^9\d{9}$/, {
      message: 'Mobile number must start with 9 and be 10 digits long',
    }),
    dateOfBirth: z.date({ message: 'Date of Birth is required' }),
    suffix: SuffixEnum.optional(),
    gender: z.enum(['M', 'F']),
    address: z.object({
      city: z.string().min(1, 'City is required'),
      province: z.string().min(1, 'Province is required'),
      zipCode: z.string().min(1, 'ZIP code is required'),
      line1: z
        .string()
        .min(1, 'Address Line 1 is required')
        .max(
          40,
          'Address Line 1 must not exceed 40 characters. Use Address Line 2 for additional details'
        ),

      line2: z
        .string()
        .max(40, 'Address Line 2 must not exceed 40 characters')
        .optional(),
    }),
    isPrincipalApplicant: z.boolean().optional(),
    displayIndex: z.number().optional(),
    selectedAddons: z.array(z.string()),
    isCovidVaccinated: z.boolean().optional(),
    is_data_sharing_consent: z.boolean().refine((val) => val === true, {
      message: 'Required *',
    }),
    hasBeneficiary: z.boolean(),
    beneficiary: beneficiarySchema,
  })
  .superRefine((data, ctx) => {
    const validator = formatValidators[data.idType]
    if (validator) {
      const result = validator.safeParse(data.idNumber)
      if (!result.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['idNumber'],
          message:
            result.error.issues[0]?.message ||
            `Invalid format for ${data.idType}`,
        })
      }
    }

    if (data.hasBeneficiary) {
      const b = data.beneficiary

      if (
        !b?.firstName ||
        !b?.lastName ||
        !b?.dateOfBirth ||
        !b?.relationship
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['beneficiary'],
          message:
            'All beneficiary fields are required if you have a beneficiary',
        })
      }
    }
  })

export const POLICY_HOLDER_RELATIONSHIPS = [
  { value: 'parent', label: 'Parent' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'other', label: 'Other' },
] as const

export function formatPolicyHolderRelationship(value: string): string {
  const match = POLICY_HOLDER_RELATIONSHIPS.find(
    (r) => r.value === value.toLowerCase()
  )
  if (match) return match.label
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : ''
}

/**
 * Adult who buys cover for a child-only trip. Not a traveller, not insured.
 * id_type and id_number are required by the IGW API whenever a policyholder
 * object is sent — this applies to both Malayan and Oona.
 * No ID image upload: the API has no image slot for the policyholder.
 */
export const policyHolderSchema = z
  .object({
    relationship: z.string().min(1, 'Relationship is required'),
    firstName: z.string().min(1, 'First name is required'),
    middleName: z.string().nullable().optional(),
    lastName: z.string().min(1, 'Last name is required'),
    suffix: SuffixEnum.optional(),
    dateOfBirth: z.date({ message: 'Date of birth is required' }),
    gender: z.enum(['M', 'F'], { message: 'Gender is required' }),
    idType: PhilippineIdType,
    idNumber: z.string().min(1, 'ID number is required'),
    idNumberMasked: z.boolean().optional(),
    email: z.string().email('Enter a valid email'),
    mobileNumber: z.string().regex(/^9\d{9}$/, {
      message: 'Mobile number must start with 9 and be 10 digits long',
    }),
    address: z.object({
      city: z.string().min(1, 'City is required'),
      province: z.string().min(1, 'Province is required'),
      zipCode: z.string().min(1, 'ZIP code is required'),
      line1: z
        .string()
        .min(1, 'Address Line 1 is required')
        .max(40, 'Address Line 1 must not exceed 40 characters'),
      line2: z.string().max(40, 'Address Line 2 must not exceed 40 characters').optional(),
    }),
    is_data_sharing_consent: z.boolean().refine((v) => v === true, { message: 'Required *' }),
  })
  .superRefine((data, ctx) => {
    const validator = formatValidators[data.idType]
    if (data.idNumber && validator) {
      const result = validator.safeParse(data.idNumber)
      if (!result.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['idNumber'],
          message: result.error.issues[0]?.message ?? `Invalid format for ${data.idType}`,
        })
      }
    }
  })

export type PolicyHolderFormData = z.infer<typeof policyHolderSchema>

export const reviewDataSchema = z.object({
  marketingConsent: z.boolean(),
  paymentMethod: z.enum(['credit_card', 'debit_card', 'paypal']),
})

export const travelersInfoSchema = z.array(personalInfoSchema)

export type PersonalInfoFormData = z.infer<typeof personalInfoSchema>
export type ReviewFormData = z.infer<typeof reviewDataSchema>
export type TravelersInfoFormData = z.infer<typeof travelersInfoSchema>

// Root object
export interface InitTravelInsuranceRequest {
  AgentCode?: string // Required by BE for LOB validation
  Slug?: string // Required by BE for LOB validation (e.g. "travel-insurance")
  ProductCode: string // e.g., "TRAVEL"
  ProductVersion: string // e.g., "1.0"
  EffectiveDate: string // ISO Date (YYYY-MM-DD)
  ExpiryDate: string // ISO Date (YYYY-MM-DD)
  TripType: 'SINGLE' | 'ANNUAL' // Alternative values possible
  TravelType: 'INDIVIDUAL' | 'FAMILY'
  NoOfTravellers?: string | number
  BranchCode?: string
  Age?: number
  LGT?: number
  PromoCodeList: string[] | Record<string, unknown>[]
  TravelDetailList: TravelDetail[]
  PolicyCustomerList: PolicyCustomer[]
  PolicyLobList: PolicyLob[]
}

// Travel Details

export interface TravelDetail {
  TravelCoverageArea: TravelCoverageArea
  PlaceOfOrgin: string
  TravelCountry: string
  DisplaySequence: number
}

// Policy Customers
export interface PolicyCustomer {
  DateOfBirth?: string // ISO Date (YYYY-MM-DD)
}

// Line of Business
export interface PolicyLob {
  ProductCode: string // e.g., "TRAVEL"
  PolicyRiskList: PolicyRisk[]
}

// Policy Risks
export interface PolicyRisk {
  ProductElementCode: string // e.g., "R00001"
  IsMainInsured: 'Y' | 'N' | string
  DateOfBirth: string // ISO Date (YYYY-MM-DD)
  IsAdultTraveller?: 'Y' | 'N' | string
  FirstName?: string
  MiddleName?: string
  LastName?: string
  IdNo?: string
  IdTypeCode?: string // up to 10 characters
  Suffix?: string
  Gender?: string
  AddrProvince?: string
  City?: string
  PostCode?: string
  AddressLine1?: string
  AddressLine2?: string
  Email?: string
  Mobile?: string
}
