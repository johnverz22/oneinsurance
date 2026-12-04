# CTPL landing page — implementation plan

Target app: `ecommerce/` (Next.js 16, React 19, Tailwind v4, Zustand, TanStack Query)
Route: `/[agent-code]/ctpl-insurance`
Sources: CTPL mockup v1 (base, keeps its hero), CTPL mockup v2 (merged in), `CTPL-V1-IFRAME-HANDOFF.md` (UX designer), `ecommerce-v1` (API and behaviour reference), `ecommerce` travel-insurance landing (structural pattern).

---

## 0. Mockup source access and revision note

**Revision 3 (Post-Audit Update).** The v1 and v2 mockups (`/mockups/ctpl/landing-page?_canvas=1`, `/mockups/ctpl/landing-page-v2?_canvas=1`, and `/mockups/ctpl/benefits-v2/{slug}`) have been captured and audited against the initial implementation. This revision updates the plan for the **"Choose your CTPL plan"** section, the **Header CTA**, and the **Benefits detail routes** (`/[agent-code]/ctpl-insurance/benefits/[slug]`), and records the deferred backend/compliance items (live pricing endpoint, QRPh sample).

---

## 1. Scope

**In scope (this plan)**
- The CTPL landing page at `/[agent-code]/ctpl-insurance`, built from mockup v1 with v2's "Choose your CTPL plan" section merged in.
- The IFRC motor comparison iframe section (`#compare-motor`), per the UX handoff.
- The 7 vehicle-class rows linking via **"See full benefits"** (`<a>` / `Link`) to dedicated benefits pages at `/[agent-code]/ctpl-insurance/benefits/[slug]` (replacing the inline compare button and disclosure on the landing page).
- Live CTPL plan comparison (`useCtplCompare` + `PlanResults`) hosted on `/[agent-code]/ctpl-insurance/benefits/[slug]` (or triggered from there), handing off the selected plan into the persisted store for `/[agent-code]/ctpl-insurance/apply`.

**Out of scope / deferred to notes (listed in section 10)**
- The apply flow (plan details → vehicle → personal info → review → payment), invoice/certificate pages, proposal retrieval, Comprehensive quoting, OCR/ID upload.
- Static Oona sample prices (`₱290–₱1,500/year`) — prices must come from live API responses; no static fallback prices until/unless a dedicated pricing endpoint is provided.
- **QRPh sample block** (`UOS-DEMO-*` / `PAY ₱... using QRPh`) — deferred to notes/docs until a backend payment/QR endpoint exists and product/compliance confirms it.

---

## 2. Interpretation of the request (confirm before starting)

| # | What was asked | How this plan reads it |
|---|---|---|
| I1 | "Keep the first mockup's hero" | Hero layout, copy and art come from mockup v1 unchanged, except for the CTA change in I2. |
| I2 | "Put the Get CTPL button from v2 into v1 to replace the Read the FAQs CTA" | In the v1 hero, the "Read the FAQs" CTA is replaced by v2's **Get CTPL** button, anchored to `#get-ctpl`. The handoff's "Compare motor insurance" CTA stays and anchors to `#compare-motor`. |
| I3 | "Incorporate this Get CTPL section into the first mockup" | v2's vehicle-class product rows become a new `#get-ctpl` section on the merged page. |
| I4 | "Integrate compare plan from v2" | Each product row triggers a **live** CTPL plan comparison (v1 API). Results render inline under the rows. |
| I5 | "Check the pattern in the travel-insurance page" | Follow the travel landing structure: server layout + `Footer`, `Header` with revealed CTA, hero → form/selection → trust strip → coverage → how-it-works → FAQ, anchor-scroll with focus, FAQ accordion + JSON-LD. |

**Unverified assumption (CT-00-1):** the v1 hero contains a "Read the FAQs" secondary CTA and the handoff's "Compare motor insurance" CTA. The v1 mockup markup has not been read; this is inferred from your request and the iframe handoff only.

---

## 3. Final page composition

Order on the page (top to bottom). Items marked **v1** or **v2** come from that mockup; **new** is defined in this plan.

| # | Section | id | Source | Notes |
|---|---|---|---|---|
| 1 | `Header` | n/a | travel pattern + v1 | `currentProductSlug="ctpl-insurance"`, `customNavItems` (`#coverage`, `#how-it-works`, `#faqs`), `cta={{ label: 'See plans', href: '#plans' }}` (always visible, `.travel-header__cta` handles `.is-stuck` contrast). No journey stepper. |
| 2 | Hero | `hero` | v1 | `travel-one-hero--banner-background`, 4-image rotating `insurance-hero-banners`, CTAs: **Compare motor insurance** → `#compare-motor`, **See what's covered** → `#coverage`. |
| 3 | Insurer logos strip | `insurers` | v1 | 12-insurer auto-scrolling `ctpl-logo-marquee` inside `bg-ifrc-embed`, no caption. |
| 4 | Motor insurance comparison (iframe) | `compare-motor` | UX handoff | Bare iframe on `bg-ifrc-embed`, eyebrow `"Motor insurance comparison"`, sits **below insurer logos, above CTPL coverage**. |
| 5 | CTPL coverage | `coverage` | v1 | Centered header, 4 `landing-card travel-one-benefit` cards with masked SVG icon chips, closing claim-schedule note. |
| 6 | Choose your CTPL plan (vehicle classes) | `plans` | v2 | White section with alternating zebra rows (`ctpl-v2-product`). Each row has **one green CTA** (`<a>` / `Link`) **"See full benefits"** → `/[agent-code]/ctpl-insurance/benefits/[slug]`. No inline compare button, no selected ring, no static prices. |
| 7 | How to prepare for LTO registration | `how-it-works` | v1 | 3-step `travel-journey` timeline + LTO PDF guidance link. |
| 8 | Coverage Designed Around You & Claims Support | `coverage-designed-around-you`, `claims-support` | v1 | Sales & servicing team cards with Viber links and IFRC product/service links. |
| 9 | FAQ | `faqs` | v1 + v2 merged | Rounded-2xl bordered card, 2-column `<details className="travel-faq">` grid, JSON-LD. |
| 10 | `Footer` | n/a | layout | Rendered by `ctpl-insurance/layout.tsx`. |

