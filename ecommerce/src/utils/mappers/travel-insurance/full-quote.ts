import {
  CoverageOptionFormData,
  PolicyHolderFormData,
  TravelInsuranceFormData,
  TravelersInfoFormData,
} from '@/types/travel-insurance/travel-insurance-request'
import type { AgeGroup, PartyType } from '@/types/travel-insurance/travellers'
import {
  PolicyCustomer,
  PolicyRisk,
  TravelDetail,
  TravelPolicyData,
} from '@/types/travel-insurance/policy-types'
import { calculateAge } from '@/utils/calculate-age'
import { parseLocalIsoDate, toLocalIsoDate } from '@/utils/travel/age'
import { getLeftOutTravellerIndices } from '@/utils/travel/plan-view-model'
import { countAdultsChildren } from '@/utils/travel/travellers'

// ── IGW full-quote contract (api_docs/travel_compare_quote_api2.md §3) ──────

export interface IgwFullQuoteTraveller {
  is_principal_applicant: boolean
  first_name: string
  middle_name: string | null
  last_name: string
  suffix: string | null
  date_of_birth: string // YYYY-MM-DD
  gender: 'male' | 'female'
  id_type: string
  id_number: string
  address: {
    line1: string
    line2: string | null
    city: string
    province: string
    city_code: string
    province_code: string
    postal_code: string
    country: string
  }
  email: string | null
  mobile: string
  /**
   * Add-on group codes chosen per traveller on Step 3 (compare-quote
   * `coverages[].addon_code`, e.g. "cruise", "covid19").
   */
  selected_addons: string[]
  has_beneficiary: boolean
  beneficiary: {
    first_name: string | null
    middle_name: string | null
    last_name: string | null
    date_of_birth: string | null // YYYY-MM-DD
    relationship: string | null
  } | null
}

export interface IgwLeftOutFullQuoteTraveller {
  is_principal_applicant: boolean
  date_of_birth: string // YYYY-MM-DD
  email?: string | null
}

export type IgwFullQuoteTravellerPayload = IgwFullQuoteTraveller | IgwLeftOutFullQuoteTraveller

/** Adult buyer on a child-only trip; sent beside, never inside, `travellers[]`. */
export interface IgwPolicyHolder {
  relationship: string
  first_name: string
  middle_name: string | null
  last_name: string
  suffix: string | null
  date_of_birth: string // YYYY-MM-DD
  gender: 'male' | 'female'
  id_type: string
  id_number: string
  email: string
  mobile: string
  address: IgwFullQuoteTraveller['address']
}

export interface IgwFullQuoteRequest {
  client_request_id: string
  agent_code: string
  insurer_code: string
  product_code: string
  plan_code: string
  travellers: IgwFullQuoteTravellerPayload[]
  /** Only present on child-only trips. */
  policyholder?: IgwPolicyHolder
  custom_field: {
    plan_name: string
  }
}

export interface IgwFullQuoteTravellerItem {
  is_principal_applicant: boolean
  first_name: string
  middle_name?: string | null
  last_name: string
  suffix?: string | null
  date_of_birth: string
  age_group?: AgeGroup
  selected_addons?: string[]
  gender?: string | null
  id_type?: string | null
  /** Masked by the backend — display as-is, never resubmit it. */
  id_number?: string | null
  email?: string | null
  mobile?: string | null
  address?: {
    line1?: string | null
    line2?: string | null
    city?: string | null
    province?: string | null
    postal_code?: string | null
    country?: string | null
    province_code?: string | null
    city_code?: string | null
  } | null
  certificate_number?: string | null
  has_beneficiary?: boolean | null
  beneficiary?: {
    first_name?: string | null
    middle_name?: string | null
    last_name?: string | null
    date_of_birth?: string | null
    relationship?: string | null
  } | null
}

export interface IgwQuoteMember {
  id: string
  group_id?: string | null
  proposal_number: string
  status: string
  premium: { amount: string; currency: string }
  trip?: {
    traveler_count?: number
    party_type?: PartyType
  }
  travellers: IgwFullQuoteTravellerItem[]
  policy_no?: string | null
  expires_at?: string
}

