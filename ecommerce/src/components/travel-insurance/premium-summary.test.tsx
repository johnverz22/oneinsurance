import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { malayanIndividualX2Card, oonaCardWithAddons } from '../../../tests/fixtures/travel'
import { mapIgwResponseToInternal } from '@/utils/mappers/travel-insurance/compare-quote'
import type { TravellerView } from '@/types/travel-insurance/travellers'
import { PremiumSummary } from './premium-summary'

const twoTravellers: TravellerView[] = [
  { id: '1', dateOfBirth: '1956-03-12', isLead: true, index: 0, displayIndex: 1, age: 70, ageGroup: 'adult' },
  { id: '2', dateOfBirth: '2018-02-20', isLead: false, index: 1, displayIndex: 2, age: 8, ageGroup: 'child' },
]

describe('PremiumSummary', () => {
  it('renders Malayan Individual group rows without age and keeps proposal numbers out of break-all', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanIndividualX2Card],
    })
    const html = renderToStaticMarkup(
      <PremiumSummary
        plan={mapped.data[0].Plans[0]}
        partyType="individual"
        travellers={twoTravellers}
        isPostFullQuote
        fullQuoteTotal="648.00"
        groupMembers={[
          { travellerIndex: 0, proposalNo: 'MIC-TMPHPC5-261217-000003', premium: '390.00' },
          { travellerIndex: 1, proposalNo: 'MIC-TMPHPC5-261217-000004', premium: '258.00' },
        ]}
      />
    )

    expect(html).toContain('Traveller 1')
    expect(html).toContain('· Adult')
    expect(html).toContain('Principal')
    expect(html.indexOf('· Adult')).toBeLessThan(html.indexOf('Principal'))
    expect(html).toContain('Traveller 2')
    expect(html).toContain('· Child')
    expect(html).toContain('MIC-TMPHPC5-261217-000003')
    expect(html).toContain('MIC-TMPHPC5-261217-000004')
    expect(html).not.toContain('70 yrs')
    expect(html).not.toContain('8 yrs')
    expect(html).not.toContain('break-all')
  })

  it('renders Oona / non-group rows without age while keeping add-ons', () => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [oonaCardWithAddons],
    })
    const html = renderToStaticMarkup(
      <PremiumSummary
        plan={mapped.data[0].Plans[0]}
        partyType="individual"
        travellers={twoTravellers}
        travellerAddons={[['covid19'], []]}
        addonNameMap={{ covid19: 'COVID-19' }}
      />
    )

    expect(html).toContain('Traveller 1')
    expect(html).toContain('· Adult')
    expect(html).toContain('Principal')
    expect(html.indexOf('· Adult')).toBeLessThan(html.indexOf('Principal'))
    expect(html).toContain('COVID-19')
    expect(html).toContain('Traveller 2')
    expect(html).toContain('· Child')
    expect(html).toContain('No add-ons')
    expect(html).not.toContain('70 yrs')
    expect(html).not.toContain('8 yrs')
  })
})
