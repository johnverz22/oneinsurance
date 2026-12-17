import type { InsurancePlanSchema } from '@/types/plan'
import type { PartyType, TravellerView } from '@/types/travel-insurance/travellers'
import type { z } from 'zod'
import { ageBandLabel } from './age'
import { sumDecimalStrings, toCents } from './money'

export type InsurancePlan = z.infer<typeof InsurancePlanSchema>

/**
 * Returns the canonical compare-order indices of travellers left out by a
 * partial Individual card (`is_insurable === false`). Empty when all
 * travellers are covered or the plan has no per-traveller breakdown.
 */
export function getLeftOutTravellerIndices(
  plan: Pick<InsurancePlan, 'TravellerPremiums'> | null | undefined
): Set<number> {
  const set = new Set<number>()
  for (const tp of plan?.TravellerPremiums ?? []) {
    if (tp.is_insurable === false) set.add(tp.index)
  }
  return set
}

export type PlanCardVariant =
  | 'malayan-individual-group'
  | 'total-only'
  | 'oona-shared'

export interface PlanBreakdownRow {
  index: number
  displayIndex: number
  label: string
  isLead: boolean
  ageGroupLabel: 'Adult' | 'Child'
  age: number
  ageBandText: string
  /** null when is_insurable is false */
  premium: string | null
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
  addonCount: number
  addonHint: string | null
}

/** Single-line row label, e.g. "Traveller 1 · Adult · 25 yrs". Age bands are intentionally omitted. */
export function formatTravellerRowLabel(
  row: Pick<PlanBreakdownRow, 'label' | 'ageGroupLabel' | 'age'>
): string {
  return Number.isFinite(row.age)
    ? `${row.label} · ${row.ageGroupLabel} · ${row.age} yrs`
    : `${row.label} · ${row.ageGroupLabel}`
}



export function buildPlanViewModel(
  plan: InsurancePlan,
  travellers: readonly TravellerView[],
  partyType: PartyType
): PlanViewModel {
  const isOona = plan.InsurerCode === 'OONA'
  const count = travellers.length
  const hasPerTravellerBreakdown =
    partyType === 'individual' &&
    count >= 2 &&
    Array.isArray(plan.TravellerPremiums) &&
    plan.TravellerPremiums.length > 0

  let variant: PlanCardVariant
  if (isOona) {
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
      const localAge = travellers.find((t) => t.index === tp.index)?.age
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
      .map((tp) => {
        const view = travellers.find((t) => t.index === tp.index)
        const displayIndex = view?.displayIndex ?? tp.index + 1
        return {
          index: tp.index,
          displayIndex,
          label: `Traveller ${displayIndex}`,
          isLead: tp.is_lead,
          ageGroupLabel: (tp.age_group === 'adult' ? 'Adult' : 'Child') as 'Adult' | 'Child',
          age: tp.age,
          ageBandText: tp.age_band ? ageBandLabel(tp.age_band.min_age, tp.age_band.max_age) : '',
          premium: tp.premium,   // null for is_insurable:false rows
          isInsurable: tp.is_insurable,
        }
      })
      .sort((a, b) => a.displayIndex - b.displayIndex)

    // Sum only insurable rows — uninsurable rows have premium:null and are
    // excluded from the total (premium.amount already reflects this).
    try {
      const insurableRows = candidateRows.filter((r) => r.isInsurable && r.premium !== null)
      const sumStr = sumDecimalStrings(insurableRows.map((r) => r.premium as string))
      if (toCents(sumStr) === toCents(total)) {
        rows = candidateRows        // include all rows (uninsurable ones render as "Not covered")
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

  if (variant === 'malayan-individual-group') {
    // Count only covered travellers for the pill + caption
    const coveredCount =
      rows.filter((r) => r.isInsurable).length ||
      (plan.TravellerPremiums?.filter((tp) => tp.is_insurable).length ?? 0) ||
      count
    policyPill = `${coveredCount} ${coveredCount === 1 ? 'policy' : 'policies'} · paid once`
    totalCaption = `Total for ${coveredCount} traveller${coveredCount === 1 ? '' : 's'}`
  } else if (variant === 'oona-shared') {
    totalCaption = count >= 2 ? '1 shared policy' : 'Total for 1 traveller'
  } else {
    totalCaption =
      count >= 2 ? `One policy for ${count} travellers` : 'Total for 1 traveller'
  }

  return {
    variant,
    purchasable: true,
    total,
    totalCaption,
    policyPill,
    showBreakdown,
    rows,
    hasMoreThanFour: rows.length > 4,
    addonCount,
    addonHint,
  }
}