> **UX flag:** the iframe is 1200px tall and sits above both coverage and Choose your CTPL plan. Keep the hero CTAs and always-visible header CTA (`#plans`) so users can jump past the iframe on mobile.

---

## 4. Decisions (resolved post-audit)

| ID | Decision | Resolution in Revision 3 | Notes / Change if |
|---|---|---|---|
| D1 | **Which compare endpoint?** | Use `POST /quote/motor/ctpl/compare-quote` and send the selected class as `ProductType` (confirmed in BFF route + mapper). | Backend says the new endpoint ignores `ProductType`, or per-class paths are the live ones. |
| D2 | **Where do plan results render?** | Move live CTPL comparison (`useCtplCompare` + `PlanResults`) off the landing page and onto **`/[agent-code]/ctpl-insurance/benefits/[slug]`** so the landing rows match the v2 mockup while preserving the live compare → `/apply` flow. | Team prefers an additional landing-page compare entry point. |
| D3 | **Prices on product rows.** | **Live prices only.** Do **not** hardcode v2's static illustrative Oona prices (`₱290–₱1,500/year`). Because there is no pre-compare pricing endpoint yet, omit static prices on the landing rows (and add a note on the benefits page until live quotes load or a pricing endpoint is provided). | Backend provides a dedicated live pricing endpoint per vehicle class. |
| D4 | **Testimonials from v1.** | Drop them. | Real, sourced testimonials are supplied. |
| D5 | **"See full benefits" action.** | Replace the row-level `"Get CTPL"` button + in-page disclosure with **one green `<a>` / `Link`** (`"See full benefits"`) per row navigating to `/[agent-code]/ctpl-insurance/benefits/[slug]`. | n/a |
| D6 | **Where "Select plan" goes.** | Persist selection, navigate to `/[agent-code]/ctpl-insurance/apply` (placeholder), keep `NEXT_PUBLIC_PRODUCT_CTPL` off in production until Phase 2. | An interim redirect to the v1 deployment is acceptable. |
| D7 | **Backend token env var.** | `BACKEND_TOKEN` | Ops confirms otherwise. |
| D8 | **Product flag.** | `NEXT_PUBLIC_PRODUCT_CTPL`, falling back to `NEXT_PUBLIC_PRODUCT_MOTOR`. | Shared flag is intentional. |
| D9 | **Mockup asset hosting.** | Self-hosted in `public/images/mockups/ctpl/` and `public/images/providers/`. | Never hotlink `developers.oneinsurance.shop` or Google Drive. |
| D10 | **Benefits route shape.** | **`/[agent-code]/ctpl-insurance/benefits/[slug]`** using `benefitPageSlug` already defined in `constants/ctpl/vehicle-classes.ts` (`motorcycle`, `private-car`, `ac-tourist-car`, `light-truck`, `taxi-puj`, `heavy-truck`, `pub-bus`). | n/a |
| D11 | **QRPh sample block on benefits pages.** | **Defer to notes/docs.** Do not render a live/payable QRPh sample until a backend QR/payment endpoint exists and product/compliance approves it. | Backend exposes a sandbox/live QRPh endpoint and compliance signs off. |
| D12 | **Section anchor & Header CTA.** | Follow the travel-insurance pattern: keep `#coverage` on the CTPL coverage section, use **`#plans`** for "Choose your CTPL plan" (matching `"← Back to plans"` on benefits pages), and update the Header CTA from `"Get CTPL"` → `#get-ctpl` to **`"See plans"` → `#plans`** (always visible, styled for `.travel-header.is-stuck`). | n/a |
| D13 | **Generic card overlays (classes 3–7).** | **Match the v2 mockup:** only **Motorcycle** and **Private Car** COC cards show the title, `CTPL ₱200,000.00`, model badge (`Honda Click 125i`), and sample policy number (`POL-2612 598 5368` / `POL-2612 598 5369`). Classes 3–7 (`ac-tourist-car`, `light-truck`, `taxi-puj`, `heavy-truck`, `pub-bus`) render the blank wavy gradient card without text overlays. | n/a |

---

## 5. Target file map

