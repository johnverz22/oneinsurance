import { z } from 'zod'
import { createResponseSchema } from '@/types/base-api-response'

// Shared Schemas
export const TempDataSchema = z.object({
  'Mask-IdNo': z.string().optional(),
  'MaskAfter-IdNo': z.string().optional(),
  'Mask-Mobile': z.string().optional(),
  'MaskAfter-Mobile': z.string().optional(),
})

export const PolicyCoverageSchema = z.object({
  BusinessObjectId: z.number(),
  CoverageName: z.string(),
  IsFinalLevelCt: z.string(),
  ParentElementType: z.string(),
  ParentPolicyElementId: z.number(),
  PolicyElementId: z.number(),
  PolicyId: z.string(),
  PolicyStatus: z.number(),
  ProductElementCode: z.string(),
  ProductElementId: z.number(),
  SequenceNumber: z.number(),
})

export const PolicyRiskSchema = z.object({
  AddrProvince: z.string(),
  AddressLine1: z.string(),
  AddressLine2: z.string().optional(),
  Age: z.number(),
  BusinessObjectId: z.number(),
  City: z.string(),
  DateOfBirth: z.string(),
  Email: z.string(),
  FirstName: z.string(),
  Gender: z.string(),
  IdNo: z.string(),
  IdTypeCode: z.string(),
  InsuredName: z.string().optional(),
  IsAdultTraveller: z.string(),
  IsMainInsured: z.string(),
  LastName: z.string(),
  MiddleName: z.string().optional(),
  Mobile: z.string(),
  ParentElementType: z.string(),
  ParentPolicyElementId: z.number(),
  PolicyCoverageList: z.array(z.lazy(() => PolicyCoverageSchema)).optional(),
  PolicyElementId: z.number(),
  PolicyId: z.string(),
  PolicyStatus: z.number(),
  PostCode: z.string(),
  ProductElementCode: z.string(),
  ProductElementId: z.number(),
  SequenceNumber: z.number(),
  Suffix: z.string().optional(),
  TempData: TempDataSchema,
})

export const PolicyLobSchema = z.object({
  BusinessObjectId: z.number(),
  ParentElementType: z.string(),
  ParentPolicyElementId: z.number(),
  PolicyElementId: z.number(),
  PolicyId: z.string(),
  PolicyRiskList: z.array(z.lazy(() => PolicyRiskSchema)),
  PolicyStatus: z.number(),
  ProductCode: z.string(),
  ProductElementCode: z.string(),
  ProductElementId: z.number(),
  ProductId: z.number(),
  ProductLobId: z.number(),
  SequenceNumber: z.number(),
  TechProductCode: z.string(),
  TechProductId: z.number(),
})

export const PromoCodeSchema = z.object({
  BusinessObjectId: z.number(),
  DiscountPercent: z.number(),
  ParentElementType: z.string(),
  ParentPolicyElementId: z.number(),
  PolicyElementId: z.number(),
  PolicyId: z.string(),
  PolicyStatus: z.number(),
  PromoCode: z.string(),
  SequenceNumber: z.number(),
})

export const TravelDetailSchema = z.object({
  BusinessObjectId: z.number(),
  DisplaySequence: z.number(),
  ParentElementType: z.string(),
  ParentPolicyElementId: z.number(),
  PlaceOfOrgin: z.string(),
  PolicyElementId: z.number(),
  PolicyId: z.string(),
  PolicyStatus: z.number(),
  SequenceNumber: z.number(),
  TravelCountry: z.string(),
  TravelCoverageArea: z.string(),
})

export const PolicyCustomerSchema = z.object({
  AddrProvince: z.string(),
  AddressLine1: z.string(),
  AddressLine2: z.string().optional(),
  BusinessObjectId: z.number().optional(),
  City: z.string(),
  DateOfBirth: z.string(),
  Email: z.string(),
  FirstName: z.string(),
  Gender: z.string(),
  IdNo: z.string(),
  IdTypeCode: z.string(),
  IsInsured: z.string().optional(),
  IsOrgParty: z.string().optional(),
  IsPolicyHolder: z.string().optional(),
  LastName: z.string(),
  MiddleName: z.string().optional(),
  Mobile: z.string(),
  ParentElementType: z.string().optional(),
  ParentPolicyElementId: z.number().optional(),
  PolicyElementId: z.number().optional(),
  PolicyId: z.string().optional(),
  PolicyStatus: z.number().optional(),
  PostCode: z.string(),
  SequenceNumber: z.number().optional(),
  Suffix: z.string().optional(),
  Title: z.string().optional(),
  TempData: TempDataSchema.optional(),
})

