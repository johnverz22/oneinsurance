import { test, expect, type Page } from '@playwright/test'

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000'
const ROUTE = `${BASE_URL}/DIRECT/ctpl-insurance`

const MOCK_PLAN = {
  CarrierCode: 'FPG',
  CarrierPlanCode: 'CTPL-MC-01',
  CarrierProductName: 'FPG CTPL Motorcycle',
  CarrierPlanDesc: 'FPG CTPL Motorcycle',
  Premium: 610.4,
  GrossPremium: 610.4,
  DuePremium: 610.4,
  Taxes: 110.4,
  MainBenefits: [
    {
      BenefitId: '1',
      BenefitName: 'Compulsory Third Party Liability',
      Silimit: '100000',
      DefaultLimitDesc: '₱100,000',
      Description: 'Covers third-party bodily injury or death.',
    },
  ],
}

async function mockCompareSuccess(page: Page) {
  await page.routeWebSocket(/\/app\//, (ws) => {
    ws.send(
      JSON.stringify({
        event: 'pusher:connection_established',
        data: JSON.stringify({ socket_id: '1234.5678', activity_timeout: 120 }),
      })
    )

    ws.onMessage((message) => {
      try {
        const parsed = JSON.parse(String(message))
        if (parsed.event === 'pusher:subscribe') {
          const channel = parsed.data?.channel
          ws.send(
            JSON.stringify({
              event: 'pusher_internal:subscription_succeeded',
              channel,
              data: '{}',
            })
          )
          ws.send(
            JSON.stringify({
              event: 'insurance.plan.received',
              channel,
              data: JSON.stringify({ cache_key: 'mock-cache-1' }),
            })
          )
        }
      } catch {
        // ignore non-JSON frames
      }
    })
  })

  await page.route('**/api/ctpl-insurance/compare-quote', async (route) => {
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({
        ClientRequestId: 'req-ctpl-1',
        channel: 'public-quotes.req-ctpl-1',
      }),
    })
  })

  await page.route('**/api/ctpl-insurance/plans*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([MOCK_PLAN]),
    })
  })
}

