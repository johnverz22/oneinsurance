import { insurerNameToCarrierCode } from '@/utils/insurer-codes'
import type { TravellerPremium } from '@/types/plan'
import type { PartyType } from '@/types/travel-insurance/travellers'

export interface IgwCoverageLimit {
  type: string | null
  amount: string | null
  sub_limit_amount: string | null
  sub_limit_per: string | null
  per_unit: string | null
  per_unit_size: number | null
  max_units: number | null
  waiting_period_hours: number | null
  notes: string | null
}

export interface IgwCoverage {
  category: string
  name: string
  is_included?: boolean
  addon_code: string | null
  insurer_addon_code?: string | null
  limit: IgwCoverageLimit
}

export interface IgwPlanItem {
  insurer: { name: string; logo_url: string | null; code?: string }
  product: { code: string; name: string }
  plan: { code: string; name: string; sum_insured: string }
  zone: { code: string; name: string }
  party_type?: PartyType
  premium: { amount: string; currency: string }
  traveller_premiums?: TravellerPremium[]
  is_view_only?: boolean
  view_only_reason?: string | null
  coverages: IgwCoverage[]
}

export interface IgwUninsurableEntry {
  insurer: { code: string; name: string; logo_url?: string | null }
  product?: { code: string; name: string } | null
  reason: string
  message: string
  travellers?: Array<{ index: number; age?: number; message?: string }>
  plans?: Array<{ code: string; name: string }>
  /** true → insurer still has plans in `data` for the other travellers */
  is_partial?: boolean
}

export interface IgwCompareQuoteResponse {
  success: boolean
  message: string
  data: IgwPlanItem[]
  /** Insurers that produced zero plans for this party, with the reason and a human-readable message. */
  uninsurable?: IgwUninsurableEntry[]
}

const FULL_QUOTE_SUPPORTED_INSURERS = new Set(['MIC', 'OONA'])

interface NormalizedBenefitLimit {
  Kind: 'amount' | 'label' | 'text' | 'none'
  Amount: string | null
  Label: string | null
  Qualifier: string | null
  PerUnit: string | null
  MaxUnits: number | null
  SubLimitAmount: string | null
  SubLimitPer: string | null
}

const LIMIT_LABEL_MAX_LEN = 20

function normalizeLimit(limit: IgwCoverageLimit): {
  limit: NormalizedBenefitLimit
  silimit: string | undefined
  defaultLimitDesc: string | undefined
  limitModeDesc: string | undefined
} {
  const make = (
    kind: NormalizedBenefitLimit['Kind'],
    amount: string | null,
    label: string | null,
    qualifier: string | null,
    extra?: Partial<NormalizedBenefitLimit>
  ) => ({
    limit: {
      Kind: kind,
      Amount: amount,
      Label: label,
      Qualifier: qualifier,
      PerUnit: limit.per_unit,
      MaxUnits: limit.max_units,
      SubLimitAmount: limit.sub_limit_amount,
      SubLimitPer: limit.sub_limit_per,
      ...extra,
    },
    silimit: kind === 'amount' ? (amount ?? undefined) : undefined,
    defaultLimitDesc: kind === 'amount' ? '0' : (label ?? undefined),
    limitModeDesc: qualifier ?? undefined,
  })

  switch (limit.type) {
    case 'amount':
      return make('amount', limit.amount, null, limit.notes)
    case 'included':
      return make('label', null, 'Included', limit.notes)
    case 'unlimited':
      return make('label', null, 'Unlimited', limit.notes)
  }

  const notes = limit.notes?.trim()
  if (!notes || notes === '0') return make('none', null, null, null)
  return make(notes.length <= LIMIT_LABEL_MAX_LEN ? 'label' : 'text', null, notes, null)
}

/**
 * Classify a coverage row per travel-fe-contract.md:
 * - is_included === true -> main benefit
 * - is_included === false && addon_code != null -> switchable add-on group
 * - is_included === false && addon_code == null -> shown, not selectable (IsSelectable: false)
 */
function isSwitchableAddon(c: IgwCoverage): boolean {
  if (c.is_included === false) {
    return c.addon_code != null
  }
  if (c.is_included === undefined) {
    return c.addon_code != null
  }
  return false
}