// Main Data Schemas
export const GroupMemberSchema = z.object({
  proposalNo: z.string(),
  premium: z.string(),
  travellerIndex: z.number(),
})

export type GroupMember = z.infer<typeof GroupMemberSchema>

export const TravelPolicyDataSchema = z.object({
  Age: z.number(),
  AnnualPremium: z.number(),
  AutoUwResultCode: z.string(),
  BeforeVatPremium: z.number(),
  BusinessCateCode: z.string(),
  BusinessObjectId: z.number(),
  CarrierCode: z.string(),
  CarrierPlanCode: z.string(),
  CarrierPolicyNo: z.string().optional(),
  CarrierProductCode: z.string(),
  DataEntryUserId: z.number(),
  DataEntryUserRealName: z.string(),
  DuePremium: z.number(),
  EffectiveDate: z.string(),
  ExpiryDate: z.string(),
  // IGW-owned proposal expiry (ISO datetime) — supersedes the 48h heuristic
  ExpiresAt: z.string().optional(),
  FirstDataEntryDate: z.string(),
  GrossPremium: z.number(),
  InsertBy: z.number().optional(),
  InsertTime: z.string().optional(),
  IsAgent: z.string(),
  IsPremiumCalcSuccess: z.string(),
  IsRenewable: z.string().optional(),
  IsTakeUpPolicy: z.string(),
  IssueDate: z.string().optional(),
  IssueUserId: z.number().optional(),
  IssueUserRealName: z.string().optional(),
  LGT: z.number(),
  NoOfAdults: z.number(),
  NoOfChildren: z.number(),
  NoOfTravellers: z.number(),
  OrgCode: z.string(),
  PlanCode: z.string(),
  PolicyCustomerList: z.array(PolicyCustomerSchema),
  PolicyElementId: z.number(),
  PolicyId: z.string(),
  PolicyLobList: z.array(PolicyLobSchema),
  PolicyNo: z.string().optional(),
  PolicyStatus: z.number(),
  PolicyStatusForDisplay: z.number().optional(),
  PolicyType: z.string(),
  Portal: z.string(),
  PremCalcFactorHash: z.string(),
  PremCalcResultHash: z.string(),
  ProductCode: z.string(),
  ProductId: z.number(),
  ProductName: z.string().optional(),
  ProductVersion: z.string(),
  PromoCodeList: z.array(PromoCodeSchema).optional(),
  ProposalDate: z.string(),
  ProposalNo: z.string(),
  ProposalStatus: z.string(),
  QuotationDate: z.string(),
  SchemaVersion: z.number(),
  SumInsured: z.number().optional(),
  TechProductCode: z.string(),
  TechProductId: z.number(),
  TravelDays: z.number().optional(),
  TravelDetailList: z.array(TravelDetailSchema),
  TravelType: z.string(),
  TripType: z.string(),
  PartyType: z.enum(['individual', 'family', 'group']).optional(),
  GroupMembers: z.array(GroupMemberSchema).optional(),
  IssueUnconfirmed: z.boolean().optional(),
  IssueIncompleteSince: z.string().nullable().optional(),
  UpdateBy: z.number().optional(),
  UpdateTime: z.string().optional(),
  VersionSeq: z.number(),
})

export const TravelPolicyResponseSchema = createResponseSchema(
  TravelPolicyDataSchema
)
export type TravelPolicyResponse = z.infer<typeof TravelPolicyResponseSchema>
export type TravelPolicyData = z.infer<typeof TravelPolicyDataSchema>
export type PolicyRisk = z.infer<typeof PolicyRiskSchema>
export type PolicyCustomer = z.infer<typeof PolicyCustomerSchema>
export type PolicyLob = z.infer<typeof PolicyLobSchema>
export type PromoCode = z.infer<typeof PromoCodeSchema>
export type TravelDetail = z.infer<typeof TravelDetailSchema>
export type PolicyCoverage = z.infer<typeof PolicyCoverageSchema>
export type TempData = z.infer<typeof TempDataSchema>