export interface IgwFullQuoteResponse {
  success: boolean
  message: string
  data?: {
    id: string
    group_id?: string | null
    proposal_number: string
    party_type?: PartyType
    status: string
    issue_unconfirmed?: boolean
    issue_incomplete_since?: string | null
    insurer: { code: string; name: string }
    product: { code: string; name: string }
    plan: { code: string; name: string; sum_insured?: string }
    premium: { amount: string; currency: string }
    trip?: {
      origin_country?: string
      destination_countries?: string[]
      return_destination?: string | null
      trip_type?: string
      departure_date?: string
      return_date?: string
      traveler_count?: number
      party_type?: PartyType
    }
    travellers?: IgwFullQuoteTravellerItem[]
    quotes?: IgwQuoteMember[]
    expires_at: string
    created_at?: string
    /** Present on the full-quote success response; kept server-side only. */
    resume_token?: string
    resume_token_expires_at?: string | null
  }
  errors?: Record<string, string[]>
}

export function isGroupResponse(
  data: NonNullable<IgwFullQuoteResponse['data']> | undefined
): data is NonNullable<IgwFullQuoteResponse['data']> & { quotes: IgwQuoteMember[] } {
  return Array.isArray(data?.quotes)
}

export interface KycProfile {
  email: string
  firstName: string
  lastName: string
  dateOfBirth: Date
  gender: 'male' | 'female' | 'prefer not to say'
  phoneNumber: string
  country: string
  state: string
  city: string
  zipCode: string
  address: string
}

// Helper: format a Date to YYYY-MM-DD using LOCAL date parts (avoids UTC shift)
function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

function toIgwPolicyHolder(h: PolicyHolderFormData): IgwPolicyHolder {
  return {
    relationship: h.relationship,
    first_name: h.firstName,
    middle_name: h.middleName || null,
    last_name: h.lastName,
    suffix: h.suffix && h.suffix !== 'No Suffix' ? h.suffix : null,
    date_of_birth: formatLocalDate(toDate(h.dateOfBirth)),
    gender: h.gender === 'F' ? 'female' : 'male',
    id_type: h.idType,
    id_number: h.idNumber,
    email: h.email,
    mobile: h.mobileNumber,
    address: {
      line1: h.address.line1,
      line2: h.address.line2 || null,
      city: h.address.city,
      province: h.address.province,
      city_code: h.address.city,
      province_code: h.address.province,
      postal_code: h.address.zipCode,
      country: 'PH',
    },
  }
}

/**
 * Builds the IGW full-quote request per api_docs/travel_compare_quote_api2.md §3.1.
 * The traveller count must equal NoOfTravellers sent at compare-quote init, with
 * exactly one is_principal_applicant.
 */
export function mapToIgwFullQuoteRequest(
  state: {
    travelDetails: TravelInsuranceFormData
    coverageOption: CoverageOptionFormData
    travelersInfo: TravelersInfoFormData
    policyHolder?: PolicyHolderFormData | null
  },
  clientRequestId: string,
  agentCode: string
): IgwFullQuoteRequest {
  const plan = state.coverageOption.selectedPlan!
  const leftOutIndices = getLeftOutTravellerIndices(plan)
  const firstCoveredEmail =
    state.travelersInfo.find((tr, idx) => !leftOutIndices.has(idx) && tr.email?.trim())
      ?.email?.trim() || null

  const travellers: IgwFullQuoteTravellerPayload[] = state.travelersInfo.map(
    (t, index) => {
      const canonicalDob =
        state.travelDetails.travellers[index]?.dateOfBirth ||
        formatLocalDate(toDate(t.dateOfBirth))
      if (leftOutIndices.has(index)) {
        return {
          is_principal_applicant: index === 0,
          date_of_birth: canonicalDob,
          ...(index === 0 ? { email: t.email?.trim() || firstCoveredEmail } : {}),
        }
      }
      return {
        is_principal_applicant: index === 0,
        first_name: t.firstName,
        middle_name: t.middleName || null,
        last_name: t.lastName,
        suffix: t.suffix && t.suffix !== 'No Suffix' ? t.suffix : null,
        date_of_birth: canonicalDob,
        gender: t.gender === 'F' ? 'female' : 'male',
        id_type: t.idType,
        id_number: t.idNumber,
        address: {
          line1: t.address.line1,
          line2: t.address.line2 || null,
          city: t.address.city,
          province: t.address.province,
          city_code: t.address.city,
          province_code: t.address.province,
          postal_code: t.address.zipCode,
          country: 'PH',
        },
        email: index === 0 ? t.email : t.email?.trim() || null,
        mobile: t.mobileNumber,
        selected_addons: t.selectedAddons ?? [],
        has_beneficiary: t.hasBeneficiary,
        beneficiary: t.hasBeneficiary && t.beneficiary
          ? {
              first_name: t.beneficiary.firstName || null,
              middle_name: t.beneficiary.middleName || null,
              last_name: t.beneficiary.lastName || null,
              date_of_birth: t.beneficiary.dateOfBirth
                ? formatLocalDate(toDate(t.beneficiary.dateOfBirth))
                : null,
              relationship: t.beneficiary.relationship || null,
            }
          : null,
      }
    }
  )

  return {
    client_request_id: clientRequestId,
    agent_code: agentCode,
    insurer_code: plan.InsurerCode ?? '',
    product_code: plan.CarrierProductCode,
    plan_code: plan.CarrierPlanCode,
    travellers,
    ...(state.policyHolder ? { policyholder: toIgwPolicyHolder(state.policyHolder) } : {}),
    // custom_field is used only by this API, never forwarded to the insurer.
    custom_field: {
      plan_name: plan.CarrierPlanDesc,
    },
  }
}

