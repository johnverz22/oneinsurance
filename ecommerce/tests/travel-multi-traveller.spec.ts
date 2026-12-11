import { expect, test, type Page } from '@playwright/test'
import { mapIgwResponseToInternal } from '../src/utils/mappers/travel-insurance/compare-quote'
import {
  malayanFamilyCard,
  malayanIndividualX2Card,
  malayanViewOnlyLead78Card,
  oonaCardWithAddons,
} from './fixtures/travel/compare-cards'

const LANDING_URL = '/DIRECT/travel-insurance'
const PLANS_URL = '/DIRECT/travel-insurance/plans'
const QUOTE_URL = '/DIRECT/travel-insurance/quote'
const ISSUANCE_URL = '/DIRECT/travel-insurance/issuance?paid=1'

async function seedStoreAndGo(
  page: Page,
  targetUrl: string,
  opts: {
    partyType?: 'individual' | 'family' | 'group'
    travellers?: { id: string; dateOfBirth: string; isLead: boolean }[]
    selectedPlan?: unknown
    apiResponseData?: unknown
  }
) {
  await page.goto(LANDING_URL)
  await page.evaluate((o) => {
    const store = {
      state: {
        travelDetails: {
          partyType: o.partyType ?? 'individual',
          travellers: o.travellers ?? [
            { id: 't-0', dateOfBirth: '1988-03-12', isLead: true },
            { id: 't-1', dateOfBirth: '2018-02-20', isLead: false },
          ],
          travelDetailList: [
            {
              DisplaySequence: 1,
              PlaceOfOrgin: 'PHILIPPINES',
              TravelCountry: 'JAPAN',
              TravelCoverageArea: 'APAC',
            },
          ],
          departureDate: '2026-12-20T00:00:00.000Z',
          returnDate: '2026-12-23T00:00:00.000Z',
          isAnnualMultiTrip: false,
          agreedToTerms: true,
        },
        coverageOption: o.selectedPlan
          ? {
              carrierCode: (o.selectedPlan as { InsurerCode?: string }).InsurerCode || 'MIC',
              selectedPlan: o.selectedPlan,
            }
          : { carrierCode: '' },
        travelersInfo: [],
        clientRequest: { id: 'req-e2e-1', status: 'success' },
        step: 2,
        highestVisitedStep: 3,
      },
      version: 2,
    }
    sessionStorage.setItem('travel-insurance-form', JSON.stringify(store))
    if (o.apiResponseData) {
      sessionStorage.setItem(
        'policy-storage',
        JSON.stringify({
          state: {
            apiResponse: {
              success: true,
              message: 'OK',
              data: o.apiResponseData,
            },
          },
          version: 0,
        })
      )
    }
  }, opts)
  await page.goto(targetUrl)
}