export const FullQuoteResponseSchema = createResponseSchema(
  TravelPolicyDataSchema
)
export type FullQuoteResponse = z.infer<typeof FullQuoteResponseSchema>

// ---------------------------------------------------------------------------
// Issue Quote v2 — new flat response shape
// ---------------------------------------------------------------------------

export const IssueQuoteTravellerSchema = z
  .object({
    is_principal_applicant: z.boolean().optional(),
    first_name: z.string(),
    middle_name: z.string().nullable().optional(),
    last_name: z.string(),
    suffix: z.string().nullable().optional(),
    date_of_birth: z.string().optional(),
    age_group: z.string().optional(),
    gender: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    mobile: z.string().nullable().optional(),
    address: z
      .object({
        line1: z.string().nullable().optional(),
        line2: z.string().nullable().optional(),
        city: z.string().nullable().optional(),
        province: z.string().nullable().optional(),
        postal_code: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    has_beneficiary: z.boolean().optional(),
    beneficiary: z
      .object({
        first_name: z.string().nullable().optional(),
        middle_name: z.string().nullable().optional(),
        last_name: z.string().nullable().optional(),
        relationship: z.string().nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    selected_addons: z.array(z.string()).optional(),
    certificate_number: z.string().nullable().optional(),
  })
  .passthrough()

// ---------------------------------------------------------------------------
// Plan coverages (issue / resume answer — step-22 contract)
// ---------------------------------------------------------------------------

/** Coverage limit as full-quote/issue answer it (resume sends only type/amount/notes). */
export const CoverageLimitSchema = z.object({
  type: z.string().nullable().optional(),
  amount: z.string().nullable().optional(),
  sub_limit_amount: z.string().nullable().optional(),
  sub_limit_per: z.string().nullable().optional(),
  per_unit: z.string().nullable().optional(),
  per_unit_size: z.number().nullable().optional(),
  max_units: z.number().nullable().optional(),
  waiting_period_hours: z.number().nullable().optional(),
  notes: z.string().nullable().optional(),
})

/** One plan coverage row: included benefit, add-on benefit, or unselectable extra. */
export const IssueCoverageSchema = z.object({
  category: z.string().nullable().optional(),
  name: z.string(),
  is_included: z.boolean().nullable().optional(),
  is_optional: z.boolean().optional(),
  addon_code: z.string().nullable().optional(),
  insurer_addon_code: z.string().nullable().optional(),
  limit: CoverageLimitSchema.nullable().optional(),
})

export const IssueQuoteDataSchema = z.object({
  id: z.string().optional(),
  party_type: z.string().optional(),
  proposal_number: z.string().nullable().optional(),
  lead_proposal_number: z.string().nullable().optional(),
  status: z.string().optional(),
  policy_no: z.string().nullable().optional(),
  external_reference: z.string().nullable().optional(),
  /** Insurer-hosted electronic Certificate of Coverage (eCOC) URL, when available */
  certificate_url: z.string().nullable().optional(),
  /** Insurer-issued invoice URL, when available */
  invoice_url: z.string().nullable().optional(),
  other_details: z.record(z.string(), z.unknown()).optional(),
  issued_at: z.string().optional(),
  created_at: z.string().optional(),
  expires_at: z.string().nullable().optional(),
  insurer: z
    .object({
      code: z.string().optional(),
      name: z.string().optional(),
    })
    .optional(),
  product: z
    .object({
      code: z.string().optional(),
      name: z.string().optional(),
    })
    .optional(),
  plan: z
    .object({
      code: z.string().optional(),
      name: z.string().optional(),
      sum_insured: z.string().nullable().optional(),
    })
    .optional(),
  premium: z
    .object({
      amount: z.string().optional(),
      currency: z.string().optional(),
    })
    .optional(),
  payment: z
    .object({
      status: z.string().optional(),
      reference: z.string().nullable().optional(),
      amount: z.string().optional(),
      brand: z.string().nullable().optional(),
      paid_at: z.string().nullable().optional(),
    })
    .passthrough()
    .optional(),
  trip: z
    .object({
      origin_country: z.string().optional(),
      departure_date: z.string().optional(),
      return_date: z.string().optional(),
      traveler_count: z.number().optional(),
      destination_countries: z.array(z.string()).optional(),
    })
    .optional(),
  travellers: z.array(IssueQuoteTravellerSchema).optional(),
  /** Plan coverages on the answer itself (single quote). Groups carry them per member. */
  coverages: z.array(IssueCoverageSchema).optional(),
  /** Insurer cover-note reference when the insurer issues one */
  cover_note_no: z.string().nullable().optional(),
  quotes: z
    .array(
      z
        .object({
          proposal_number: z.string().optional(),
          policy_no: z.string().nullable().optional(),
          status: z.string().optional(),
          certificate_url: z.string().nullable().optional(),
          cover_note_no: z.string().nullable().optional(),
          coverages: z.array(IssueCoverageSchema).optional(),
          premium: z
            .object({
              amount: z.string().optional(),
              currency: z.string().optional(),
            })
            .optional(),
          travellers: z.array(IssueQuoteTravellerSchema).optional(),
        })
        .passthrough()
    )
    .optional(),
})

export const IssueQuoteResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: IssueQuoteDataSchema.nullable().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
})

export type IssueQuoteResponse = z.infer<typeof IssueQuoteResponseSchema>
export type IssueQuoteData = z.infer<typeof IssueQuoteDataSchema>
export type IssueQuoteTraveller = z.infer<typeof IssueQuoteTravellerSchema>
export type IssueCoverage = z.infer<typeof IssueCoverageSchema>
export type CoverageLimit = z.infer<typeof CoverageLimitSchema>

// ---------------------------------------------------------------------------
// Verify & Verify Confirm (step-23 — proposal or cover note lookup)
// ---------------------------------------------------------------------------

export const VerifyScopeSchema = z.enum(['quotation', 'member'])
export const VerifyReferenceTypeSchema = z.enum(['proposal', 'cover_note'])
export const VerifyNextSchema = z.enum(['resume_full_quote', 'policy_page']).nullable()

export const VerifyDataSchema = z
  .object({
    reference: z.string().optional(),
    reference_type: VerifyReferenceTypeSchema.optional(),
    state: z.string(),
    scope: VerifyScopeSchema.optional(),
    next: VerifyNextSchema.optional(),
    sent_to: z.string().nullable().optional(),
    expires_in_seconds: z.number().optional(),
  })
  .passthrough()

export const VerifyResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: VerifyDataSchema.nullable().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
})

