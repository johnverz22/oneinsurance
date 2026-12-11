import { describe, expect, it } from 'vitest'
import {
  malayanIndividualX2Card,
  malayanViewOnlyLead78Card,
  oonaCardWithAddons,
} from '../../../../tests/fixtures/travel'
import { mapIgwResponseToInternal } from './compare-quote'

describe('mapIgwResponseToInternal', () => {
  it('maps Malayan Individual x2 and view-only card fields', () => {
    const res = mapIgwResponseToInternal({
      success: true,
      message: 'Successful',
      data: [malayanIndividualX2Card, malayanViewOnlyLead78Card],
    })

    expect(res.data).toHaveLength(1)
    const plans = res.data[0].Plans
    expect(plans).toHaveLength(2)

    expect(plans[0].PartyType).toBe('individual')
    expect(plans[0].IsViewOnly).toBe(false)
    expect(plans[0].TravellerPremiums).toHaveLength(2)

    expect(plans[1].IsViewOnly).toBe(true)
    expect(plans[1].ViewOnlyReason).toContain('Traveller(s) 0')
    expect(plans[1].TravellerPremiums?.[0].is_insurable).toBe(false)
  })

  it('classifies Oona coverages into main, switchable addon groups, and non-selectable optional rows', () => {
    const res = mapIgwResponseToInternal({
      success: true,
      message: 'Successful',
      data: [oonaCardWithAddons],
    })

    const plan = res.data[0].Plans[0]
    // MainBenefits has 1 included benefit + 1 non-selectable optional benefit
    expect(plan.MainBenefits).toHaveLength(2)
    expect(plan.MainBenefits[0].IsSelectable).toBe(true)
    expect(plan.MainBenefits[1].IsSelectable).toBe(false)
    expect(plan.MainBenefits[1].BenefitDesc).toBe('Adventure / Non-Selectable Benefit')

    // AddonBenefits has 2 groups: covid19 (1 parent + 2 children) + cruise (1 parent + 1 child) = 5 rows
    expect(plan.AddonBenefits).toHaveLength(5)
    const parentCodes = plan.AddonBenefits.filter((b) => !b.ParentBenefit).map(
      (b) => b.BenefitCode
    )
    expect(parentCodes).toEqual(['covid19', 'cruise'])
  })
})