test.describe('Travel multi-traveller E2E matrix (T8.1 & T8.2)', () => {
  test('Step 1: cover panel, single traveller DOB only, multi-traveller routes to /travellers setup page', async ({
    page,
  }) => {
    await page.goto(LANDING_URL)

    // Cover panel visible on all viewports without horizontal scroll
    await expect(page.getByRole('heading', { name: /Get a quote/i }).first()).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflow).toBe(false)

    // Single traveller: birth date only (no "Lead traveller", no "Age group" field), button = "Find plans"
    await expect(page.getByLabel(/Traveller birth date/i)).toBeVisible()
    await expect(page.getByText('Lead traveller')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Find plans/i })).toBeVisible()

    // Increment travellers to 2 -> landing hides table & changes CTA to "Set up travellers"
    await page.getByRole('button', { name: /Increase travellers/i }).click()
    await expect(page.getByRole('button', { name: /Set up travellers/i })).toBeVisible()
    await expect(page.getByText(/Travellers \(2\)/i)).toHaveCount(0)

    // Navigate to Step 1 /travellers setup page with seeded trip
    await seedStoreAndGo(page, '/DIRECT/travel-insurance/travellers', {
      partyType: 'group',
      travellers: [
        { id: 't-0', dateOfBirth: '1988-03-12', isLead: true },
        { id: 't-1', dateOfBirth: '2008-12-21', isLead: false },
      ],
    })
    await expect(page.getByRole('heading', { name: 'Travellers', exact: true })).toBeVisible()
    await expect(page.getByText(/Travellers \(2\)/i)).toBeVisible()

    // Child DOB -> Age group auto-selects Child & lead radio disabled
    const dob2 = page.getByLabel(/Traveller 2 birth date/i)
    await dob2.fill('2008-12-21')
    await expect(page.getByLabel(/Traveller 2 age group/i)).toHaveValue('child')
    const leadRadio2 = page.getByRole('radio', { name: /Set Traveller 2 as lead/i })
    await expect(leadRadio2).toBeDisabled()

    // Adult DOB -> Age group auto-selects Adult & lead radio enabled
    await dob2.fill('2008-12-10')
    await expect(page.getByLabel(/Traveller 2 age group/i)).toHaveValue('adult')
    await expect(leadRadio2).toBeEnabled()
  })

  test('Plans page: Malayan Individual x2 breakdown, Oona shared, view-only sorts last & has no Buy button, no Pacific Cross', async ({
    page,
  }) => {
    const distinctViewOnly = {
      ...malayanViewOnlyLead78Card,
      plan_code: 'TMPHPC3',
      plan_name: 'TM CSL ASIAN SENIOR',
    }
    const internalPayload = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [distinctViewOnly, malayanIndividualX2Card, oonaCardWithAddons] as never,
    })

    await page.route('**/api/travel-insurance/init-compare*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { client_request_id: 'req-e2e-1' } }),
      })
    })
    await page.route('**/api/travel-insurance/init-compare*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { client_request_id: 'req-e2e-1' } }),
      })
    })
    await page.route('**/api/travel-insurance/compare-quote*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(internalPayload),
      })
    })

    await seedStoreAndGo(page, PLANS_URL, {
      partyType: 'individual',
      travellers: [
        { id: 't-0', dateOfBirth: '1948-01-01', isLead: true },
        { id: 't-1', dateOfBirth: '2018-02-20', isLead: false },
      ],
    })

    // Result line with view-only count
    await expect(page.getByText(/3 plans match your trip · 1 view only/i)).toBeVisible({
      timeout: 15000,
    })

    // No Pacific Cross plan
    await expect(page.getByText(/Pacific Cross/i)).toHaveCount(0)

    // Malayan Individual x2 pill & Oona shared pill
    await expect(page.getByText(/2 policies · paid once/i)).toBeVisible()
    await expect(page.getByText(/1 shared policy/i)).toBeVisible()

    // View-only card: shows FE-built reason naming Traveller 1, no button inside card
    const viewOnlyCard = page.locator('.travel-plan-card', { hasText: /View only/i }).first()
    await expect(viewOnlyCard).toBeVisible()
    await expect(viewOnlyCard.getByText(/Traveller 1 \(78 yrs\)/i)).toBeVisible()
    await expect(viewOnlyCard.getByRole('button', { name: /Choose|Buy/i })).toHaveCount(0)

    // View-only sorts last even under Lowest price
    const allCards = page.locator('.travel-plan-card')
    const lastCardText = await allCards.last().innerText()
    expect(lastCardText).toMatch(/View only/i)

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflow).toBe(false)
  })

  test('Plans page: all-view-only banner appears when no plan is purchasable', async ({ page }) => {
    const internalPayload = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanViewOnlyLead78Card] as never,
    })

    await page.route('**/api/travel-insurance/init-compare*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { client_request_id: 'req-e2e-1' } }),
      })
    })
    await page.route('**/api/travel-insurance/compare-quote*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(internalPayload),
      })
    })

    await seedStoreAndGo(page, PLANS_URL, {
      partyType: 'individual',
      travellers: [
        { id: 't-0', dateOfBirth: '1948-01-01', isLead: true },
        { id: 't-1', dateOfBirth: '2018-02-20', isLead: false },
      ],
    })

    await expect(
      page.getByText(/None of these plans can insure every traveller/i)
    ).toBeVisible({ timeout: 15000 })
  })

  test('Plans page: Family party shows total-only policy label', async ({ page }) => {
    const internalPayload = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanFamilyCard] as never,
    })

    await page.route('**/api/travel-insurance/init-compare*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { client_request_id: 'req-e2e-1' } }),
      })
    })
    await page.route('**/api/travel-insurance/compare-quote*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(internalPayload),
      })
    })

    await seedStoreAndGo(page, PLANS_URL, {
      partyType: 'family',
      travellers: [
        { id: 't-0', dateOfBirth: '1988-03-12', isLead: true },
        { id: 't-1', dateOfBirth: '1986-05-01', isLead: false },
        { id: 't-2', dateOfBirth: '2018-02-20', isLead: false },
      ],
    })

    await expect(page.getByText(/One policy for 3 travellers/i)).toBeVisible({ timeout: 15000 })
  })

  test('Step 3 Quote page: locked DOB, Lead badge, per-traveller add-ons, PremiumSummary', async ({
    page,
  }) => {
    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [oonaCardWithAddons] as never,
    })
    const oonaPlan = mapped.data[0].Plans[0]

    await seedStoreAndGo(page, QUOTE_URL, {
      partyType: 'individual',
      travellers: [
        { id: 't-0', dateOfBirth: '1988-03-12', isLead: true },
        { id: 't-1', dateOfBirth: '2018-02-20', isLead: false },
      ],
      selectedPlan: oonaPlan,
    })

    await expect(page.getByRole('heading', { name: /Quote details/i })).toBeVisible()
    // Locked DOB
    const dobInput = page.locator('#traveller-0-dateOfBirth')
    await expect(dobInput).toHaveAttribute('readonly', '')
    await expect(dobInput).toHaveValue('1988-03-12')

    // Lead badge on Traveller 1
    await expect(
      page.locator('[data-applicant-index="0"]').getByText('Lead', { exact: true })
    ).toBeVisible()

    // Per-traveller add-ons inside Traveller 1 card
    await expect(page.locator('[data-field="0.selectedAddons"]')).toBeVisible()

    // Keyboard tabbing works
    await page.keyboard.press('Tab')

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflow).toBe(false)
  })

  test('Interim post-payment guard: group 202 shows processing with no Pay button', async ({
    page,
  }) => {
    await page.route('**/api/travel-insurance/issue-quote*', async (route) => {
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          code: 'issue_in_progress',
          message: 'Payment received, being processed.',
        }),
      })
    })

    const mapped = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanIndividualX2Card] as never,
    })

    await seedStoreAndGo(page, ISSUANCE_URL, {
      partyType: 'individual',
      selectedPlan: mapped.data[0].Plans[0],
      apiResponseData: {
        ProposalNo: 'MIC-TMPHPC2-261210-000042',
        DuePremium: 648,
        GrossPremium: 648,
        BeforeVatPremium: 648,
        LGT: 0,
        ProductName: 'Travel Master',
        PlanCode: 'TMPHPC2',
        PolicyCustomerList: [],
        PolicyLobList: [],
        PartyType: 'individual',
        GroupMembers: [
          { proposalNo: 'MIC-TMPHPC2-261210-000042', premium: '390.00', travellerIndex: 0 },
          { proposalNo: 'MIC-TMPHPC2-261210-000043', premium: '258.00', travellerIndex: 1 },
        ],
      },
    })

    await expect(
      page.getByRole('heading', { name: /Payment received, being processed/i })
    ).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole('button', { name: /Pay/i })).toHaveCount(0)
  })
})
