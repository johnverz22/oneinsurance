import { describe, expect, it } from 'vitest'
import {
  malayanFamilyCard,
  malayanIndividualX2Card,
  malayanViewOnlyLead78Card,
  oonaCardWithAddons,
} from '../../../tests/fixtures/travel'
import { mapIgwResponseToInternal } from '@/utils/mappers/travel-insurance/compare-quote'
import type { TravellerView } from '@/types/travel-insurance/travellers'
import { buildPlanViewModel } from './plan-view-model'

const twoTravellers: TravellerView[] = [
  { id: '1', dateOfBirth: '1956-03-12', isLead: true, index: 0, age: 70, ageGroup: 'adult' },
  { id: '2', dateOfBirth: '2018-02-20', isLead: false, index: 1, age: 8, ageGroup: 'child' },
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
      { id: '3', dateOfBirth: '1990-01-01', isLead: false, index: 2, age: 36, ageGroup: 'adult' },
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

  it('builds view-only variant with 1-based traveller sentence (never Traveller(s) 0)', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanViewOnlyLead78Card],
    })
    const lead78: TravellerView[] = [
      { id: '1', dateOfBirth: '1948-01-01', isLead: true, index: 0, age: 78, ageGroup: 'adult' },
    ]
    const vm = buildPlanViewModel(mapped.data[0].Plans[0], lead78, 'individual')
    expect(vm.variant).toBe('view-only')
    expect(vm.purchasable).toBe(false)
    expect(vm.viewOnlyReason).toContain('Traveller 1 (78 yrs)')
    expect(vm.viewOnlyReason).not.toContain('Traveller(s) 0')
  })
})
