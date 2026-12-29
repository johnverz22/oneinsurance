import type { TravelInsuranceStoreState } from './travel-insurance-store'
import type { TravellerView } from '@/types/travel-insurance/travellers'
import { toLocalIsoDate } from '@/utils/travel/age'
import { getLeftOutTravellerIndices } from '@/utils/travel/plan-view-model'
import {
  countAdultsChildren,
  toTravellerViews,
} from '@/utils/travel/travellers'

export function selectTravellerViews(
  state: Pick<TravelInsuranceStoreState, 'travelDetails'>
): TravellerView[] {
  const departureIso = toLocalIsoDate(state.travelDetails.departureDate)
  return toTravellerViews(state.travelDetails.travellers, departureIso)
}

export function selectCounts(
  state: Pick<TravelInsuranceStoreState, 'travelDetails'>
): { adults: number; children: number; total: number } {
  const departureIso = toLocalIsoDate(state.travelDetails.departureDate)
  return countAdultsChildren(state.travelDetails.travellers, departureIso)
}

/**
 * Traveller views filtered to those covered by the selected plan.
 * When the original principal (index 0) is left out on a partial Individual plan,
 * the first covered traveller becomes the effective principal.
 */
export function selectCoveredTravellerViews(
  state: Pick<TravelInsuranceStoreState, 'travelDetails' | 'coverageOption'>
): TravellerView[] {
  const views = selectTravellerViews(state)
  const leftOut = getLeftOutTravellerIndices(state.coverageOption.selectedPlan)
  if (leftOut.size === 0) return views
  const covered = views.filter((tv) => !leftOut.has(tv.index))
  if (covered.length === 0) return views
  const hasCoveredLead = covered.some((tv) => tv.isLead)
  return hasCoveredLead
    ? covered
    : covered.map((tv, idx) => ({ ...tv, isLead: idx === 0 }))
}

export function selectCoveredCounts(
  state: Pick<TravelInsuranceStoreState, 'travelDetails' | 'coverageOption'>
): { adults: number; children: number; total: number } {
  const departureIso = toLocalIsoDate(state.travelDetails.departureDate)
  const leftOut = getLeftOutTravellerIndices(state.coverageOption.selectedPlan)
  if (leftOut.size === 0) {
    return countAdultsChildren(state.travelDetails.travellers, departureIso)
  }
  const covered = state.travelDetails.travellers.filter((_, idx) => !leftOut.has(idx))
  return countAdultsChildren(covered, departureIso)
}

export function selectIsMultiTraveller(
  state: Pick<TravelInsuranceStoreState, 'travelDetails'>
): boolean {
  return state.travelDetails.travellers.length >= 2
}

export function selectIsMalayanIndividualGroup(
  state: Pick<TravelInsuranceStoreState, 'travelDetails' | 'coverageOption'>
): boolean {
  const { partyType, travellers } = state.travelDetails
  const insurerCode =
    state.coverageOption.selectedPlan?.InsurerCode ||
    state.coverageOption.carrierCode
  return (
    partyType === 'individual' &&
    travellers.length >= 2 &&
    insurerCode === 'MIC'
  )
}