export function mapIgwResponseToInternal(igw: IgwCompareQuoteResponse) {
  const grouped = new Map<
    string,
    { carrierCode: string; insurerCode?: string; items: IgwPlanItem[] }
  >()

  for (const item of igw.data) {
    if (item.insurer.code && !FULL_QUOTE_SUPPORTED_INSURERS.has(item.insurer.code)) {
      continue
    }

    const carrierCode = insurerNameToCarrierCode(item.insurer.name)
    if (!grouped.has(carrierCode)) {
      grouped.set(carrierCode, {
        carrierCode,
        insurerCode: item.insurer.code,
        items: [],
      })
    }
    grouped.get(carrierCode)!.items.push(item)
  }

  const data = Array.from(grouped.values()).map(({ carrierCode, insurerCode, items }) => ({
    CarrierCode: carrierCode,
    ClientRequestId: '',
    InsurerCode: insurerCode,
    ProductCode: items[0].product.code,
    ProductVersion: '1.0',
    Plans: items.map((item) => {
      const mainBenefits = item.coverages
        .filter((c) => !isSwitchableAddon(c))
        .map((c, idx) => {
          const { limit, silimit, defaultLimitDesc, limitModeDesc } = normalizeLimit(c.limit)
          const isNonSelectableOptional = c.is_included === false && c.addon_code == null
          return {
            BenefitCode: `${item.plan.code}-${idx}`,
            BenefitDesc: c.name,
            BenefitType: isNonSelectableOptional ? 'OPTIONAL' : 'MAIN',
            CoverageName: c.category,
            SubCoverageName: c.name,
            DisplaySeqNo: String(idx + 1),
            ParentBenefit: null,
            Silimit: silimit,
            DefaultLimitDesc: defaultLimitDesc,
            Limit: limit,
            LimitModeDesc: limitModeDesc,
            IsMainBenefit: isNonSelectableOptional ? 'N' : 'Y',
            IsApplicable: 'Y',
            IsSelectable: !isNonSelectableOptional,
          }
        })

      const addonGroups = new Map<string, { category: string; coverages: IgwCoverage[] }>()
      item.coverages.filter(isSwitchableAddon).forEach((c) => {
        if (!c.addon_code) return
        if (!addonGroups.has(c.addon_code)) {
          addonGroups.set(c.addon_code, { category: c.category, coverages: [] })
        }
        addonGroups.get(c.addon_code)!.coverages.push(c)
      })

      const addonBenefits = Array.from(addonGroups.entries()).flatMap(([code, group]) => {
        const parent = {
          BenefitCode: code,
          BenefitDesc: group.category,
          BenefitType: 'ADDON',
          CoverageName: group.category,
          SubCoverageName: group.category,
          DisplaySeqNo: '0',
          ParentBenefit: null,
          IsMainBenefit: 'N',
          IsApplicable: 'Y',
          IsSelectable: true,
        }
        const children = group.coverages.map((c, idx) => {
          const { limit, silimit, defaultLimitDesc, limitModeDesc } = normalizeLimit(c.limit)
          return {
            BenefitCode: `${code}-${idx}`,
            BenefitDesc: c.name,
            BenefitType: 'ADDON',
            CoverageName: c.category,
            SubCoverageName: c.name,
            DisplaySeqNo: String(idx + 1),
            ParentBenefit: code,
            Silimit: silimit,
            DefaultLimitDesc: defaultLimitDesc,
            Limit: limit,
            LimitModeDesc: limitModeDesc,
            IsMainBenefit: 'N',
            IsApplicable: 'Y',
            IsSelectable: true,
          }
        })
        return [parent, ...children]
      })

      return {
        CarrierPlanCode: item.plan.code,
        CarrierPlanDesc: item.plan.name,
        CarrierProductCode: item.product.code,
        CarrierProductName: item.product.name,
        InsurerCode: item.insurer.code,
        DuePremium: item.premium.amount,
        GrossPremium: item.premium.amount,
        BeforeVatPremium: item.premium.amount,
        Currency: item.premium.currency,
        Zone: item.zone,
        PartyType: item.party_type,
        TravellerPremiums: item.traveller_premiums,
        IsViewOnly: item.is_view_only ?? false,
        ViewOnlyReason: item.view_only_reason ?? null,
        LGTAmount: '0',
        VatAmount: null,
        TaxAmount: null,
        PremiumTaxAmt: null,
        StampDuty: null,
        DiscountAmount: null,
        SumInsured: item.plan.sum_insured,
        LogoUrl: item.insurer.logo_url ?? undefined,
        MainBenefits: mainBenefits,
        AddonBenefits: addonBenefits,
      }
    }),
  }))

  return {
    success: igw.success,
    message: igw.message,
    data,
    uninsurable: igw.uninsurable ?? [],
  }
}
