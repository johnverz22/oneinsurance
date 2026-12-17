import { describe, expect, it } from 'vitest'
import {
  malayanFamilyCard,
  malayanIndividualX2Card,
  malayanPartialIndividualX3Card,
  oonaCardWithAddons,
} from '../../../tests/fixtures/travel'
import { mapIgwResponseToInternal } from '@/utils/mappers/travel-insurance/compare-quote'
import type { TravellerView } from '@/types/travel-insurance/travellers'
import { buildPlanViewModel, formatTravellerRowLabel } from './plan-view-model'

const twoTravellers: TravellerView[] = [
  { id: '1', dateOfBirth: '1956-03-12', isLead: true, index: 0, displayIndex: 1, age: 70, ageGroup: 'adult' },
  { id: '2', dateOfBirth: '2018-02-20', isLead: false, index: 1, displayIndex: 2, age: 8, ageGroup: 'child' },
]

describe('buildPlanViewModel', () => {
  it('builds malayan-individual-group variant with matching sum', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanIndividualX2Card],
    })
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], twoTravellers, 'individual')
    expect(vm.variant).toBe('malayan-individual-group')
    expect(vm.purchasable).toBe(true)
    expect(vm.policyPill).toBe('2 policies · paid once')
    expect(vm.showBreakdown).toBe(true)
    expect(vm.rows).toHaveLength(2)
    expect(vm.rows[0].label).toBe('Traveller 1')
    expect(vm.rows[0].isLead).toBe(true)
    expect(vm.rows[0].ageBandText).toBe('age band 68–70')
  })

  it('builds total-only variant for family party', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanFamilyCard],
    })
    const threeTravellers: TravellerView[] = [
      ...twoTravellers,
      { id: '3', dateOfBirth: '1990-01-01', isLead: false, index: 2, displayIndex: 3, age: 36, ageGroup: 'adult' },
    ]
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], threeTravellers, 'family')
    expect(vm.variant).toBe('total-only')
    expect(vm.totalCaption).toBe('One policy for 3 travellers')
    expect(vm.showBreakdown).toBe(false)
  })

  it('builds oona-shared variant with addon hint', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [oonaCardWithAddons],
    })
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], twoTravellers, 'individual')
    expect(vm.variant).toBe('oona-shared')
    expect(vm.totalCaption).toBe('1 shared policy')
    expect(vm.addonCount).toBe(2)
    expect(vm.addonHint).toBe('2 optional add-ons, chosen per traveller')
  })

  it('builds partial Individual breakdown: not-covered row kept, sum covers only insurable rows', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanPartialIndividualX3Card],
    })
    const threeTravellers: TravellerView[] = [
      { id: '1', dateOfBirth: '1986-05-01', isLead: true, index: 0, displayIndex: 1, age: 40, ageGroup: 'adult' },
      { id: '2', dateOfBirth: '1950-01-01', isLead: false, index: 1, displayIndex: 2, age: 76, ageGroup: 'adult' },
      { id: '3', dateOfBirth: '1996-02-02', isLead: false, index: 2, displayIndex: 3, age: 30, ageGroup: 'adult' },
    ]
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], threeTravellers, 'individual')
    expect(vm.variant).toBe('malayan-individual-group')
    expect(vm.purchasable).toBe(true)
    // All 3 rows render; the left-out one renders as "Not covered" with no premium
    expect(vm.showBreakdown).toBe(true)
    expect(vm.rows).toHaveLength(3)
    expect(vm.rows[1].isInsurable).toBe(false)
    expect(vm.rows[1].premium).toBeNull()
    expect(vm.rows[1].label).toBe('Traveller 2')
    // Pill and caption count only the covered travellers
    expect(vm.policyPill).toBe('2 policies · paid once')
    expect(vm.totalCaption).toBe('Total for 2 travellers')
  })

  it('uses displayIndex for breakdown labels when lead was originally Traveller 2', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanIndividualX2Card],
    })
    const reorderedTravellers: TravellerView[] = [
      { id: '2', dateOfBirth: '1956-03-12', isLead: true, index: 0, displayIndex: 2, age: 70, ageGroup: 'adult' },
      { id: '1', dateOfBirth: '2018-02-20', isLead: false, index: 1, displayIndex: 1, age: 8, ageGroup: 'child' },
    ]
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], reorderedTravellers, 'individual')
    expect(vm.rows[0].displayIndex).toBe(1)
    expect(vm.rows[0].label).toBe('Traveller 1')
    expect(vm.rows[0].isLead).toBe(false)
    expect(vm.rows[1].displayIndex).toBe(2)
    expect(vm.rows[1].label).toBe('Traveller 2')
    expect(vm.rows[1].isLead).toBe(true)
  })

  it('matches travellers by original index when passed a filtered covered-only list', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanPartialIndividualX3Card],
    })
    const coveredOnly: TravellerView[] = [
      { id: '1', dateOfBirth: '1986-05-01', isLead: true, index: 0, displayIndex: 1, age: 40, ageGroup: 'adult' },
      { id: '3', dateOfBirth: '1996-02-02', isLead: false, index: 2, displayIndex: 3, age: 30, ageGroup: 'adult' },
    ]
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], coveredOnly, 'individual')
    expect(vm.showBreakdown).toBe(true)
    const coveredRows = vm.rows.filter((r) => r.isInsurable)
    expect(coveredRows.map((r) => r.label)).toEqual(['Traveller 1', 'Traveller 3'])
    expect(formatTravellerRowLabel(vm.rows[0])).toBe('Traveller 1 · Adult · 40 yrs')
    expect(formatTravellerRowLabel(vm.rows[1])).toBe('Traveller 2 · Adult · 76 yrs')
  })
})
