import type { InsurancePlanSchema } from '@/types/plan'
import type { PartyType, TravellerView } from '@/types/travel-insurance/travellers'
import type { z } from 'zod'
import { ageBandLabel } from './age'
import { sumDecimalStrings, toCents } from './money'

export type InsurancePlan = z.infer<typeof InsurancePlanSchema>

export type PlanCardVariant =
  | 'malayan-individual-group'
  | 'total-only'
  | 'oona-shared'
  | 'view-only'

export interface PlanBreakdownRow {
  index: number
  label: string
  isLead: boolean
  ageGroupLabel: 'Adult' | 'Child'
  age: number
  ageBandText: string
  premium: string
  isInsurable: boolean
}

export interface PlanViewModel {
  variant: PlanCardVariant
  purchasable: boolean
  total: string
  totalCaption: string
  policyPill: string | null
  showBreakdown: boolean
  rows: PlanBreakdownRow[]
  hasMoreThanFour: boolean
  viewOnlyReason: string | null
  addonCount: number
  addonHint: string | null
}

/** Secondary line under a traveller row, e.g. "Adult · 24 yrs". Age bands are intentionally omitted. */
export function formatTravellerMeta(row: Pick<PlanBreakdownRow, 'ageGroupLabel' | 'age' | 'isInsurable'>): string {
  return row.isInsurable
    ? `${row.ageGroupLabel} · ${row.age} yrs`
    : `Not insurable · ${row.age} yrs`
}

function joinWithAnd(items: (string | number)[]): string {
  const strs = items.map(String)
  if (strs.length <= 1) return strs[0] ?? ''
  if (strs.length === 2) return `${strs[0]} and ${strs[1]}`
  return `${strs.slice(0, -1).join(', ')} and ${strs[strs.length - 1]}`
}

function buildViewOnlySentence(plan: InsurancePlan): string | null {
  if (!plan.IsViewOnly) return null

  const flagged = (plan.TravellerPremiums ?? []).filter((tp) => !tp.is_insurable)
  if (flagged.length === 0) {
    return plan.ViewOnlyReason ?? 'This plan is for viewing only and cannot be purchased.'
  }

  const bandMin = flagged[0].age_band.min_age
  const bandMax = flagged[0].age_band.max_age

  if (flagged.length === 1) {
    const t = flagged[0]
    return `Traveller ${t.index + 1} (${t.age} yrs) is outside the ages this plan insures (${bandMin}–${bandMax}). The price uses the nearest age band, for viewing only.`
  }

  const nums = joinWithAnd(flagged.map((t) => t.index + 1))
  return `Travellers ${nums} are outside the ages this plan insures (${bandMin}–${bandMax}). The price uses the nearest age band, for viewing only.`
}

export function buildPlanViewModel(
  plan: InsurancePlan,
  travellers: readonly TravellerView[],
  partyType: PartyType
): PlanViewModel {
  const isViewOnly = Boolean(plan.IsViewOnly)
  const isOona = plan.InsurerCode === 'OONA'
  const count = travellers.length
  const hasPerTravellerBreakdown =
    partyType === 'individual' &&
    count >= 2 &&
    Array.isArray(plan.TravellerPremiums) &&
    plan.TravellerPremiums.length > 0

  let variant: PlanCardVariant
  if (isViewOnly) {
    variant = 'view-only'
  } else if (isOona) {
    variant = 'oona-shared'
  } else if (hasPerTravellerBreakdown) {
    variant = 'malayan-individual-group'
  } else {
    variant = 'total-only'
  }

  const total = String(plan.DuePremium)

  // Dev-time age drift check
  if (process.env.NODE_ENV !== 'production' && Array.isArray(plan.TravellerPremiums)) {
    for (const tp of plan.TravellerPremiums) {
      const localAge = travellers[tp.index]?.age
      if (localAge !== null && localAge !== undefined && localAge !== tp.age) {
        console.warn(
          `[travel] Age drift for traveller ${tp.index + 1}: FE=${localAge}, BE=${tp.age}`
        )
      }
    }
  }

  let rows: PlanBreakdownRow[] = []
  let showBreakdown = false

  if (hasPerTravellerBreakdown && plan.TravellerPremiums) {
    const candidateRows: PlanBreakdownRow[] = [...plan.TravellerPremiums]
      .sort((a, b) => a.index - b.index)
      .map((tp) => ({
        index: tp.index,
        label: `Traveller ${tp.index + 1}`,
        isLead: tp.is_lead,
        ageGroupLabel: tp.age_group === 'adult' ? 'Adult' : 'Child',
        age: tp.age,
        ageBandText: ageBandLabel(tp.age_band.min_age, tp.age_band.max_age),
        premium: tp.premium,
        isInsurable: tp.is_insurable,
      }))

    try {
      const sumStr = sumDecimalStrings(candidateRows.map((r) => r.premium))
      if (toCents(sumStr) === toCents(total)) {
        rows = candidateRows
        showBreakdown = true
      } else if (process.env.NODE_ENV !== 'production') {
        console.warn(
          `[travel] Plan ${plan.CarrierPlanCode} breakdown sum (${sumStr}) !== total (${total}); hiding breakdown.`
        )
      }
    } catch {
      showBreakdown = false
    }
  }

  const addonCount = (plan.AddonBenefits ?? []).filter((b) => !b.ParentBenefit).length
  const addonHint =
    isOona && addonCount > 0
      ? `${addonCount} optional add-on${addonCount === 1 ? '' : 's'}, chosen per traveller`
      : null

  let policyPill: string | null = null
  let totalCaption: string

  if (variant === 'view-only') {
    totalCaption = 'Indicative total'
  } else if (variant === 'malayan-individual-group') {
    policyPill = `${count} policies · paid once`
    totalCaption = `Total for ${count} travellers`
  } else if (variant === 'oona-shared') {
    totalCaption = count >= 2 ? '1 shared policy' : 'Total for 1 traveller'
  } else {
    totalCaption =
      count >= 2 ? `One policy for ${count} travellers` : 'Total for 1 traveller'
  }

  return {
    variant,
    purchasable: !isViewOnly,
    total,
    totalCaption,
    policyPill,
    showBreakdown,
    rows,
    hasMoreThanFour: rows.length > 4,
    viewOnlyReason: buildViewOnlySentence(plan),
    addonCount,
    addonHint,
  }
}