```
ecommerce/src/
  app/
    [agent-code]/ctpl-insurance/
      layout.tsx                      NEW   Footer shell + backend-offline gate
      page.tsx                        EDIT  server component; replaces HoldingPage stub
      benefits/[slug]/page.tsx        NEW   v2 benefits detail + live CTPL compare (D2, D5, D10)
      apply/page.tsx                  NEW   placeholder (D6)
    api/ctpl-insurance/
      compare-quote/route.ts          NEW   POST, starts comparison
      plans/route.ts                  NEW   GET ?cacheKey=, returns plans for one insurer
  components/ctpl-insurance/
    hero.tsx                          NEW   v1 hero
    insurer-strip.tsx                 NEW
    motor-comparison-embed.tsx        NEW   UX handoff iframe
    coverage-section.tsx              NEW
    get-ctpl-section.tsx              NEW   client; rows + results
    vehicle-class-row.tsx             NEW
    plan-results.tsx                  NEW   sort, provider filter, plan rows
    plan-row.tsx                      NEW   price, benefits disclosure, Select
    plan-row-skeleton.tsx             NEW
    info-strip.tsx                    NEW   v2 four cards
    faq-section.tsx                   NEW   accordion (extracted pattern)
  constants/ctpl/
    vehicle-classes.ts                NEW   7 classes + display copy
    faqs.ts                           NEW
  hooks/use-ctpl-compare.ts           NEW
  store/ctpl-insurance-store.ts       NEW
  types/ctpl-insurance.ts             NEW
  utils/mappers/ctpl-insurance/compare-quote.ts   NEW  payload builder
  lib/product-flags.ts                EDIT  D8
ecommerce/public/images/mockups/ctpl/ NEW   self-hosted mockup assets + README (CT-00-4)
ecommerce/docs/mockups/ctpl/          NEW   captured v1/v2 mockup reference (CT-00-1)
ecommerce/tests/ctpl-landing.spec.ts  NEW
```

---

## 6. Phase 0 — Prerequisites

