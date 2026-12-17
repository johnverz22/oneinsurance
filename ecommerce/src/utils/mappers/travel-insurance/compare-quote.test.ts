import { describe, expect, it } from 'vitest'
import {
  malayanIndividualX2Card,
  malayanPartialIndividualX3Card,
  malayanFullRefusalUninsurableEntry,
  malayanPartialUninsurableEntry,
  oonaCardWithAddons,
} from '../../../../tests/fixtures/travel'
import { mapIgwResponseToInternal } from './compare-quote'

describe('mapIgwResponseToInternal', () => {
  it('maps Malayan Individual x2 and partial Individual x3 card fields', () => {
    const res = mapIgwResponseToInternal({
      success: true,
      message: 'Successful',
      data: [malayanIndividualX2Card, malayanPartialIndividualX3Card],
    })

    expect(res.data).toHaveLength(1)
    const plans = res.data[0].Plans
    expect(plans).toHaveLength(2)

    expect(plans[0].PartyType).toBe('individual')
    expect(plans[0].IsViewOnly).toBe(false)
    expect(plans[0].TravellerPremiums).toHaveLength(2)

    // Step 18 partial card: left-out row carries is_insurable:false with
    // premium and age_band null; the card is still purchasable (no view-only).
    expect(plans[1].IsViewOnly).toBe(false)
    const premiums = plans[1].TravellerPremiums ?? []
    expect(premiums).toHaveLength(3)
    expect(premiums[0].is_insurable).toBe(true)
    expect(premiums[1].is_insurable).toBe(false)
    expect(premiums[1].premium).toBeNull()
    expect(premiums[1].age_band).toBeNull()
    expect(premiums[2].is_insurable).toBe(true)
  })

  it('passes uninsurable entries through with is_partial and travellers intact', () => {
    const res = mapIgwResponseToInternal({
      success: true,
      message: 'Successful',
      data: [],
      uninsurable: [malayanPartialUninsurableEntry, malayanFullRefusalUninsurableEntry],
    })

    expect(res.uninsurable).toHaveLength(2)
    expect(res.uninsurable[0].is_partial).toBe(true)
    expect(res.uninsurable[0].travellers?.[0].index).toBe(1)
    expect(res.uninsurable[1].is_partial).toBe(false)
    expect(res.uninsurable[1].travellers?.[0].age).toBe(80)
  })

  it('treats a missing uninsurable list as []', () => {
    const res = mapIgwResponseToInternal({
      success: true,
      message: 'Successful',
      data: [oonaCardWithAddons],
    })
    expect(res.uninsurable).toEqual([])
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