test.describe('CTPL Landing Page (/DIRECT/ctpl-insurance)', () => {
  test('hero CTAs, structure, and SEO metadata match spec', async ({ page }) => {
    await page.goto(ROUTE)
    await page.waitForLoadState('domcontentloaded')

    // Exactly one h1
    const h1s = page.locator('h1')
    await expect(h1s).toHaveCount(1)

    // Skip link to #main
    const skipLink = page.locator('a[href="#main"]')
    await expect(skipLink).toHaveCount(1)
    await expect(page.locator('#main')).toHaveCount(1)

    // Hero CTAs: Compare motor insurance (#compare-motor) and See what’s covered (#coverage), no Read the FAQs
    const heroSection = page.locator('section').filter({ has: page.locator('h1') }).first()
    await expect(heroSection.locator('a[href="#coverage"]')).toBeVisible()
    await expect(heroSection.locator('a[href="#compare-motor"]')).toBeVisible()
    await expect(heroSection.getByRole('link', { name: /read the faqs/i })).toHaveCount(0)

    // Section h2s exist
    const h2Count = await page.locator('main h2').count()
    expect(h2Count).toBeGreaterThanOrEqual(4)

    // SEO metadata & FAQ JSON-LD
    await expect(page).toHaveTitle(/CTPL/i)
    const description = await page.locator('meta[name="description"]').getAttribute('content')
    expect(description).toBeTruthy()
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
    expect(canonical).toMatch(/\/ctpl-insurance$/)

    const jsonLdScripts = await page.locator('script[type="application/ld+json"]').allTextContents()
    const hasFaqSchema = jsonLdScripts.some((raw) => {
      try {
        const data = JSON.parse(raw)
        return data['@type'] === 'FAQPage' && Array.isArray(data.mainEntity) && data.mainEntity.length > 0
      } catch {
        return false
      }
    })
    expect(hasFaqSchema).toBe(true)

    // v1 mockup parity: eight FAQs, no journey guide, no header CTA
    await expect(page.locator('#faqs details')).toHaveCount(8)
    await expect(page.locator('#how-it-works')).toHaveCount(0)
  })

  test('IFRC motor comparison iframe attributes and clickable fallback when blocked', async ({ page }) => {
    // Abort external Google Apps Script iframe load
    await page.route('https://script.google.com/**', (route) => route.abort())

    await page.goto(ROUTE)
    await page.waitForLoadState('domcontentloaded')

    const iframe = page.locator('iframe[title="Compare Motor Insurance"]')
    await expect(iframe).toHaveCount(1)
    await expect(iframe).toHaveAttribute(
      'src',
      'https://script.google.com/macros/s/AKfycby6k_Dil711feWGK1WrOWzDKr-K8_5uKvvWg0gT-KqqFxpBxlyakZnlNJmSp8c-B339/exec'
    )
    const sandbox = await iframe.getAttribute('sandbox')
    expect(sandbox).toContain('allow-scripts')
    expect(sandbox).toContain('allow-forms')
    expect(sandbox).toContain('allow-same-origin')
    expect(sandbox).toContain('allow-popups')
    await expect(iframe).toHaveAttribute('allow', 'clipboard-write')
    await expect(iframe).toHaveAttribute('loading', 'lazy')

    const fallbackLink = page.getByRole('link', { name: /open IFRC's Get Covered page/i })'    await expect(fallbackLink).toBeVisible()
    await expect(fallbackLink).toHaveAttribute('target', '_blank')
    const rel = await fallbackLink.getAttribute('rel')
    expect(rel).toContain('noopener')
    expect(rel).toContain('noreferrer')
    await expect(fallbackLink).toHaveAttribute(
      'href',
      'https://sites.google.com/ifrcinsurance.com/ifrcinsuranceagencyinc/cover'
    )
  })

  test.fixme('compare flow streams plans, persists selection, and navigates to /apply', async ({ page }) => {
    // The plan picker (#get-ctpl) is no longer on the v1 landing page; re-enable once the compare flow has a new entry point.
    await mockCompareSuccess(page)
    await page.goto(ROUTE)
    await page.waitForLoadState('domcontentloaded')

    const getCtplSection = page.locator('#get-ctpl')
    const motorcycleCard = getCtplSection.locator('article').filter({ hasText: 'Motorcycle' }).first()
    await motorcycleCard.getByRole('button', { name: /get ctpl/i }).click()

    const resultsRegion = page.locator('#ctpl-plans')
    await expect(resultsRegion.getByText('FPG CTPL Motorcycle')).toBeVisible({ timeout: 10000 })

    // Select plan -> navigates to /apply and persists in sessionStorage
    await resultsRegion.getByRole('button', { name: /select plan/i }).first().click()
    await expect(page).toHaveURL(/\/DIRECT\/ctpl-insurance\/apply$/)

    const stored = await page.evaluate(() => sessionStorage.getItem('ctpl-insurance-storage-v2'))
    expect(stored).toBeTruthy()
    expect(stored).toContain('CTPL-MC-01')
  })

  test.fixme('compare error state shows message and retry button', async ({ page }) => {
    // The plan picker (#get-ctpl) is no longer on the v1 landing page; re-enable once the compare flow has a new entry point.
    await page.route('**/api/ctpl-insurance/compare-quote', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Upstream quote service unavailable' }),
      })
    })

    await page.goto(ROUTE)
    await page.waitForLoadState('domcontentloaded')

    const motorcycleCard = page.locator('#get-ctpl article').filter({ hasText: 'Motorcycle' }).first()
    await motorcycleCard.getByRole('button', { name: /get ctpl/i }).click()

    const resultsRegion = page.locator('#ctpl-plans')
    await expect(
      resultsRegion.getByRole('paragraph').filter({ hasText: /upstream quote service unavailable/i })
    ).toBeVisible({
      timeout: 10000,
    })
    await expect(resultsRegion.getByRole('button', { name: /retry/i })).toBeVisible()
  })

  for (const width of [390, 768, 1280]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`no horizontal overflow at ${width}px in ${theme} mode`, async ({ page }) => {
        await page.addInitScript((selectedTheme) => {
          localStorage.setItem('oi-ui-theme', selectedTheme)
        }, theme)
        await page.setViewportSize({ width, height: 844 })
        await page.goto(ROUTE)
        await page.waitForLoadState('domcontentloaded')

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }))
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth)
      })
    }
  }
})