### CT-00-1 Capture the mockup source and copy (blocking for UI tasks)
The mockups are external; the repo has no access to their source (section 0). Capture them from the live pages using one of:
1. **Network access:** allow `developers.oneinsurance.shop` so the canvas HTML (`/mockups/ctpl/landing-page?_canvas=1`, `/mockups/ctpl/landing-page-v2?_canvas=1`) and referenced CSS/JS/images can be fetched directly.
2. **Saved pages:** open each `?_canvas=1` URL in a browser, "Save page as, complete" (or copy view-source), and place the HTML plus asset folders in the project (suggest `ecommerce/docs/mockups/ctpl/v1/` and `…/v2/`, matching how `docs/mockups/travel-*.html` is stored).
3. **Fallback:** full-page screenshots at 390, 768 and 1280, light and dark. This fixes layout but not exact copy, class names or asset files.
- Record from each mockup: hero copy, CTA labels, art; insurer logos; coverage copy; the 7 vehicle-class rows (titles, subtitles, benefit bullets); the four info cards; FAQ text; any inline SVG/CSS-drawn elements (v2's cover tiles and price badges are CSS/SVG per its handoff).
- **Done when** every string and asset needed by section 3 rows 2, 3, 5, 6, 7 and 8 is in the repo as a reference, and the "unverified" markers in this plan are replaced with the captured values.

### CT-00-2 Confirm backend contract (blocking for API tasks)
Confirm with the backend owner:
1. D1: the live CTPL compare endpoint and whether `ProductType` selects the vehicle class.
2. Whether CTPL moved to flat snake_case like travel (`api_docs_latest/integration-findings.md`). Travel returns 422 for old shapes.
3. Realtime: still Reverb channel = `ClientRequestId`, event `.insurance.plan.received` with `cache_key`? Is there a `.insurance.plan.failed` equivalent?
4. Is a GET fallback (`/quote/compare?ClientRequestId=`) available for CTPL, as it is for travel?
5. Expiry date rule (same date next year vs. minus one day).
6. D7 token env var, and that `BASE_URL`, `NEXT_PUBLIC_REVERB_*` are set for the target environment.

### CT-00-3 Read the framework docs
`ecommerce/AGENTS.md` states this Next.js version has breaking changes. Read the relevant guides in `node_modules/next/dist/docs/` (server vs. client components, route handlers, metadata) before writing code.

### CT-00-4 Import mockup assets and record provenance (blocking for UI tasks)
- **Self-host, do not hotlink.** Copy the images/SVGs the page needs into `ecommerce/public/images/mockups/ctpl/` (travel already uses `public/images/mockups/travel-insurance/`), optimise them, and reference them with `next/image`. `next.config.ts` already allows `developers.oneinsurance.shop` in `remotePatterns`, but production should not depend on a `noindex` developer preview site staying up or keeping the same paths.
- **Provenance and rights:** the v2 handoff says v2 is a layout study of `shop.medicareplusinc.com`. Confirm every image (vehicle collage, product photos, insurer marks) is owned or licensed for production use before it ships; CSS/SVG-drawn tiles can be re-implemented instead of copied.
- Reuse existing assets where they already exist in the repo (`public/images/providers/*`, logos in `public/storage/img/`).
- Record the source and licence of each imported asset in a short `ecommerce/public/images/mockups/ctpl/README.md`.
- **Done when** no CTPL page asset points at `developers.oneinsurance.shop` and every imported file has a provenance line.

---

## 7. Phase 1 — Foundations (no visible UI)

### CT-01-1 Product flag and layout gate — S
- `lib/product-flags.ts`: `'ctpl-insurance': (process.env.NEXT_PUBLIC_PRODUCT_CTPL ?? process.env.NEXT_PUBLIC_PRODUCT_MOTOR) === 'true'` (D8).
- `ctpl-insurance/layout.tsx`, modelled on `travel-insurance/layout.tsx`: resolve agent code, render children + `<Footer agentCode />`. If `PRODUCT_FLAGS['ctpl-insurance']` is false render `<HoldingPage reason="product" … />`; if `process.env.BACKEND_OFFLINE === 'true'` render `<HoldingPage reason="backend" />` (parity with v1's layout).
- **Accept:** flag off → holding page; flag on → page renders inside the same shell and background tokens as travel (`bg-[#fcfdfb] dark:bg-[#1c1e1e]`).

### CT-01-2 Types — S
`types/ctpl-insurance.ts`: `CtplVehicleClass` (`'PRIVATECAR' | 'MOTORCYCLE' | 'LMT' | 'ACTC' | 'TPMB' | 'PTB' | 'HTPB'`), `CtplPlan` (fields used by v1 UI: `CarrierCode`, `CarrierPlanCode`, `CarrierProductCode`, `CarrierProductName`, `CarrierPlanDesc`, `DuePremium`, `GrossPremium`, `BeforeVatPremium`, `Premium`, `MainBenefits[{ BenefitDesc, Silimit, DefaultLimitDesc }]`), `CtplCompareInitResponse` (`ClientRequestId`, `SupportedCarrier`), `CtplPlanEvent` (`cache_key`). No `any`. Validate API responses with Zod at the BFF boundary.

### CT-01-3 Vehicle class constants — S
`constants/ctpl/vehicle-classes.ts`: code, display title, subtitle, image, benefit bullets (from CT-00-1). Port the 7 codes and titles from v1 `CTPL_PRODUCTS` (Private Cars, Motor Cycle, Light & Medium Truck, AC and Tourist Cars, Taxi/PUJ/Minibus, PUB and Tourist Bus, Heavy Truck and Private Bus). Mark which 4 are featured rows and which 3 go in the compact list (per v2). **No prices** (D3).

### CT-01-4 Compare payload builder — S
`utils/mappers/ctpl-insurance/compare-quote.ts`:
- Input: `vehicleClass`, `agentCode`. Output: the v1 payload (`Duration: '1'`, `EffectiveDate`, `ExpiryDate`, `IsCTPL: 'Y'`, `PolicyLobList: [{ ProductCode: 'MOTOR', PolicyRiskList: [{ ProductElementCode: 'R00004', IsPlateNoAvailable: 'Y' }] }]`, `ProductCode: 'MOTOR'`, `ProductType: vehicleClass`, `ProductVersion: '1.0'`, `AgentCode`, `Slug: 'ctpl-insurance'`), or the flat snake_case equivalent if CT-00-2 says so.
- **Fix a v1 bug:** v1 builds dates with `new Date().toISOString().split('T')[0]`, which returns *yesterday* for users in the Philippines between 00:00 and 08:00. Format dates in `Asia/Manila` instead.
- **Slug:** v1 sent `'motor-insurance'`; confirm the correct value with the backend (CT-00-2).
- **Accept:** unit-testable pure function; handles the Manila date edge case.

### CT-01-5 BFF routes — M
Follow ecommerce BFF conventions (`utils/server-side-axios-error-handler`, no direct upstream calls from the client).
- `POST /api/ctpl-insurance/compare-quote` → `${BASE_URL}/quote/motor/ctpl/compare-quote` (D1). Validate body with Zod (`vehicleClass` enum). Resolve agent code on the server via `resolveAgentCode` rather than trusting a client-supplied raw value. 60s timeout. Return upstream status and body.
- `GET /api/ctpl-insurance/plans?cacheKey=` → `${BASE_URL}/quote/compare/${cacheKey}`. Port v1's retry-with-backoff (3 attempts, retry on ECONNRESET, timeout, 5xx). **Validate `cacheKey` against `^[A-Za-z0-9_.:-]{1,128}$`** before interpolating; v1 interpolates it unchecked.
- Do **not** set `Access-Control-Allow-Origin: *` (v1's older routes do); same-origin only.
- Do **not** log request/response bodies (v1 logs full bodies, which contain personal data in later steps).
- **Accept:** 400 on bad input, upstream errors normalised through the shared handler, no PII in logs.

### CT-01-6 Realtime compare hook — M
`hooks/use-ctpl-compare.ts`, modelled on `hooks/use-travel-compare.ts`:
- API: `compare(vehicleClass)`, `status: 'idle' | 'loading' | 'partial' | 'ready' | 'error'`, `plans: CtplPlan[]`, `error`, `reset()`.
- Flow: POST init → read `ClientRequestId` → `getEcho().channel(id).listen('.insurance.plan.received', …)` → queue `cache_key`s → fetch up to 5 at a time via `/api/ctpl-insurance/plans` → append plans tagged with `CarrierCode`.
- **Dedupe** plans by `CarrierCode + CarrierPlanCode` (v1 appends without dedupe).
- Timers: hard timeout 30s with the "taking longer than expected" error when no plans arrived; 20s grace after the last plan, then close the channel and set `ready`.
- Cleanup on unmount and on starting a new comparison (leave the channel; do **not** call `pusher.disconnect()` on the shared Echo instance as v1 does, since other components may use it).
- If CT-00-2 confirms a GET fallback, add polling like the travel hook; otherwise document websocket-only.
- Error mapping: 422 → field-level message, 401/403 → "not available through this link" copy (v1 treats "agent"/"lob" errors this way), network error → retry prompt.
- **Accept:** unmounting mid-search leaves no open channels or timers; switching vehicle class cancels the previous search; no duplicate plan rows.

### CT-01-7 Store — S
`store/ctpl-insurance-store.ts` (Zustand, `persist` + `sessionStorage`):
- State: `selectedVehicleClass`, `clientRequestId`, `selectedPlan`, `carrierCode`, `duration {effectiveDate, expiryDate}`; actions `selectPlan`, `reset`.
- Use a **new storage key** (`ctpl-insurance-storage-v2`) with `version: 1` and a `migrate`, so stale v1-shaped sessions on the same origin never hydrate into this shape.
- Serialise dates as ISO strings (v1 stores `Date` objects through JSON and relies on revival).
- **Accept:** landing page does not reset a valid in-progress selection on every visit unless the user starts a new comparison.

---

## 8. Phase 2 — Page sections

**All UI tasks in this phase are blocked by CT-00-1 and CT-00-4; mockup-derived copy, class names and asset paths below are placeholders until those complete.**

Global rules for every section: Tailwind utilities + `cn()`, tokens from `globals.css` and `docs/ui-theme-design.md` (no new hex values); `.ui-form-field`, `btn-primary`, `btn-secondary` where applicable; **min 44px touch targets**; visible focus (`#006838` on light, white on dark surfaces); light and dark themes; `scroll-mt-20` on anchored sections; no horizontal page scroll at any width. Each UI task states layout at **sm (≤ 639), md (640–1023), lg (≥ 1024)**. Note the repo's `text-sm`/`text-xs` render at 16px; do not shrink labels.

### CT-02-1 Page shell — S
`page.tsx` as a **server component**: `await params`, `resolveAgentCode`, `generateMetadata` (title, description, canonical, Open Graph), skip link to `#main`, `<Header …/>`, `<main id="main" tabIndex={-1}>` composing the sections in section 3 order, and the FAQ JSON-LD script. Keep interactive pieces (`GetCtplSection`, `FaqSection`) as client islands.
- **Accept:** view-source shows hero, coverage and FAQ HTML (server rendered); metadata present; flag-off path still shows the holding page.

### CT-02-2 Hero (v1) — S
- Port v1 hero. Reuse the `travel-one-hero` structure and classes where the v1 mockup matches the travel hero; add `ctpl-one-hero` modifiers in `globals.css` only for differences.
- CTAs: primary **Get CTPL** (`btn-primary` look, arrow icon) → `#get-ctpl`; secondary **Compare motor insurance** → `#compare-motor`. "Read the FAQs" is removed per I2.
- Anchor clicks scroll smoothly and move focus to the first interactive element of the target (copy `scrollToForm` from the travel page; respect `prefers-reduced-motion`).
- **sm:** single column, CTAs full-width stacked, art below copy. **md:** CTAs inline, art scaled. **lg:** two-column copy/art as in v1.
- **Accept:** matches v1 at the three widths; both CTAs reach their sections; hero image uses `next/image` with `priority` and descriptive alt text.

### CT-02-3 Insurer logos strip (v1) — S
Insurer names/logos from `public/images/providers` (Malayan, Oona, Pacific Cross, etc.) per v1. Decorative logos get `alt=""` only if the insurer name is also present as text; otherwise real alt text.
- **sm:** wraps into a 2–3 column grid. **md/lg:** single row.
- **Accept:** no layout shift; dark-theme logo variants (`invertLogo` / `logoWhite` from `CARRIER_BRAND_COLORS`) applied.

### CT-02-4 Motor comparison embed (UX handoff) — M
`components/ctpl-insurance/motor-comparison-embed.tsx`, id `compare-motor`, `aria-labelledby="compare-motor-title"`. Render as a Server Component (plain JSX).
- Heading "Compare motor insurance" and intro "Review motor cover options from IFRC's partner insurers." (verbatim from handoff).
- Iframe, **attributes verbatim from the handoff**: `src` = the IFRC Apps Script `…/exec` URL, `title="Compare Motor Insurance"`, `sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"`, `allow="clipboard-write"`. Keep the URL in a named constant (consider an env var so staging and production can differ). Add `loading="lazy"` (below the fold; anchor jumps still work).
- Note below the frame (verbatim): the tool compares **comprehensive** motor insurance and does **not** provide a CTPL quote; fallback link "open IFRC's Get Covered page" → `https://sites.google.com/ifrcinsurance.com/ifrcinsuranceagencyinc/cover` with `target="_blank" rel="noopener noreferrer"`.
- Styling: the handoff's CSS module hardcodes `#f7f9f8`/`#171919`/`#006838`. Rebuild it with Tailwind and tokens so it works in **dark mode**. The Google-hosted content cannot be themed, so give the frame a light "card" surface with a border in dark mode rather than letting it float on charcoal. Frame: `block w-full max-w-5xl mx-auto border-0 h-[1200px]`; section `scroll-mt-24`.
- Heights: start at 1200px as specified; **test the full form and results on a phone before changing** (the handoff leaves frame scrolling at the browser default so long content stays reachable; do not add `scrolling="no"`). Auto-resize needs a message contract from IFRC, so it is out of scope.
- **sm:** frame full-bleed within section padding, inner scrolling reachable; **md/lg:** centred, max 64rem.
- **Accept:** heading/note/link text matches handoff; fallback link works with the frame request blocked; keyboard users can tab into the frame and to the fallback; no CSP is set in `next.config.ts` today, so nothing to authorise, but re-check DevTools for `frame-src` blocks if a CSP is added.

### CT-02-5 CTPL coverage (v1) — S
Benefit cards per v1. Follow the travel coverage card pattern (`rounded-lg border border-[#dfe7df] bg-white … dark:bg-[#262828]`).
- **sm:** 1–2 columns. **md:** 2 columns. **lg:** 3–4 columns as per v1.
- **Accept:** benefit amounts and legal references are copied from a compliance-reviewed source, not from memory (see risks R2).

### CT-02-6 Choose your CTPL plan section — vehicle classes (v2) — L
`get-ctpl-section.tsx` (can be a Server Component once compare moves to benefits), id `plans` (D12), centered header with eyebrow `"Compulsory motor insurance"`, heading `"Choose your CTPL plan"`, and subtitle `"Each cover is grouped by vehicle class, which is how CTPL premiums are set. Open a plan for its full benefits."`
- White section surface (`bg-white dark:bg-[#1c1e1e]`) with all 7 vehicle classes rendered as alternating zebra rows (`ctpl-v2-product`, `even:bg-[#fcfdfb] dark:even:bg-[#262828]`); no outer `#f7f9f8` box or extra row-list border.
- **COC card overlays (D13):** Only **Motorcycle** and **Private Car** show the title, `CTPL ₱200,000.00`, model badge (`Honda Click 125i`), and sample policy number (`POL-2612 598 5368` / `POL-2612 598 5369`). Classes 3–7 (`ac-tourist-car`, `light-truck`, `taxi-puj`, `heavy-truck`, `pub-bus`) render the blank wavy gradient card without text overlays.
- **Row CTA (D5):** Each row has **one green CTA** (`<Link>` / `<a>`) labelled **"See full benefits"** navigating to `/[agent-code]/ctpl-insurance/benefits/[slug]` (using `benefitPageSlug`). Remove the row-level `"Get CTPL"` compare button, the `"Selected"` badge/ring state, and the in-page disclosure.
- **Pricing (D3):** No static Oona sample prices (`₱290–₱1,500/year`) on landing rows.
- **sm:** rows stacked, card above text, link full-width. **md/lg:** alternating two-column row (`ctpl-v2-product`).
- **Accept:** matches v2 mockup composition; all 7 `"See full benefits"` links navigate to their corresponding `/[agent-code]/ctpl-insurance/benefits/[slug]` route; works by keyboard.

### CT-02-7 Plan results (hosted on benefits/[slug]) — L
`plan-results.tsx`, `plan-row.tsx`, `plan-row-skeleton.tsx`, id `ctpl-plans` rendered inside `/[agent-code]/ctpl-insurance/benefits/[slug]` (D2).
- Triggered from a live compare action on the benefits detail page (or auto-started on visit, per D2) via `useCtplCompare(vehicleClass)`.
- States: **loading** (3 skeleton rows + "Searching for the best plans for you…", `aria-live="polite"`), **partial** (plans streaming in, count updates, skeleton tail while more insurers respond), **ready**, **empty** ("No plans available for this vehicle class" with a "Back to plans" / retry action), **error** (message from the hook + Retry).
- Sort: lowest premium (default), highest sum insured (port v1 logic: premium = `DuePremium || GrossPremium || BeforeVatPremium || Premium`; max sum insured = max `Silimit` across `MainBenefits`). Provider filter via chips/checkbox group using `COMPANIES` for names.
- Plan row: insurer logo/name, plan name, top 3 benefits (`DefaultLimitDesc` or `Php {Silimit}` formatted `en-PH`), live premium (use the ecommerce currency util, no inline `toLocaleString`), expandable "Full benefits" disclosure (`aria-expanded`/`aria-controls`), **Select plan** button.
- **sm:** filters in a collapsible sheet/disclosure, rows stacked. **md:** filters above the list, rows two-column. **lg:** 248px filter rail left (same width as the travel filter rail) + list.
- **Accept:** results never cause horizontal scroll; screen reader announces result count once per update, not per plan; premium formatting consistent with travel plan cards.

### CT-02-12 Benefits detail page (`/[agent-code]/ctpl-insurance/benefits/[slug]`) — M
`src/app/[agent-code]/ctpl-insurance/benefits/[slug]/page.tsx` (D2, D5, D10):
- Static/dynamic route matching the 7 `benefitPageSlug` values (`motorcycle`, `private-car`, `ac-tourist-car`, `light-truck`, `taxi-puj`, `heavy-truck`, `pub-bus`); unknown slugs call `notFound()`.
- Page structure (mirroring `/mockups/ctpl/benefits-v2/{slug}`):
  1. `"← Back to plans"` link → `/[agent-code]/ctpl-insurance#plans`.
  2. Vehicle class `h1` + italic/gold subtitle.
  3. Insurance / Certificate of Cover visual (Motorcycle & Private Car reuse the styled COC card; classes 3–7 use `sedan.webp` + `"Certificate of cover"` card overlay with `SAMPLE · 0000 0000`).
  4. **Pricing & QRPh note (D3, D11):** Do **not** render static Oona sample prices or a fake payable QRPh sample block until dedicated backend endpoints and compliance sign-off exist. Display live pricing once `useCtplCompare` returns quotes (or a note that live insurer quotes are fetched below).
  5. `"Features and benefits"` section + Benefits table (Death / permanent disability — `₱200,000`, No-fault indemnity — `₱30,000`, Other injuries — per schedule, Property damage — not covered).
  6. Eligibility bullets, Validity and usage bullets, How to claim paragraph, What it does not cover paragraph.
  7. Live CTPL compare section (`PlanResults`, CT-02-7) so users can compare live insurer quotes for that vehicle class and click **Select plan** → `/[agent-code]/ctpl-insurance/apply`.

### CT-02-8 Select plan → hand-off — M
On **Select plan**: `store.selectPlan(plan, carrierCode, vehicleClass, clientRequestId, duration)` then `router.push('/${agentCode}/ctpl-insurance/apply')` (D6).
- Duration: effective date = today (Manila), expiry = +1 year (confirm rule, CT-00-2).
- `apply/page.tsx` placeholder: redirects back to `/[agent-code]/ctpl-insurance` if the store has no selected plan; otherwise shows the selected plan summary and a "Next step coming soon" state using `HoldingPage` styling.
- **Accept:** selection survives refresh within the session; direct navigation to `/apply` without a plan redirects; flag stays off in production until the apply flow exists.

### CT-02-9 Information strip (v2) — S
Four cards: who can use it, how to use it, validity, claims. Sage section background with white cards in light mode; use `#262828` cards in dark mode (do not just invert).
- **sm:** 1 column (or 2×2 if copy is short). **md:** 2×2. **lg:** 4 columns.
- **Accept:** copy comes from CT-00-1 and the no-fault amount (₱15,000 vs ₱30,000 discrepancy flagged in the v2 handoff) is **not** hardcoded unless confirmed; prefer wording that defers to the plan's schedule of benefits.

### CT-02-10 FAQ — M
`faq-section.tsx` (client): extract the accordion from the travel page (same classes, `aria-expanded`/`aria-controls`, hash deep-linking, 2-column desktop split, "show all" on mobile). Merge v1's 5 FAQs and v2's FAQ content, de-duplicated, in `constants/ctpl/faqs.ts`. JSON-LD `FAQPage` generated from the same array in the server page.
- **sm:** single column, first 5 + "Show all N questions". **md:** single column, all. **lg:** two independent columns.
- **Accept:** each FAQ answer is on the compliance-review list; deep links `#<faq-id>` open the item; no duplicate JSON-LD.

### CT-02-11 Header integration — S
`Header` props: `agentCode`, `currentProductSlug="ctpl-insurance"`, `customNavItems={CTPL_NAV_ITEMS}` (`#coverage`, `#how-it-works`, `#faqs`), `cta={{ label: 'See plans', href: '#plans' }}` (no `ctaRevealPast`, so the CTA is always visible; D12). Per `AGENTS.md`, header CTAs must use the `travel-header__cta` class via the `cta` prop, never anchor-specific CSS selectors, so `.travel-header.is-stuck` contrast updates cleanly on scroll in light and dark mode. Do not pass `currentStep`/`onOpenRetrieveModal` (travel-only journey and proposal retrieval).
- **Accept:** CTA is visible immediately and maintains legible contrast on the sticky green bar in light and dark; in-page nav links `#coverage`, `#how-it-works`, `#faqs` stay on `/[agent-code]/ctpl-insurance` with scroll-spy active; products menu highlights CTPL.

---

## 9. Phase 3 — Quality, accessibility, SEO

### CT-03-1 Tests — M
`tests/ctpl-landing.spec.ts` (Playwright, alongside `landing-page-scroll.spec.ts`):
- Hero **Get CTPL** → `#get-ctpl`; **Compare motor insurance** → `#compare-motor`; no "Read the FAQs" CTA in the hero.
- Iframe has the exact `src`, `title`, `sandbox`, `allow`; fallback link has `target="_blank"` and `rel="noopener noreferrer"` and works when the frame URL is blocked via route interception.
- Compare flow with **mocked** BFF routes: loading skeletons → partial → ready; empty and error states; **Select plan** navigates to `/apply` and the store persists.
- No horizontal overflow at 390, 768 and 1280 widths, light and dark.
- If the repo has (or adds) a unit-test runner, add tests for the payload builder (Manila date edge case) and the hook's dedupe/timeouts. Do not add a new runner just for this without agreement.

### CT-03-2 Accessibility — S
- One `h1` (hero); section headings `h2`; skip link works.
- Reduced motion: smooth-scroll and the journey animation (if reused) respect `prefers-reduced-motion`.
- Colour is never the only state signal (selected row, filter chips).
- Axe pass at the three widths; iframe is keyboard reachable and has a unique title.

### CT-03-3 SEO — S
`generateMetadata`, canonical URL honouring the agent-code route, FAQPage JSON-LD, meaningful image alts. Confirm whether the affiliate `[agent-code]` variants should canonicalise to the primary agent code (follow what travel does).

### CT-03-4 Docs and config — S
- Add the CTPL landing to `ecommerce/AGENTS.md` and `CLAUDE.md` (route table, flag, BFF routes).
- Document env vars: `NEXT_PUBLIC_PRODUCT_CTPL`, `BASE_URL`, token var (D7), `NEXT_PUBLIC_REVERB_*`, `BACKEND_OFFLINE`, optional embed URL var.
- Verify: `npm run lint`, `npm run build` (TypeScript validation), Playwright spec.

---

## 10. Notes backlog — v1 integration not covered by the mockups

These exist in `ecommerce-v1` and are **not** in the mockups provided. They are deliberately not planned here.

| Area | v1 reference | Note |
|---|---|---|
| Comprehensive quoting | landing toggle, vehicle cascade (`/api/motor-insurance/vehicle-data/*`, `comprehensive/*` routes), sum insured | The UX handoff routes comprehensive comparison to the IFRC iframe, so likely not needed natively. Confirm. |
| Apply flow (6 steps) | `products/motor-insurance/avail`, `components/ctpl-insurance/*` | Plan details, vehicle registration, personal info, review, payment. Needs its own mockups and design specs. |
| Full quote | `/api/motor-insurance/ctpl/full-quote` | Payload is InsureMo-shaped (`PolicyCustomerList`, `PolicyLobList`). Check whether the backend moved to the flat contract. |
| Issue quote and payment | `ctpl-payment-step.tsx`, `/api/motor-insurance/ctpl/issue-quote` | New app's payment layer still has v3.0 shims "until health/CTPL migrate"; CTPL needs the Hosted Checkout path. Error route `payment-error` exists in v1, check what travel uses. |
| Post-payment pages | `motor-insurance/invoice`, `certificate` | Not in mockups. Travel has issuance/policy pages as a template. |
| Proposal retrieval | `motor-proposal-search.tsx`, `/api/motor-insurance/ctpl/load-quote` | Travel has `ProposalRetrieveDialog` and a proposal state guard (`utils/proposal-loader.ts`) to reuse. |
| ID upload / OCR | `IdUploadComponent` | Travel already has `id-upload.tsx` and OCR assets in the new app. |
| Mobile bottom nav | v1 `MobileProductNav` | Not part of the new design system. |
| Testimonials / "Ask an Expert" | v1 landing | Dropped (D4); "Ask an Expert" had no handler. |
| v2 QRPh sample block | `/mockups/ctpl/benefits-v2/{slug}` | Deferred (D11): mockup shows a dynamic `UOS-DEMO-*` reference and `PAY ₱... using QRPh` block. No QRPh sample/payment endpoint exists yet; requires backend endpoint + product/compliance sign-off before rendering as payable. |
| v2 Pre-compare live pricing | `/mockups/ctpl/landing-page-v2`, `benefits-v2/{slug}` | Deferred (D3): mockup shows static Oona sample prices (`₱290–₱1,500/year`). Live prices must come from an API endpoint; until a dedicated per-class pricing endpoint exists, omit static prices on landing rows and display live quotes from `useCtplCompare` on `benefits/[slug]`. |
| Legacy per-class CTPL routes | `/api/ctpl-insurance/*` | Appear superseded; confirm before porting (D1). |

---

## 11. Risks

| ID | Risk | Mitigation |
|---|---|---|
| R1 | The v1 and v2 mockup markup and assets have not been read, and the source sits on an external site the repo cannot reach. Hero, coverage, product rows, info cards, FAQ and imagery are unverified. | CT-00-1 and CT-00-4 block all UI tasks; replace every "unverified" marker with captured values before building. |
| R8 | Mockup imagery may be derived from a third-party reference site (v2 is a layout study of `shop.medicareplusinc.com`) or hotlinked from a preview host. | CT-00-4: self-host, confirm rights, record provenance. |
| R2 | Legal/regulatory copy (CTPL requirement basis, benefit limits, the ₱15,000 vs ₱30,000 no-fault figure, "Licensed by…" lines) is unverified. v2 states its figures are illustrative samples. | Compliance review before launch; prefer backend-provided limits to hardcoded numbers. |
| R3 | Backend contract for CTPL may have changed to flat snake_case, as travel did. | CT-00-2 before CT-01-4/01-5. |
| R4 | Websocket-only delivery has no fallback if Reverb is down. | Polling fallback in CT-01-6 if the backend supports it; otherwise clear timeout error and retry. |
| R5 | Embedding a third-party Google Apps Script. It can change or block framing, and a loaded iframe does not prove the form rendered. | Always show the fallback link; follow the handoff's staging checks; ask IFRC to review hosting if framing is restricted. |
| R6 | A long iframe above the primary action may hurt conversion on mobile. | Hero and header CTAs; raise ordering with the designer. |
| R7 | Production exposure before the apply flow exists leads to a dead end after **Select plan**. | D6: keep the flag off in production until Phase 2. |

---

## 12. Suggested order and sizing

1. CT-00-1, CT-00-2, CT-00-3, CT-00-4 (parallel; CT-00-1 and CT-00-4 depend on getting access to the mockup pages; all four are blocking)
2. CT-01-1 → CT-01-2 → CT-01-3 → CT-01-4 → CT-01-5 → CT-01-6 → CT-01-7
3. CT-02-1, CT-02-11 (shell), then CT-02-2, 02-3, 02-4, 02-5 (static sections, parallelisable)
4. CT-02-6 → CT-02-7 → CT-02-8 (core interaction), CT-02-9, CT-02-10
5. CT-03-1 … CT-03-4

Rough size: S ≈ half day, M ≈ 1 day, L ≈ 2 days. Total ≈ 11–13 developer days, excluding the blocked mockup capture and backend confirmations.

## 13. Definition of done

- Landing page matches the merged v1/v2 mockup at sm/md/lg in light and dark; no horizontal scroll.
- All mockup-derived copy and assets are self-hosted in `public/` with recorded provenance (CT-00-4); no external hotlinks remain.
- Hero CTAs (**Compare motor insurance** → `#compare-motor`, **See what's covered** → `#coverage`) and Header CTA (**See plans** → `#plans`) work and maintain contrast across `.travel-header.is-stuck`.
- `#plans` renders all 7 vehicle classes in alternating `ctpl-v2-product` rows (overlays on Motorcycle & Private Car only; blank gradient cards on classes 3–7), each with a single green **"See full benefits"** `<Link>` to `/[agent-code]/ctpl-insurance/benefits/[slug]`.
- `/[agent-code]/ctpl-insurance/benefits/[slug]` renders the v2 benefits content (with live-pricing & QRPh notes per D3/D11) and hosts the live compare flow (`PlanResults`) for that vehicle class.
- Iframe section matches the UX handoff and the fallback works with the frame blocked.
- Live compare returns de-duplicated plans for each of the 7 vehicle classes; loading, partial, empty and error states verified.
- **Select plan** persists the selection and routes to `/apply`; flag remains off in production until the apply flow ships.
- Build and Playwright spec pass; docs and env vars updated; legal/compliance copy signed off.