export const VerifyConfirmDataSchema = IssueQuoteDataSchema.extend({
  state: z.string().optional(),
  resumable: z.boolean().optional(),
  scope: VerifyScopeSchema.optional(),
  next: VerifyNextSchema.optional(),
  reference: z.string().optional(),
  reference_type: VerifyReferenceTypeSchema.optional(),
  resume_token: z.string().optional(),
  expires_at: z.string().nullable().optional(),
  quote: z.record(z.string(), z.unknown()).optional(),
}).passthrough()

export const VerifyConfirmResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: VerifyConfirmDataSchema.nullable().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
})

export type VerifyData = z.infer<typeof VerifyDataSchema>
export type VerifyResponse = z.infer<typeof VerifyResponseSchema>
export type VerifyConfirmData = z.infer<typeof VerifyConfirmDataSchema>
export type VerifyConfirmResponse = z.infer<typeof VerifyConfirmResponseSchema>

// For requests
export interface FullQuoteRequest {
  Age: number
  CarrierCode: string
  CarrierPlanCode: string
  CarrierProductCode: string
  EffectiveDate: string
  ExpiryDate: string
  IsAgent: string
  LGT: number
  NoOfAdults: number
  NoOfChildren: number
  PlanCode: string
  PolicyCustomerList: PolicyCustomer[]
  PolicyLobList: PolicyLob[]
  Portal: number
  ProductCode: string
  ProductVersion: string
  PromoCodeList: PromoCode[] | string
  TravelDetailList: TravelDetail[]
  TravelType: string
  TripType: string
}

export type IssueQuoteRequest = {
  proposal_number: string
  payment?: {
    /** Merchant reference number from the payment provider. Required when payment is sent, max 100 chars. */
    reference: string
    /** Status returned by the payment provider. Optional — the API does not check it. */
    status?: string
    /** ISO 8601 datetime the payment was made. Optional. */
    paid_at?: string
  }
  custom_field?: {
    plan_name?: string
    payment_brand?: string
    [key: string]: any
  }
}
