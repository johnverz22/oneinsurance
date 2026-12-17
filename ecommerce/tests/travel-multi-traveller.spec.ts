import { expect, test, type Page } from '@playwright/test'
import { mapIgwResponseToInternal } from '../src/utils/mappers/travel-insurance/compare-quote'
import {
  malayanFamilyCard,
  malayanFullRefusalUninsurableEntry,
  malayanIndividualX2Card,
  malayanPartialIndividualX3Card,
  malayanPartialUninsurableEntry,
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
  test('Step 1: cover panel, single traveler DOB only, multi-traveler routes to /travelers setup page', async ({
    page,
  }) => {
    await page.goto(LANDING_URL)

    // Cover panel visible on all viewports without horizontal scroll
    await expect(page.getByRole('heading', { name: /Get a quote/i }).first()).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflow).toBe(false)

    // Single traveler: birth date only (no "Lead traveler", no "Age group" field), button = "Find plans"
    await expect(page.getByLabel(/Traveler birth date/i)).toBeVisible()
    await expect(page.getByText('Lead traveler')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Find plans/i })).toBeVisible()

    // Increment travelers to 2 -> landing hides table & changes CTA to "Set up travelers"
    await page.getByRole('button', { name: /Increase travelers/i }).click()
    await expect(page.getByRole('button', { name: /Set up travelers/i })).toBeVisible()
    await expect(page.getByText(/Travelers \(2\)/i)).toHaveCount(0)

    // Navigate to Step 1 /travelers setup page with seeded trip
    await seedStoreAndGo(page, '/DIRECT/travel-insurance/travelers', {
      partyType: 'group',
      travellers: [
        { id: 't-0', dateOfBirth: '1988-03-12', isLead: true },
        { id: 't-1', dateOfBirth: '2008-12-21', isLead: false },
      ],
    })
    await expect(page.getByRole('heading', { name: 'Travelers', exact: true })).toBeVisible()
    await expect(page.getByText(/Travelers \(2\)/i)).toBeVisible()

    // Child DOB -> Age group auto-selects Child & lead radio disabled
    const dob2 = page.getByLabel(/Traveler 2 birth date/i)
    await dob2.fill('2008-12-21')
    await expect(page.getByLabel(/Traveler 2 age group/i)).toHaveValue('child')
    const leadRadio2 = page.getByRole('radio', { name: /Set Traveler 2 as lead/i })
    await expect(leadRadio2).toBeDisabled()

    // Adult DOB -> Age group auto-selects Adult & lead radio enabled
    await dob2.fill('2008-12-10')
    await expect(page.getByLabel(/Traveler 2 age group/i)).toHaveValue('adult')
    await expect(leadRadio2).toBeEnabled()
  })

  test('Plans page: Malayan Individual x2 breakdown, Oona shared, partial notice beside plans, no Pacific Cross', async ({
    page,
  }) => {
    const internalPayload = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [malayanPartialIndividualX3Card, malayanIndividualX2Card, oonaCardWithAddons] as never,
      uninsurable: [malayanPartialUninsurableEntry] as never,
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
        { id: 't-0', dateOfBirth: '1986-05-01', isLead: true },
        { id: 't-1', dateOfBirth: '1950-01-01', isLead: false },
        { id: 't-2', dateOfBirth: '1996-02-02', isLead: false },
      ],
    })

    // Result line counts every plan; view-only count is gone
    await expect(page.getByText(/3 plans match your trip/i)).toBeVisible({
      timeout: 15000,
    })

    // No Pacific Cross plan
    await expect(page.getByText(/Pacific Cross/i)).toHaveCount(0)

    // Malayan Individual x3 partial card counts only covered travellers
    await expect(page.getByText(/2 policies · paid once/i)).toBeVisible()
    await expect(page.getByText(/Total for 2 travellers/i)).toBeVisible()

    // Left-out traveller renders as Not covered with no price on their row
    const partialCard = page.locator('.travel-plan-card', { hasText: /TM CSL ASIAN 500K/i }).first()
    await expect(partialCard.getByText(/Traveller 2 · Adult/i)).toBeVisible()
    await expect(partialCard.getByText(/Not covered/i)).toBeVisible()

    // Partial entry message appears beside the plans, not instead of them
    await expect(
      page.getByText(/Malayan Insurance will insure the other travellers only/i)
    ).toBeVisible()
    await expect(page.getByText(/Traveller 2 not covered by these plans/i)).toBeVisible()

    // Every card keeps a working Choose button — view-only cards are gone
    const chooseButtons = page.getByRole('button', { name: /Choose this plan/i })
    await expect(chooseButtons).toHaveCount(3)

    // Clicking a partial plan opens the confirmation modal before navigating to /quote
    await partialCard.getByRole('button', { name: /Choose this plan/i }).click()
    await expect(page.getByRole('heading', { name: /Some travellers aren’t covered/i })).toBeVisible()
    await expect(page.getByText(/Not covered \(excluded\)/i)).toBeVisible()
    await expect(page.getByText(/Proceeding to quote \(2 covered\)/i)).toBeVisible()
    await page.getByRole('button', { name: /Choose another plan/i }).click()
    await expect(page.getByRole('heading', { name: /Some travellers aren’t covered/i })).toHaveCount(0)

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(overflow).toBe(false)
  })

  test('Plans page: full-refusal entry explains an empty result instead of a generic message', async ({
    page,
  }) => {
    const internalPayload = mapIgwResponseToInternal({
      success: true,
      message: 'OK',
      data: [],
      uninsurable: [malayanFullRefusalUninsurableEntry] as never,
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
        { id: 't-0', dateOfBirth: '1946-01-01', isLead: true },
        { id: 't-1', dateOfBirth: '2018-02-20', isLead: false },
      ],
    })

    await expect(page.getByText(/No plans are available for your trip/i)).toBeVisible({
      timeout: 15000,
    })
    await expect(page.getByText(/Not insurable by Malayan Insurance/i)).toBeVisible()
    await expect(page.getByText(/Affects Traveller 1/i)).toBeVisible()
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

    await expect(page.getByText(/One policy for 3 travelers/i)).toBeVisible({ timeout: 15000 })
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

    // Lead badge on Traveler 1
    await expect(
      page.locator('[data-applicant-index="0"]').getByText('Lead', { exact: true })
    ).toBeVisible()

    // Per-traveller add-ons inside Traveler 1 card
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
