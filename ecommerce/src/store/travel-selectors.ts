import type { TravelInsuranceStoreState } from './travel-insurance-store'
import type { TravellerView } from '@/types/travel-insurance/travellers'
import { toLocalIsoDate } from '@/utils/travel/age'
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