/**
 * The IGW full-quote response is thin (proposal number + premium + echoes).
 * Downstream UI (review page, payment, PDF) still expects the old InsureMo
 * TravelPolicyData shape, so this synthesizes one by merging the response
 * with data we already hold in the store.
 *
 * @param overrides.proposalDate - Use the backend's `created_at` timestamp
 *   (ISO string) instead of `now` so that resumption flows display the
 *   original creation date and the expiry countdown is correct.
 * @param overrides.expiresAt - Use the backend's `expires_at` timestamp
 *   instead of the IGW response field when the caller has a more authoritative
 *   value (e.g. from the resumption check payload).
 */
export function igwFullQuoteToPolicyData(
  data: NonNullable<IgwFullQuoteResponse['data']>,
  ctx: {
    travelDetails: TravelInsuranceFormData
    coverageOption: CoverageOptionFormData
    travelersInfo: TravelersInfoFormData
    kycProfile?: KycProfile
    /** Non-traveller holder (child-only trips). Takes precedence over kycProfile. */
    policyHolder?: PolicyHolderFormData | null
  },
  overrides?: {
    proposalDate?: string
    expiresAt?: string
  }
): TravelPolicyData {
  const { travelDetails, travelersInfo, coverageOption } = ctx
  const plan = coverageOption.selectedPlan!

  const premium = Number.parseFloat(data.premium.amount) || 0
  const now = new Date().toISOString()
  // Use the backend's creation timestamp when resuming so the displayed
  // proposal date and expiry countdown reflect when the quote was actually
  // created, not when the user resumed it.
  const proposalDate = overrides?.proposalDate || now
  const resolvedExpiresAt = overrides?.expiresAt ?? data.expires_at
  const departureDate = toLocalIsoDate(toDate(travelDetails.departureDate))
  const returnDate = toLocalIsoDate(toDate(travelDetails.returnDate!))
  const partyType = data.party_type ?? data.trip?.party_type ?? travelDetails.partyType

  const leftOutFromPlan = getLeftOutTravellerIndices(plan)
  const coveredIndices: number[] = (() => {
    if (isGroupResponse(data) && data.quotes.length > 0) {
      const candidates = travelersInfo
        .map((_, idx) => idx)
        .filter((idx) => !leftOutFromPlan.has(idx))
      return data.quotes.map((q, idx) => {
        const memberTrav = q.travellers?.[0]
        if (memberTrav?.first_name && memberTrav?.last_name) {
          const match = travelersInfo.findIndex(
            (t, tIdx) =>
              !leftOutFromPlan.has(tIdx) &&
              t.firstName?.toLowerCase() === memberTrav.first_name?.toLowerCase() &&
              t.lastName?.toLowerCase() === memberTrav.last_name?.toLowerCase() &&
              toLocalIsoDate(toDate(t.dateOfBirth)) === memberTrav.date_of_birth
          )
          if (match >= 0) return match
        }
        return candidates[idx] ?? idx
      })
    }
    if (leftOutFromPlan.size > 0) {
      return travelersInfo
        .map((_, idx) => idx)
        .filter((idx) => !leftOutFromPlan.has(idx))
    }
    if (
      Array.isArray(data.travellers) &&
      data.travellers.length > 0 &&
      data.travellers.length < travelersInfo.length
    ) {
      const matched = data.travellers
        .map((mt) =>
          travelersInfo.findIndex(
            (t) =>
              t.firstName?.toLowerCase() === mt.first_name?.toLowerCase() &&
              t.lastName?.toLowerCase() === mt.last_name?.toLowerCase() &&
              toLocalIsoDate(toDate(t.dateOfBirth)) === mt.date_of_birth
          )
        )
        .filter((idx) => idx >= 0)
      if (matched.length === data.travellers.length) return matched
    }
    return travelersInfo.map((_, idx) => idx)
  })()

  const groupMembers = isGroupResponse(data)
    ? data.quotes.map((q, idx) => ({
        proposalNo: q.proposal_number,
        premium: q.premium?.amount ?? '0',
        travellerIndex: coveredIndices[idx] ?? idx,
      }))
    : undefined

  const coveredLeadIdx = (() => {
    if (groupMembers?.length) {
      const leadMember = groupMembers.find((m) => m.proposalNo === data.proposal_number)
      if (leadMember) return leadMember.travellerIndex
    }
    return coveredIndices.includes(0) ? 0 : (coveredIndices[0] ?? 0)
  })()

  const coveredTravelEntries = coveredIndices
    .map((idx) => travelDetails.travellers[idx])
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
  const leadDobIso =
    travelDetails.travellers[coveredLeadIdx]?.dateOfBirth ??
    travelDetails.travellers[0]?.dateOfBirth
  const mainDob = leadDobIso ? parseLocalIsoDate(leadDobIso) : null
  const age = mainDob ? calculateAge(mainDob) : 0
  const counts = countAdultsChildren(
    coveredTravelEntries.length > 0 ? coveredTravelEntries : travelDetails.travellers,
    departureDate
  )

  const policyCustomerList: PolicyCustomer[] = []

  const holder = ctx.policyHolder
  if (holder) {
    const dob = holder.dateOfBirth ? toDate(holder.dateOfBirth) : null
    policyCustomerList.push({
      AddrProvince: holder.address.province,
      AddressLine1: holder.address.line1,
      AddressLine2: holder.address.line2 || undefined,
      City: holder.address.city,
      DateOfBirth: dob ? formatLocalDate(dob) : '',
      Email: holder.email,
      FirstName: holder.firstName,
      Gender: holder.gender,
      IdNo: holder.idNumber,
      IdTypeCode: holder.idType,
      IsPolicyHolder: 'Y',
      LastName: holder.lastName,
      MiddleName: holder.middleName || undefined,
      // A resumed quote may return names only.
      Mobile: holder.mobileNumber ? `+63${holder.mobileNumber}` : '',
      PostCode: holder.address.zipCode,
      Suffix: holder.suffix && holder.suffix !== 'No Suffix' ? holder.suffix : undefined,
      Title: holder.gender === 'F' ? 'Miss' : 'Mister',
    })
  } else if (ctx.kycProfile) {
    const k = ctx.kycProfile
    policyCustomerList.push({
      AddrProvince: k.state,
      AddressLine1: k.address,
      City: k.city,
      DateOfBirth: formatLocalDate(toDate(k.dateOfBirth)),
      Email: k.email,
      FirstName: k.firstName,
      Gender: k.gender === 'female' ? 'F' : 'M',
      IdNo: '',
      IdTypeCode: 'PAS',
      IsPolicyHolder: 'Y',
      LastName: k.lastName,
      MiddleName: '',
      Mobile: `+63${k.phoneNumber}`,
      PostCode: k.zipCode,
      Suffix: '',
      Title: k.gender === 'female' ? 'Miss' : 'Mister',
    })
  }

  coveredIndices.forEach((origIdx) => {
    const t = travelersInfo[origIdx]
    if (!t) return
    const isCoveredLead = origIdx === coveredLeadIdx
    const resolvedEmail =
      t.email?.trim() || (isCoveredLead ? travelersInfo[0]?.email || '' : '')
    policyCustomerList.push({
      AddrProvince: t.address.province,
      AddressLine1: t.address.line1,
      AddressLine2: t.address.line2 || undefined,
      City: t.address.city,
      DateOfBirth: formatLocalDate(toDate(t.dateOfBirth)),
      Email: resolvedEmail,
      FirstName: t.firstName,
      Gender: t.gender,
      IdNo: t.idNumber,
      IdTypeCode: t.idType,
      IsPolicyHolder: !holder && !ctx.kycProfile && isCoveredLead ? 'Y' : 'N',
      LastName: t.lastName,
      MiddleName: t.middleName || undefined,
      Mobile: `+63${t.mobileNumber}`,
      PostCode: t.address.zipCode,
      Suffix: t.suffix && t.suffix !== 'No Suffix' ? t.suffix : undefined,
      Title: t.gender === 'F' ? 'Miss' : 'Mister',
    })
  })

  const policyRiskList: PolicyRisk[] = coveredIndices
    .map((origIdx, pos) => {
      const t = travelersInfo[origIdx]
      if (!t) return null
      const dob = toDate(t.dateOfBirth)
      const travelerAge = calculateAge(dob)
      const isCoveredLead = origIdx === coveredLeadIdx
      const resolvedEmail =
        t.email?.trim() || (isCoveredLead ? travelersInfo[0]?.email || '' : '')
      return {
        AddrProvince: t.address.province,
        AddressLine1: t.address.line1,
        AddressLine2: t.address.line2 || undefined,
        Age: travelerAge,
        BusinessObjectId: 0,
        City: t.address.city,
        DateOfBirth: formatLocalDate(dob),
        Email: resolvedEmail,
        FirstName: t.firstName,
        Gender: t.gender,
        IdNo: t.idNumber,
        IdTypeCode: t.idType,
        IsAdultTraveller: travelerAge >= 18 ? 'Y' : 'N',
        IsMainInsured: 'Y',
        LastName: t.lastName,
        MiddleName: t.middleName || undefined,
        Mobile: `+63${t.mobileNumber}`,
        ParentElementType: '',
        ParentPolicyElementId: 0,
        PolicyElementId: 0,
        PolicyId: data.id,
        PolicyStatus: 0,
        PostCode: t.address.zipCode,
        ProductElementCode: 'R00001',
        ProductElementId: 0,
        SequenceNumber: pos + 1,
        Suffix: t.suffix && t.suffix !== 'No Suffix' ? t.suffix : undefined,
        TempData: {},
      }
    })
    .filter((r): r is NonNullable<typeof r> => Boolean(r))

  const travelDetailList: TravelDetail[] = travelDetails.travelDetailList.map(
    (td, i) => ({
      BusinessObjectId: 0,
      DisplaySequence: td.DisplaySequence,
      ParentElementType: '',
      ParentPolicyElementId: 0,
      PlaceOfOrgin: td.PlaceOfOrgin,
      PolicyElementId: 0,
      PolicyId: data.id,
      PolicyStatus: 0,
      SequenceNumber: i + 1,
      TravelCountry: td.TravelCountry,
      TravelCoverageArea: td.TravelCoverageArea,
    })
  )

  return {
    Age: age,
    AnnualPremium: premium,
    AutoUwResultCode: '',
    BeforeVatPremium: premium,
    BusinessCateCode: '',
    BusinessObjectId: 0,
    CarrierCode: coverageOption.carrierCode,
    CarrierPlanCode: data.plan.code,
    CarrierProductCode: data.product.code,
    DataEntryUserId: 0,
    DataEntryUserRealName: '',
    DuePremium: premium,
    EffectiveDate: departureDate,
    ExpiryDate: returnDate,
    ExpiresAt: resolvedExpiresAt,
    FirstDataEntryDate: proposalDate,
    GrossPremium: premium,
    IsAgent: 'N',
    IsPremiumCalcSuccess: 'Y',
    IsTakeUpPolicy: 'N',
    LGT: 0,
    NoOfAdults: counts.adults,
    NoOfChildren: counts.children,
    NoOfTravellers: coveredIndices.length,
    OrgCode: '',
    PlanCode: data.plan.code,
    PolicyCustomerList: policyCustomerList,
    PolicyElementId: 0,
    PolicyId: data.id,
    PolicyLobList: [
      {
        BusinessObjectId: 0,
        ParentElementType: '',
        ParentPolicyElementId: 0,
        PolicyElementId: 0,
        PolicyId: data.id,
        PolicyRiskList: policyRiskList,
        PolicyStatus: 0,
        ProductCode: 'TRAVEL',
        ProductElementCode: 'R00001',
        ProductElementId: 0,
        ProductId: 0,
        ProductLobId: 0,
        SequenceNumber: 1,
        TechProductCode: 'TRAVEL',
        TechProductId: 0,
      },
    ],
    PolicyStatus: 0,
    PolicyType: 'TRAVEL',
    Portal: '1',
    PremCalcFactorHash: '',
    PremCalcResultHash: '',
    ProductCode: 'TRAVEL',
    ProductName: data.product.name,
    ProductId: 0,
    ProductVersion: '1.0',
    ProposalDate: proposalDate,
    ProposalNo: data.proposal_number,
    ProposalStatus: data.status,
    QuotationDate: proposalDate,
    SchemaVersion: 0,
    SumInsured: plan.SumInsured ? Number.parseFloat(plan.SumInsured) : 0,
    TechProductCode: 'TRAVEL',
    TechProductId: 0,
    TravelDetailList: travelDetailList,
    TravelType: partyType === 'individual' ? 'INDIVIDUAL' : 'FAMILY',
    TripType: travelDetails.isAnnualMultiTrip ? 'ANNUAL' : 'SINGLE',
    PartyType: partyType,
    GroupMembers: groupMembers,
    IssueUnconfirmed: data.issue_unconfirmed,
    IssueIncompleteSince: data.issue_incomplete_since,
    VersionSeq: 0,
  }
}
