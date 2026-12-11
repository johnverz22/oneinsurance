# Travel insurance revision: multi-traveller party types

**Repo:** `johnverz22/oneinsurance` → `ecommerce/` (Next.js 16, React 19, Zustand, TanStack Query, zod 4, Tailwind 4)
**Contract:** `travel-updates/travel-fe-contract.md` (last changed 11 Dec 2026 13:42) and change notes Step 1–8. Notes 7 (age-group check) and 8 (optional lead for Individual) are folded in below; see D14, D15 and Phase 9.
**Companion docs:** [Post-payment issuance spec](travel-post-payment-issuance-spec.md) · [Plans display mockup](https://claude.ai/artifact/UWYNDycphBCJSRehNp7Szz) (LG plans page, SM cards, chosen-plan premium summary)
**Status:** Phases 0–8 built. Revised 11 Dec 2026 for change notes 7 and 8: the age-group check is built (Phase 9, T9.1–T9.3), the optional lead for Individual is **not** built yet (T9.4–T9.6). Sample values throughout; no real customer data.

---

## 1. Goal and scope

Revise the travel journey so every search carries a **party type** and a **per-traveller list**, and every screen from plan cards to payment prices and displays travellers individually where the backend does.

**In scope (this document)**

1. Step 1 (Get quote): cover image, traveller count, party type, lead traveller, traveller table, auto age group.
2. Compare: new request body, per-traveller plan cards, view-only cards.
3. Step 3 (Traveller info / KYC): locked birth dates, fixed principal, per-traveller add-ons, new full-quote request.
4. Review and Payment: group-aware totals and breakdown, shared premium summary card.
5. Every PDF generator (quote PDF now; policy PDFs are refactored here, wired in the issuance doc).
6. A minimal guard so a paid group never errors or offers payment again before the issuance work lands.

**Out of scope (see issuance doc)**: `202` / SSE / resume polling, `partially_issued`, `payment_underpaid`, `issue_unconfirmed`, per-traveller policy rows and one policy page per individual.
**Also out of scope**: the compare SSE stream (backend go-ahead still pending; websocket plus polling stays), Pacific Cross redirect plans (removed, §6.5), admin app.

---

## 2. Decisions log

| # | Decision | Source |
|---|---|---|
| D1 | Oona follows the backend shape: for Individual ×2+, Oona is one shared quote and one total. Malayan splits into one policy per traveller. | Answer 1 |
| D2 | Lead radio is shown for every multi-traveller party. A child can never be the lead, in any party type. **Superseded for Individual by D15:** the radio becomes optional there. Family and Group still need exactly one lead. | Answer 2, note 8 |
| D3 | Age group is derived on the **departure date**, never typed. | Answer 3 |
| D4 | Traveller details are part of **Step 1**; the journey stays five steps. **As built:** a single traveller is entered on the landing form (lead card). Two or more travellers go to a dedicated Step 1 page, `/[agent-code]/travel-insurance/travelers` (title "Travellers", stepper label "Traveler(s)"), which holds the traveller table and then continues to `/plans` (legacy `/travellers` redirects to `/travelers`). This replaces the inline-table assumption A1. | Answer 4, as built |
| D5 | Birth dates are collected in Step 1 and carried, locked, into Step 3 (KYC). | Answer 5 |
| D6 | Family and Group are identical in the UI. Every party needs **at least one adult**. | Answer 6 |
| D7 | Plan-card UI is designed by us (mockup linked above). View-only cards are shown. The chosen plan appears in the premium card with the per-traveller breakdown. | Answer 7 |
| D8 | Pacific Cross static (external-link) plans are excluded. | Answer 8 |
| D9 | Add-ons are chosen **per traveller**. | Answer 9 |
| D10 | This revision stops at full-quote and pay. Issuance, SSE and per-individual policy pages live in the second document. | Answer 10 |
| D11 | Each individual gets a separate policy page after issuance. | Latest answer |
| D12 | All PDF generators carry the revision. | Latest answer |
| D13 | The get-quote page gets the cover image panel (`quote-filipina-traveller.webp`). | Latest answer |
| D14 | Before compare, the FE calls the age-group check (`POST /api/v1/travel/travellers/age-groups/validate`, through our BFF). A row with `age_group_is_valid: false` blocks. An insurer missing from a row's `insurable_by` only warns (its plans will be view-only). Anything else, and any `429`/`503`/network failure, never blocks. This replaces "the FE derives the age group and nobody checks it". | Note 7 |
| D15 | For an **Individual** party the lead is optional: send `is_lead` on one traveller or on none. With none (or several) marked, **row 0 is the lead**. Family and Group are unchanged (exactly one lead, `is_lead` on every traveller). | Note 8 |

### Assumptions to confirm (built as written unless you object)

| # | Assumption | If wrong |
|---|---|---|
| A1 | **Superseded by D4 (as built: separate `/travellers` page).** Original assumption: traveller table renders **inline** in Step 1, below Travellers/Party type, replacing the "Lead traveller" card when count ≥ 2. The Step-1 mockup's "Back to trip details / Continue to plans" screen is used as the **visual reference** for the table, not as a separate screen. | Add a second view inside `trip-details-form.tsx`; T2.4 and T2.5 change, nothing else. |
| A2 | The stepper label for step 1 stays "Trip details"; only the **section heading** becomes "Traveller(s)". | Edit `JOURNEY_STEPS[0]` in `components/layout/header.tsx` and `TRAVEL_JOURNEY_STEPS[0]` in `constants/travel-journey.ts`. |
| A3 | Caps: min 1 (Individual), min 2 (Family/Group), max **10** (existing cap; API allows 20). One constant, `MAX_TRAVELLERS`. | Change the constant. |
| A4 | The ⋮ row handle in the mockup is **not built**. Rows are not reorderable; the lead is moved to position 0 automatically on submit. | Add drag reorder in T2.4. |
| A5 | Email is **required for the lead only**; optional for other travellers (contract: a member without email is issued with the lead's). | Keep `z.string().email()` for all in T5.2. |
| A6 | Infants (<1) are labelled `child` (contract accepts only `adult` or `child`) and are **not blocked**; Malayan returns view-only cards. Over-75 are labelled `adult`, also not blocked. | Add hard blocks in T1.2. |
| A7 | The interim post-payment guard (T6.3) is acceptable until the issuance doc ships. | Hold payment for groups behind a flag instead. |
| A8 | Oona has no view-only fields on its cards, so the FE does not age-validate it itself. Since note 7 the age-group check reports `insurable_by` per traveller, which covers Oona: an Oona gap shows as a warning (D14). Backend behaviour at full-quote for Oona over 75 is still open (§9). | n/a |

---

## 3. Contract summary (what the FE must honour)

| Area | Rule |
|---|---|
| Compare request | `party_type` (`individual` \| `family` \| `group`) and `travellers[]` (1–20). Family and Group: exactly one `is_lead: true`, and `is_lead` on every traveller (a missing one is a `422` on `travellers.N.is_lead`). Individual: `is_lead` optional, on one traveller or none; with none or several marked, row 0 is the lead. Per traveller only `date_of_birth` (`YYYY-MM-DD`, before today), `age_group` (`adult` \| `child`), `is_lead`. `traveler_count` and `principal_date_of_birth` are gone (422 if sent alone). One traveller must be `individual`. |
| `age_group` | Stored as sent at compare, **not validated there** and never used for price. FE derives it, and since note 7 checks it with the age-group endpoint (below) before compare. |
| Age-group check | `POST /api/v1/travel/travellers/age-groups/validate`, same body as compare. Per traveller: `age_group_is_valid`, `age_group.expected`, `insurable_by[]`, per-insurer `age_group`/`is_valid`; top level: `insurers[]`, `insurable_by[]`, `not_checked`. Limit **30 checks a minute per client IP**. `422` carries `errors` or only `message` (gateway refused). |
| Plan cards (Malayan) | Adds `party_type`, `traveller_premiums[]` (`index`, `is_lead`, `age_group`, `age`, `age_band{min_age,max_age}`, `premium`, `is_insurable`), `is_view_only`, `view_only_reason`. Oona cards have none; missing `is_view_only` means false. |
| View-only | Show price and reason, **no Buy button**. Full-quote refuses it with 422 on `plan_code`. `traveller_premiums[].index` is **zero-based**; the built-in reason text says "Traveller(s) 0", so the FE builds its own sentence. |
| Add-ons | `coverages[]`: `is_included: true` = in base plan; `is_included: false` + `addon_code` = switchable; `is_included: false` + `addon_code: null` = shown, not selectable. One switch per `addon_code`. Choice is per traveller. Codes: `covid19`, `hazardous_sports`, `sports_equipment`, `cruise`. Only Oona has add-ons today. |
| Full-quote | Same traveller **count, order and birth dates** as compare. Principal applicant = **traveller 0 = compare lead** (for an Individual party without a marked lead, row 0 is the lead; on a Malayan card anyone else as principal is a `422`). `selected_addons` per traveller. Never add an add-on price client-side; charge `data.premium.amount`. |
| Group answer | Individual ×2+ on Malayan: `data.quotes[]`, one quote per traveller, `data.premium.amount` = total paid once, `data.proposal_number` = lead's. Tell a group from a single quote by the presence of `data.quotes`. Never use a member's own proposal number. |
| Pay | Charge `data.premium.amount` against `data.proposal_number`, once. |

Full-quote 422 keys the UI must map: `travellers.N.date_of_birth`, `travellers.N.is_principal_applicant`, `travellers.N.selected_addons`, `plan_code`, `travellers` (count), plus ordinary field errors.

---

## 4. Domain rules

### 4.1 Age group (guide screenshot + contract)

| Age on **departure date** | Label sent | Malayan Travel Master | Note |
|---|---|---|---|
| < 1 | `child` | Not insurable → view-only | Guide calls this "Infant"; contract has no infant value. |
| 1–17 | `child` | Insurable | |
| 18–75 | `adult` | Insurable | |
| 76+ | `adult` | Not insurable → view-only | |

- Completed years: `differenceInYears(departure, dob)` with both parsed as **local dates from `YYYY-MM-DD` strings** (`parseISO`). Birth dates are stored as strings, never as `Date`, to avoid the timezone shift and the existing Date reviver in the store.
- Departure date empty: age group shows "—", submit is blocked with "Choose a departure date first".
- Departure date changes: all age groups recompute live; lead and adult rules re-run.
- Age-group check (note 7): the derived group is verified by the backend before compare, see §6.2a. The check is the authority; the FE derivation stays so the UI is instant.
- Dev-time check: when `traveller_premiums[].age` returns, `console.warn` if it differs from the FE-derived age (catches departure-date drift).
- The guide screenshot is cut off after "Adult". If more rows exist (senior bands, Schengen), send the full image.

### 4.2 Party type and count

| Count | Party type allowed | Behaviour |
|---|---|---|
| 1 | Individual only (select disabled, helper text) | Shows the single **Lead traveller** card (birth date + read-only age group). No table, no lead radio. |
| 2–10 | Individual, Family, Group | Shows the **Traveller table** with lead radio. |

- Picking Family/Group while count is 1 bumps count to 2.
- Reducing count to 1 resets party type to Individual with an inline note.
- Family and Group render identically and send different `party_type` values only.
- Individual ×2+: one policy **per traveller** (Malayan), paid once. Family/Group: one policy for all.

### 4.3 Lead and ordering

- Exactly one lead, who must be an adult (≥ 18 on departure).
- Default lead: first adult row. If the lead becomes a child (DOB edit or departure change), auto-reassign to the first adult and show "Lead changed to Traveller N". No adult at all: block with "At least one traveller must be 18 or older on the departure date."
- On submit `normalizeTravellerOrder()` moves the lead to index 0, others keep entry order. **That order is canonical** for compare, plan cards, Step 3 cards, full-quote and all summaries. Numbering ("Traveller 1…") always follows canonical order.
- **Individual ×2+ (note 8, D15):** the lead picker is optional. The quote is paid and resumed under the lead's proposal number, the resume code goes to the lead's email, and a traveller without an email is issued with the lead's, so row 0 is still the main contact. If no lead is marked, treat row 0 as the lead in the UI and ask for their email in Step 3.
- **Family and Group:** unchanged, exactly one lead.
- **Row order never changes after compare.** If row 0 changes between compare and full-quote, Malayan's principal-applicant and birth-date checks fail.
- **Open (§9, Q6):** with no lead marked, row 0 may be a child. Until backend confirms that is acceptable, the FE puts the **first adult** at row 0 when an Individual party sends no lead (same normalisation as today), so a child is never the main contact.

### 4.4 Plan eligibility and Oona

- Malayan cards carry `traveller_premiums` and view-only data; Oona cards do not.
- Oona is never split, never shows a breakdown, shows "1 shared policy for N travellers" when N ≥ 2.
- Pacific Cross is never listed.

---

## 5. Data model

```ts
// src/types/travel-insurance/travellers.ts  (new)
export type PartyType = 'individual' | 'family' | 'group'
export type AgeGroup = 'adult' | 'child'

export interface TravellerEntry {
  id: string            // client uuid, React key only, never sent
  dateOfBirth: string   // 'YYYY-MM-DD'
  isLead: boolean
}

export interface TravellerView extends TravellerEntry {
  index: number         // canonical position, 0 = lead
  age: number | null    // on departure; null if departure unset or dob invalid
  ageGroup: AgeGroup | null
}
```

**`travelInsuranceSchema`** (`types/travel-insurance/travel-insurance-request.ts`)
- Remove `travelType`, `dateOfBirth`, `noOfAdults`, `noOfChildren`.
- Add `partyType: z.enum(['individual','family','group'])`, `travellers: z.array(...).min(1).max(MAX_TRAVELLERS)`.
- Refinements: one traveller ⇒ individual; family/group ⇒ ≥ 2; exactly one lead; lead is an adult on departure; at least one adult; every DOB a valid past date.
- Keep the return-date and terms refinements.

**Store** (`store/travel-insurance-store.ts`)
- `travelDetails` gets `partyType` and `travellers`; the four removed fields are dropped.
- Bump persist `version` to **2** with `migrate`: v1 `{noOfAdults, noOfChildren, dateOfBirth, travelType}` becomes one lead traveller from `dateOfBirth` plus anonymous placeholders only when v1 had a populated `travelersInfo`; otherwise reset `travelDetails.travellers` to a single empty lead. Never invent birth dates.
- Remove `coverageOption.selectedAddonBenefits`. Add-ons move to each `travelersInfo[i].selectedAddons: string[]`.
- Add derived selectors in a new `store/travel-selectors.ts`: `selectTravellerViews`, `selectCounts` → `{ adults, children, total }`, `selectIsMultiTraveller`, `selectIsMalayanIndividualGroup`.
- `resetAvailForm` also clears `travelersInfo` and per-traveller add-ons.
- `idFilesStore` (module `Map<number, …>`) stays keyed by canonical index; clear it whenever canonical order or count changes.

**Consumers of the removed fields** (from repo grep; every one is in a task below)

| File | Uses | Task |
|---|---|---|
| `components/travel-insurance/trip-details-form.tsx` | all four | T2.x |
| `store/travel-insurance-store.ts` | initial state, reviver, rehydrate | T1.5 |
| `utils/mappers/travel-insurance/init-compare-quote.ts` | count + DOB | T3.1 |
| `app/[agent-code]/travel-insurance/plans/page.tsx` | `totalTravellers` | T4.x |
| `app/[agent-code]/travel-insurance/quote/page.tsx` | adults/total, seed, principal, plan type | T5.x |
| `app/[agent-code]/travel-insurance/review/page.tsx` | adults/total | T6.1 |
| `app/[agent-code]/travel-insurance/payment/page.tsx`, `issuance/page.tsx`, `policy/page.tsx` | counts/type | T6.2, issuance doc |
| `components/travel-insurance/travel-sticky-bar.tsx` | traveller count | T2.7 |
| `utils/mappers/travel-insurance/full-quote.ts` | `NoOfAdults`, `TravelType`, `mainDob` | T5.5 |
| `utils/proposal-loader.ts` (≈ lines 760–860) | hydrates counts, DOB, type | T6.4 |
| `utils/generate-quote-pdf.ts` | counts / type | T7.1 |

---

## 6. Screen specs

Breakpoints: **SM** < 640 · **MD** 640–1023 (Tailwind `sm:`/`md:`) · **LG** ≥ 1024 (`lg:`). Follow `AGENTS.md`: tokens only (no arbitrary colours), `.ui-form-field`, 44 px touch targets, 2 px `#006838` focus outline, dark-mode pairs for every surface.

### 6.1 Get-quote page: cover image panel

Reference: `get-quote-mockup-*.png`.

- Asset: copy `quote-filipina-traveller.webp` (768×1152, ~53 KB) to `public/images/travel-insurance/quote-cover.webp`.
- New component `components/travel-insurance/quote-cover-panel.tsx`, used by `TripDetailsForm` when `variant !== 'modal'` (the Modify-search modal stays form-only).
- Content: logo glyph, **Get a quote**, "Tell us where you’re going. Start your travel insurance journey with your trip details.", three icon rows (Your destination, Your travel dates, Who’s travelling), footer "For air travel only. Benefits and eligibility vary by plan and provider."
- Image: `next/image` with `fill`, `priority`, `sizes="(min-width:1024px) 420px, 100vw"`, `object-fit: cover`, `object-position: 50% 35%`, `alt=""` (decorative). Overlay gradient from ~55 % to ~85 % dark green so white text keeps **≥ 4.5:1** at every crop; verify against the lightest sky region.
- Layout: **LG** two columns, panel ≈ 420 px fixed + form `minmax(0,1fr)`, panel stretches to form height, rounded outer card. **MD** panel becomes a 200 px banner above the form with title and subtitle overlaid, bullets hidden. **SM** 140 px banner, title only.
- The panel is identical in light and dark mode; the form side uses card tokens.
- Respect the existing sticky header offset and the `travel-one-hero` section above the form; do not duplicate the hero headline. If the hero and panel both say "Get a quote", change the hero CTA copy only after design sign-off.

### 6.2 Step 1: trip details form

Order: Trip type → From / Destination → Dates → **Traveller(s)** (count + party type) → Lead card **or** Traveller table → Terms → Find plans.

- **Travellers** stepper (1–`MAX_TRAVELLERS`) and **Party type** select (Individual, Family, Group), side by side from MD, stacked on SM. Helper text under party type: Individual "Each traveller gets their own policy." Family/Group "One policy covers everyone, with the lead as policyholder."
- **Lead traveller card** (count = 1): Birth date (`YYYY-MM-DD` with calendar button) and read-only Age group field (same chrome as the mockup, greyed, `aria-readonly`). Error copy: "Enter the traveller’s birth date", "Birth date must be in the past".
- **Traveller table** (count ≥ 2), header "Travellers (N)" with Party type shown at right:

| Column | Behaviour |
|---|---|
| No. | Display position (entry order while editing, canonical after submit). |
| Lead | Radio group (`role="radiogroup"`, label "Lead traveller"). Disabled with tooltip "A lead must be 18 or older" when the row is a child or has no valid DOB. |
| Birth date | Text/date input, `YYYY-MM-DD`, calendar button, `max` = yesterday. |
| Age group | Read-only: `Adult · 62 yrs` / `Child · 8 yrs` / "—". Outside 1–75 adds a neutral hint "Some plans may be view only". `aria-live="polite"` so changes are announced. |
| Remove (×) | Disabled at the minimum for the party type. Removing the lead promotes the first adult. |

  Footer: **+ Add traveller** (disabled at max with tooltip). Count input and table rows are one source of truth (`travellers.length`).
- **SM**: each row becomes a card: header row with "Traveller N", Lead radio and remove; birth date full width; age group beneath. **MD/LG**: table.
- Validation summary above the submit button; field errors inline with `aria-describedby`; focus moves to the first invalid row.
- Submit (`Find plans`): validate with the zod schema → `normalizeTravellerOrder` → age-group check (§6.2a) → `updateTravelDetails` → `resetAvailForm()` if travellers changed → route to `/plans`.
- **As built:** one traveller submits from the landing form; two or more route to `/travellers` (button "Set up travellers"), which has the table and a "Continue to plans" button. Same rules and components (`traveller-table.tsx`).
- **Lead column for Individual (note 8, not built yet):** show the radio as optional, with helper "Optional. If you don't pick one, Traveller 1 is the main contact." Drop the "Exactly one traveller must be the lead" error for Individual. Family/Group keep the required radio.

### 6.2a Age-group check (note 7)

Code: `utils/travel/age-group-check.ts` (`interpretAgeGroupValidation`, `validateTravellerAgeGroups`), BFF `app/api/travel-insurance/age-groups/validate/route.ts`, tests `age-group-check.test.ts`.

| When | Behaviour |
|---|---|
| Leaving Step 1 (landing submit for one traveller, "Continue to plans" on `/travellers`) | Await the check; block on rows with `age_group_is_valid: false`; otherwise continue. |
| A birth date, age group, departure date, trip type or destination changes | Re-run after a **450 ms** pause; abort the previous request so only the latest call counts. Landing form (one traveller) and `/travellers` both do this. |

| Response | UI |
|---|---|
| Row `age_group_is_valid: false` | Block. Error on that row's age group: "At 30 on departure, this traveller is an Adult." (from the failing insurer's `age_group.expected`). Compare does not start until every row passes. |
| Insurer missing from a row's `insurable_by` | Warn, don't block: "Malayan plans will be view-only for Traveller 2." |
| Top-level `insurable_by` empty | Warn: "No plan can be bought for this party." |
| `insurers` empty | Warn: "No insurer serves this trip." |
| Insurer `is_valid: false`, `not_checked`, `429`, `503`, `404`, any 5xx, network error | **Never block.** Skip the check and let the customer continue to compare. |
| `422` with `errors` | Show on the matching row (`travellers.N.date_of_birth` → row N+1 birth date, `travellers.N.age_group` → row N+1 age group). |
| `422` with only `message` | Show the message in the form banner. |

Rate limit: 30 checks a minute per client IP. Our BFF forwards the browser's `X-Forwarded-For` so customers do not share the server's IP; backend still has to confirm it honours that header (§9, Q5). The 450 ms debounce plus abort keeps a normal user far below the limit.

### 6.3 Compare and plan cards

Reference: mockup artboards **Plans page · LG**, **Plan cards · SM**.

Trip summary bar (below header): route, dates, party type chip, then one chip per traveller: `Traveller 1 · Lead · 62 yrs · Adult`. "Edit trip" opens the Modify-search modal (which contains the same Step-1 form without the cover).

Card variants (view-model, §T4.2):

| Variant | Price block | Extra |
|---|---|---|
| **Malayan · Individual ×2+** | Pill "N policies · paid once", total, "Total for N travellers", CTA "Choose this plan →" | Breakdown strip "Price per traveller": one row per traveller (name + Lead badge, `Adult/Child · age · age band a–b`, amount). Over 4 travellers: first 3 rows plus "Show all N travellers". On SM the strip is a disclosure, collapsed by default. |
| **Malayan · single traveller** | Total, "Total for 1 traveller", CTA | No breakdown. |
| **Malayan · Family / Group** | Total, "One policy for N travellers", CTA | No breakdown. |
| **Oona (any party)** | Total, "1 shared policy" (N ≥ 2) or "Total for 1 traveller", CTA | Add-on hint "N optional add-ons, chosen per traveller". |
| **View-only (any)** | "View only" tag (amber), muted **Indicative total**, no CTA, "Can’t be purchased" | Reason box (see below). Breakdown rows still shown for Individual ×2+; the offending row reads "Not insurable · priced on band a–b". |

**View-only reason**: built by the FE from `traveller_premiums` where `is_insurable === false`: "Traveller 1 (62 yrs) is outside the ages this plan insures (1–30). The price uses the nearest age band, for viewing only." Multiple travellers are joined ("Travellers 1 and 3 …"). Fall back to `view_only_reason` only if no flagged row exists. Never print the backend's zero-based "Traveller(s) 0" text.

Behaviour:
- Sort/filter use the card total. **View-only cards always sort after purchasable cards**, whatever the sort key, so an unbuyable plan never tops "Lowest price".
- Result line: "3 plans match your trip · 1 view only".
- All cards view-only: banner "None of these plans can insure every traveller. Check the birth dates and travel dates, or edit your trip." with an Edit trip button.
- Compare sheet (`plan-compare.tsx`): view-only plans may be added for benefit comparison, but their Choose button is replaced by "View only".
- Choosing a plan stores `selectedPlan` (card, including `traveller_premiums`) and routes to Step 3. A view-only card can never be chosen (guard in `handleSelectPlan`).
- Amounts are decimal strings; sums use integer cents. In dev, assert that the breakdown sums to the card total; if not, hide the breakdown and log.

### 6.4 Step 3: Traveller info (KYC)

- Cards: one per canonical traveller, heading `Traveller N · Lead · Adult` (Lead only on index 0).
- **Birth date: pre-filled and read-only** with helper "From your search. To change it, go back to Step 1 and compare again." and an **Edit travellers** link (T5.7).
- **Principal applicant is fixed** (traveller 0, the lead). Remove the "Make principal" radio and the `principalIdx` state. "Same as principal" copy buttons for address, email and mobile stay on travellers 1+.
- **Add-ons per traveller** inside each card, only when the selected plan has switchable `addon_code` rows (Oona today). One switch per code; rows under the code are listed as "what it covers". Copy: "Priced when your quote is created." No client-side price.
- Email: required for the lead; optional for others (A5) with helper "Optional. We’ll use the lead’s email." Mobile required for everyone.
- Right rail (LG) / bottom sheet (SM, via `travel-sticky-bar.tsx`): the shared **Premium summary** (§6.6).

### 6.5 Pacific Cross removal

Delete the static-plan branch in `plans/page.tsx` (`staticPlansFor`, `normalizeStaticPlan`, the three JSON imports, `PACIFIC` logo size, the `redirectUrl` / "via … secure site" UI and the `window.open` branch). Leave the JSON files and `PACIFIC_CROSS_STATIC_PLANS` flag untouched (flag defaults off) with a comment pointing at this decision.

### 6.6 Premium summary card (shared)

New `components/travel-insurance/premium-summary.tsx` for Step 3, Review and Payment. Reference: mockup artboard **Chosen-plan premium summary**.

- Header: "Your plan · {Party type} × N", plan name, insurer, "N policies, paid once" / "1 shared policy".
- Malayan Individual ×2+: one line per traveller (`Traveller N · Lead`, `Adult · 62 yrs · age band a–b`, amount).
- Oona / Family / Group: traveller lines without amounts; per-traveller add-on chips under each name (`COVID-19, Cruise`), "No add-ons" otherwise.
- Total row. Before full-quote the label is **Estimated total** (Malayan) or **Base premium** (Oona, add-ons not priced). After full-quote it is **Total** and comes from `data.premium.amount`; per-traveller amounts come from `data.quotes[].premium`.
- If full-quote total differs from the card total, show a "Price updated" note once and use the full-quote total.
- Money via integer-cents helpers; never `parseFloat` sums.
- SM: collapsed into the existing sticky bar (total + "View breakdown" sheet).

### 6.7 Review and Payment

- Review: replace "Plan & add-ons × {total}" with the summary component; traveller review cards show Lead badge and age group; add-ons per traveller.
- Payment: amount is `apiData.DuePremium` (= group total, `data.premium.amount`) and reference `apiData.ProposalNo` (= lead's proposal). Never a member's premium. Payment summary uses the premium component. Billing prefill stays the lead (`PolicyCustomerList[0]`).
- Interim guard (T6.3) until the issuance doc ships.

---

## 7. API and BFF changes

| Route | Change |
|---|---|
| `POST /api/travel-insurance/init-compare` | Body passes through unchanged (it already forwards). Add pass-through of an optional `Idempotency-Key` header. |
| `POST /api/travel-insurance/age-groups/validate` (BFF, new) | Proxies the compare body to `/travel/travellers/age-groups/validate` with the backend token and the caller's `X-Forwarded-For`. Relays upstream status and body unchanged (`422`, `429`, `503` included). |
| `GET /api/travel-insurance/compare-quote` (BFF) | Keep `FULL_QUOTE_SUPPORTED_INSURERS`. Map the new card fields. Fix add-on row classification (T3.3). |
| `POST /api/travel-insurance/full-quote` | Forward body as today. Pass through `Idempotency-Key`. Resume token handling unchanged and must keep working for a group (`data.proposal_number` is the lead’s). |
| Issue / resume routes | Unchanged here; see issuance doc. |

Compare request example (Individual ×2, lead first):

```json
{
  "origin_country": "PH",
  "destination_countries": ["JP"],
  "trip_type": "single",
  "departure_date": "2026-12-20",
  "return_date": "2026-12-23",
  "party_type": "individual",
  "travellers": [
    { "date_of_birth": "1964-03-12", "age_group": "adult", "is_lead": true },
    { "date_of_birth": "2018-02-20", "age_group": "child", "is_lead": false }
  ],
  "agent_code": "AGT-0001",
  "slug": "travel-insurance"
}
```

Compare 422 → UI mapping: `party_type` / `travellers` → generic "Check your travellers" banner (should be unreachable); `travellers` "Exactly one traveller must be the lead." → scroll to table; `travellers.N.date_of_birth` → inline on row N+1 "Birth date must be before today"; `travellers.N.is_lead` (Family/Group only, note 8) → on row N+1 "Choose a lead traveller". Gateway errors (`{ message }` only) show the message.

---

## 8. Tasks

Conventions: **Size** S ≤ ½ day, M ≈ 1 day, L ≈ 2 days. **Dep** lists prerequisite task ids. Every task ends with `npm run lint` clean and `npx tsc --noEmit` clean. Test names are suggestions.

### Phase 0: Preparation

- [x] **T0.1 Test tooling** (S)
- Add `vitest` + `@vitest/coverage-v8` (dev deps; none exists today), `vitest.config.ts` with the `@` alias, scripts `test`, `test:e2e`.
- Add `playwright.config.ts` with three projects: `sm` (390×844), `md` (768×1024), `lg` (1280×900); `baseURL` from `PLAYWRIGHT_BASE_URL`. Existing `tests/*.spec.ts` must still pass.
- Done when: `npm test` runs an example test; `npx playwright test --list` shows three projects.

- [x] **T0.2 Fixtures** (S)
- Create `tests/fixtures/travel/`: compare cards (Malayan Individual ×2, view-only lead 78, Oona card with add-on rows, Family card), full-quote 201 (single and group with `quotes[]`), full-quote 422 variants, resume `resumable` group. Derive from `travel-fe-contract.md` examples (sample values only).
- Done when: fixtures typed against the new types once T4.1/T5.5 land.

- [x] **T0.3 Rollout flag** (S) · `lib/feature-flags.ts`
- Add `TRAVEL_MULTI_TRAVELLER` from `NEXT_PUBLIC_TRAVEL_MULTI_TRAVELLER` (default on). When off, Step 1 hides count/party controls beyond one Individual traveller, so production can ship the work dark until the issuance document is also live (§10).

### Phase 1: Domain core

- [x] **T1.1 Age utilities** (S) · new `src/utils/travel/age.ts`
- `ageOn(dobIso, onIso)`, `deriveAgeGroup(dobIso, departureIso)`, `isInsurableMalayan(age)` (1–75), `ageBandLabel`.
- Tests (`age.test.ts`): exact 18th birthday on departure = adult; day before = child; 17y364d; infant 0; age 1; 75 vs 76; leap-day birthdays; departure empty returns null; invalid dates.

- [x] **T1.2 Traveller rules** (M) · new `src/utils/travel/travellers.ts` · Dep T1.1
- `MAX_TRAVELLERS`, `minTravellers(party)`, `reconcilePartyAndCount`, `ensureLead` (auto-reassign), `normalizeTravellerOrder`, `validateTravellerSet` (returns keyed errors: `travellers.N.dateOfBirth`, `travellers.lead`, `travellers.adult`, `travellers.count`), `toCompareTravellers`, `countAdultsChildren`.
- Tests: one traveller forces individual; family with 1 bumps to 2; lead becomes child → reassigned; no adult → error; lead moves to index 0 with stable order of others; max cap; every error key.

- [x] **T1.3 Money helpers** (S) · new `src/utils/travel/money.ts`
- `toCents(str)`, `fromCents`, `sumDecimalStrings`, `formatPHP` (wrap existing `utils/currency`).
- Tests: `0.1 + 0.2` style sums, 2-dp rounding, string inputs with commas rejected.

- [x] **T1.4 Types and schema** (M) · `types/travel-insurance/travellers.ts` (new), `travel-insurance-request.ts` · Dep T1.2
- Add types in §5; replace `travelType/dateOfBirth/noOfAdults/noOfChildren` in `travelInsuranceSchema` with `partyType/travellers` and the refinements; add `selectedAddons: z.array(z.string())` to `personalInfoSchema`; relax non-lead email (A5) through `validateTravellers`, not the base schema.
- Done when: schema tests cover each refinement.

- [x] **T1.5 Store v2 and selectors** (M) · `store/travel-insurance-store.ts`, new `store/travel-selectors.ts` · Dep T1.4
- Initial state with one empty lead traveller, `partyType: 'individual'`.
- Remove Date reviver/rehydrate branches for `travelDetails.dateOfBirth`; keep departure/return and `travelersInfo` dates.
- Persist `version: 2` with `migrate` (§5). `resetAvailForm` clears `travelersInfo`, `idFilesStore`.
- Remove `selectedAddonBenefits` from `CoverageOptionSchema`/initial state.
- Tests: migration from a v1 blob; selectors for counts; reset behaviours.

### Phase 2: Step 1, get quote

- [x] **T2.1 Cover panel** (M) · new `quote-cover-panel.tsx`, `trip-details-form.tsx`, asset copy · Dep none
- Implement §6.1. `variant="modal"` renders no panel.
- Done when: SM/MD/LG match the mockups; white text passes 4.5:1 over the whole crop; no layout shift (image has reserved space); dark mode unchanged.
- E2E: panel visible at LG, banner at MD/SM, absent in the Modify-search modal.

- [x] **T2.2 Count and party type controls** (M) · `trip-details-form.tsx` (replace `adults`/`children` state ~L212) · Dep T1.2, T1.5
- Stepper + party select with the §4.2 rules and helper texts; remove the adults/children toggle (`travellers-toggle` field key ~L62).

- [x] **T2.3 Single-traveller lead card** (S) · `trip-details-form.tsx` (~L1022) · Dep T1.1
- Birth date + read-only age group; "Lead traveller" label per mockup 1; error copy.

- [x] **T2.4 Traveller table** (L) · new `components/travel-insurance/traveller-table.tsx` · Dep T1.2, T2.2
- §6.2 table/cards, add/remove, lead radio, live age group with `aria-live`, keyboard operable, SM card layout.
- Tests (component or E2E): add/remove respects min/max; child row’s lead radio disabled; changing departure date updates ages; tab order; screen-reader labels (`Traveller 2 birth date`).

- [x] **T2.5 Submit, validation, normalisation** (M) · `trip-details-form.tsx` `handleSubmit` (~L350–400) · Dep T1.2, T1.4, T2.4
- Replace the old DOB check and `payload` build (`noOfAdults`, `dateOfBirth`) with `partyType`/`travellers`; run `normalizeTravellerOrder`; reset plan state when travellers changed; focus first error.
- Done when: the old "must be 18" lead rule is gone; a child-only party is blocked; a lead aged 17 is impossible to select.

- [x] **T2.6 Modify-search modal** (S) · `modify-search-modal.tsx`, `trip-details-form.tsx` · Dep T2.5
- Modal shows the same traveller controls, prefilled from the store; saving re-runs compare and clears plan/KYC state as needed.

- [x] **T2.7 Step labels and counts** (S) · `layout/header.tsx`, `travel-sticky-bar.tsx`, `utils/trip-summary.ts`, `trip-summary-modal.tsx` · Dep T1.5
- Replace `noOfAdults + noOfChildren` with `selectCounts().total`; add party type to the trip summary; apply A2.

### Phase 3: Compare

- [x] **T3.1 Init-compare mapper** (S) · `utils/mappers/travel-insurance/init-compare-quote.ts` · Dep T1.2
- New `InitCompareQuoteRequest` with `party_type`, `travellers[]`; drop `traveler_count` and `principal_date_of_birth`; build from canonical order; `age_group` derived at call time from departure date; send DOBs as the stored strings (no `toISOString` round trip).
- Tests: exact JSON for Individual ×1, ×2, Family ×3, Group ×4; annual trip keeps `trip_type`; return-destination handling unchanged.

- [x] **T3.2 Compare hook errors** (S) · `hooks/use-travel-compare.ts` · Dep T3.1
- Surface 422 keyed errors (`error.errors`) to the form/modal per §7. Keep websocket plus polling untouched (SSE is out of scope).
- Tests: 422 with `travellers.1.date_of_birth` maps to row 2.

- [x] **T3.3 Compare BFF mapping** (M) · `app/api/travel-insurance/compare-quote/route.ts` · Dep T4.1
- Pass `party_type`, `traveller_premiums`, `is_view_only`, `view_only_reason` into each mapped plan (`PartyType`, `TravellerPremiums`, `IsViewOnly`, `ViewOnlyReason`).
- Fix add-on classification: `is_included === true` → main benefit; `is_included === false` with `addon_code` → add-on group; `is_included === false` with null `addon_code` → "optional, not selectable" row (new flag `IsSelectable: false`). Stop treating `is_optional` as the discriminator.
- Keep `FULL_QUOTE_SUPPORTED_INSURERS`.
- Tests: fixture mapping for Malayan, view-only and Oona add-on rows.

- [x] **T3.4 Header pass-through** (S) · `init-compare/route.ts`, `full-quote/route.ts`
- Forward `Idempotency-Key` when present.

### Phase 4: Plans

- [x] **T4.1 Plan types** (S) · `types/plan.ts` · Dep T0.2
- Extend `InsurancePlanSchema` with optional `PartyType`, `TravellerPremiums[]`, `IsViewOnly`, `ViewOnlyReason`; extend benefit schema with `IsSelectable`. Missing `IsViewOnly` ⇒ false.

- [x] **T4.2 Plan view-model** (M) · new `utils/travel/plan-view-model.ts` · Dep T1.3, T4.1
- `buildPlanViewModel(plan, travellers, partyType)` returns variant (`malayan-individual-group` | `total-only` | `oona-shared` | `view-only`), total, rows (canonical order, names `Traveller N`), policy-count label, view-only sentence (§6.3), `purchasable`.
- Tests: the four variants, sum equals total, multiple flagged travellers wording, fallback to `view_only_reason`, >4 travellers truncation flag.

- [x] **T4.3 Plan card UI** (L) · `plans/page.tsx` card block (~L520–600), new `components/travel-insurance/plan-card-breakdown.tsx`, `plan-card-skeleton.tsx` · Dep T4.2
- Implement §6.3 variants; amber tokens must exist in `globals.css` (add `--warn-*` tokens rather than hard-coding `#fff4e5/#b45309/#7c2d12`); view-only cards have no button element at all.
- SM disclosure for the breakdown (`<details>` or button with `aria-expanded`).

- [x] **T4.4 Sorting, filters, compare grid, empty states** (M) · `plans/page.tsx` (`filteredPlans` ~L257), `plan-compare.tsx`, `plan-filter-sidebar.tsx`, `plan-filter-sheet.tsx` · Dep T4.2
- View-only sink rule; result count text; all-view-only banner; compare sheet "View only" in place of Choose; `totalTravellers` from selectors.

- [x] **T4.5 Remove Pacific Cross** (S) · `plans/page.tsx`
- §6.5. Done when no static plan or redirect path is reachable and lint shows no unused imports.

- [x] **T4.6 Plan selection handoff** (S) · `plans/page.tsx` `handleSelectPlan` (~L294) · Dep T4.2
- Refuse view-only; store card incl. `traveller_premiums`; clear per-traveller add-ons when the plan changes.

- [x] **T4.7 Responsive and accessibility pass** (M) · Dep T4.3, T4.4
- Verify SM/MD/LG against the mockup; view-only conveyed by text, not colour alone; breakdown readable by screen readers as a list ("Traveller 1, lead, adult, 62 years, 326 pesos"); contrast ≥ 4.5:1 on amber surfaces and muted text.

### Phase 5: Step 3, traveller info

- [x] **T5.1 Seed travellers** (M) · `quote/page.tsx` (~L134–165) · Dep T1.5
- Build `travelersInfo` from canonical `travellers` (count, order, DOB, `isPrincipalApplicant` only on index 0). Drop adults/children logic and `isRealDob`. If saved `travelersInfo` no longer matches (count/DOB/order), rebuild and keep only contact/ID fields where the index and DOB are unchanged.

- [x] **T5.2 Traveller card** (L) · `traveller-card.tsx` · Dep T5.1
- Locked DOB with helper and Edit link; remove principal radio and `isAdult` min/max logic; heading with Lead/age group; per-traveller add-on switches; non-lead email optional (A5); keep "same as principal" copy actions.

- [x] **T5.3 Validation** (S) · `utils/traveller-form.ts` · Dep T1.2
- `validateTravellers(travellers, rules)` without the `adults` argument; delete `isAdultAt`; keep a defensive check that each DOB equals the canonical DOB. Update `quote/page.tsx` callers (~L199–209).
- Tests: DOB mismatch, lead email required, non-lead email optional, per-traveller errors keyed `i.field`.

- [x] **T5.4 Premium summary component** (M) · new `premium-summary.tsx`, `travel-sticky-bar.tsx` · Dep T4.2
- §6.6. Used on `quote`, `review`, `payment`.

- [x] **T5.5 Full-quote request mapper** (M) · `utils/mappers/travel-insurance/full-quote.ts` · Dep T1.2, T5.1
- `date_of_birth` from the locked canonical string; `is_principal_applicant` only for index 0; `selected_addons` per traveller from `t.selectedAddons`; send travellers in canonical order; derive `NoOfAdults/NoOfChildren` from ages.
- Tests: exact request JSON for Individual ×2 (Malayan) and Family ×3 (Oona with mixed add-ons); order and DOBs identical to the compare request.

- [x] **T5.6 Full-quote response and errors** (L) · `full-quote.ts`, `policy-types.ts`, `quote/page.tsx` (~L278–330), `app/data/mutations/full-quote-request.ts` · Dep T5.5
- Types: `party_type`, `quotes[]`, `issue_unconfirmed`, `issue_incomplete_since`, `age_group`.
- `isGroupResponse(data)` ⇔ `Array.isArray(data.quotes)`.
- `igwFullQuoteToPolicyData`: `ProposalNo` = `data.proposal_number` (lead), `DuePremium/GrossPremium` = `data.premium.amount`, new `PartyType` and `GroupMembers: { proposalNo, premium, travellerIndex }[]`; one `PolicyRisk` per traveller as today.
- 422 mapping (zero-based key → "Traveller N+1"): `travellers.N.date_of_birth` → banner "Birth date for Traveller N no longer matches your search" + **Go back and compare again**; `travellers.N.selected_addons` → inline on that card; `plan_code` → "This plan can’t be purchased for your travellers" + back to plans; `travellers.N.is_principal_applicant` → log + generic message (should be unreachable); other keys → existing field mapping.
- Done when: a group response stores the lead’s proposal number and total, never a member’s.

- [x] **T5.7 Edit travellers navigation** (S) · `quote/page.tsx`, `traveller-card.tsx`
- "Edit travellers" returns to Step 1 (modal or landing) with a confirm: "Changing travellers re-compares plans and clears the details you’ve entered for changed travellers."

### Phase 6: Review, payment, guard, resume

- [x] **T6.1 Review page** (M) · `review/page.tsx` (~L292–330, 679–690, 872) · Dep T5.4, T5.6
- Replace adults/total maths and the "× total" line with the premium component; traveller cards show Lead/age group/add-ons; total from `apiData.DuePremium`.

- [x] **T6.2 Payment page** (S) · `payment/page.tsx` (~L133–215, 440) · Dep T5.4, T5.6
- Confirm every amount and the reference come from `apiData` (group total, lead proposal). Replace the summary with the premium component. Add a test that a group payment request amount equals `data.premium.amount` and never a member’s.

- [x] **T6.3 Interim post-payment guard** (S) · `issuance/page.tsx`, `payment/page.tsx` · Dep T5.6
- If the stored quote is a group (`GroupMembers.length > 1`) the issuance page must: treat issue `200` with `data.quotes[]` as success and show the **first** policy plus "N policies issued, details below"; treat `202`, `409 issue_in_progress|request_in_progress|issue_unconfirmed|payment_underpaid` and `502 partially_issued` as "Payment received, being processed" (no error toast, no retry, **never a Pay button**); never render a payment CTA once a payment reference exists.
- This is replaced entirely by the issuance doc. Remove with that work.

- [x] **T6.4 Resume hydration** (M) · `utils/proposal-loader.ts` (~L760–860, 1044–1058), `components/travel-insurance/proposal-retrieve*.tsx` · Dep T1.5, T5.6
- Hydrate `partyType` and canonical `travellers` (+ derived age groups) from the resumable response for single quotes (`data.travellers`) and groups (`data.quotes[].travellers[0]`, lead = member whose proposal number equals `data.proposal_number`; lead to index 0).
- Fill `travelersInfo` including per-traveller `selected_addons`; masked ID numbers stay display-only.
- `completed` and `paid_not_issued` groups route to issuance (issuance doc).
- Tests: resume fixture for single, group; missing X-Resume-Token path.

### Phase 7: PDFs

- [x] **T7.1 Quote PDF** (L) · `utils/generate-quote-pdf.ts` (traveller section ~L359; premium ~L676, ~L856) · Dep T5.6
- Header: party type and "N travellers". Traveller section: one block per traveller with Lead badge, age group, age band; add-ons per traveller (Oona). Premium section: Malayan Individual ×2+ → per-traveller lines, total, "N policies, paid once"; others → total, "1 shared policy / policy for N travellers". Group proposal references: lead proposal number as the reference; member numbers listed as "Policy references" when present.
- Page breaks: a traveller block never splits across pages; the premium table repeats its header on a new page.
- Tests: snapshot of text content via the existing helpers for Individual ×1, ×2, Family ×3; manual visual check of A4 pagination at 1, 2, 5 and 10 travellers.

- [x] **T7.2 Policy PDFs refactor** (L) · `utils/generate-policy-pdfs.ts` (`PolicyDocData` ~L29, `downloadCoverageSummary` ~L416, `downloadReceipt` ~L446) · Dep T5.6
- `PolicyDocData` becomes **per policy** (`policyNo`, `proposalNo`, `certificateNumbers[]`, `travellers[]`, `premium` = that policy’s premium) plus `payment: { reference, total, paidAt, method }` and `group?: { policies: {policyNo, premium, travellerName}[], total }`.
- **Coverage summary**: one PDF per policy (filename `coverage-summary-{policyNo}.pdf`), listing that traveller(s) with age group and eCOC number.
- **Receipt**: one receipt per payment (single `payment.reference`): total paid, then per-policy lines for a group. Never one receipt per member.
- Keep jsPDF layout helpers; add `Row`/`Field` support for multi-policy tables with pagination.
- Wiring to the policy pages and download menus is in the issuance doc (§ per-policy pages). This task delivers the generators and their unit tests with fixture data.

### Phase 8: QA and rollout

- [x] **T8.1 E2E matrix** (L) · `tests/travel-multi-traveller.spec.ts` · Dep all
- Mock `init-compare`, `compare-quote`, `full-quote` with `page.route` using T0.2 fixtures. Run at SM, MD and LG.
- Scenarios: (1) Individual ×1: lead card only, compare body has one lead; (2) Individual ×2: table, lead change, child cannot be lead, plans show breakdown and "2 policies", Step 3 DOBs locked, full-quote body order/DOBs/per-traveller add-ons correct, group response total used for payment; (3) Family ×3 and Group ×4: min 2, ≥ 1 adult enforced, single total; (4) lead 78 → view-only card, no Buy button, reason names Traveller 1; (5) all view-only banner; (6) Pacific Cross absent; (7) full-quote 422 `travellers.1.date_of_birth` shows the compare-again banner; (8) interim guard: group `202` shows processing, no Pay button; (9) departure date change flips an age group at the 18th-birthday boundary; (10) cover image present at LG, banner at MD/SM.

- [x] **T8.2 Accessibility and visual QA** (M) · Dep T8.1
- Keyboard-only run of Step 1 → Step 3; screen-reader pass on the traveller table and breakdown; zoom to 200 %; dark mode; reduced motion. Confirm amber and muted text contrast.

- [x] **T8.3 Stage verification** (S)
- Backend rule: new IGW must be deployed on stage **before** OI or every compare fails. Confirm with the backend team, then run T8.1 scenarios 1–4 manually against stage with a Malayan ×2 individual search and one Family search. Tell the backend team when done (per README step 5).

### Phase 9: Change notes 7 and 8 (11 Dec 2026)

- [x] **T9.1 Age-group check client and BFF** (M) · `utils/travel/age-group-check.ts`, `app/api/travel-insurance/age-groups/validate/route.ts`
- Interpreter and fetch wrapper per §6.2a; BFF relays status and forwards `X-Forwarded-For`. Tests in `age-group-check.test.ts` cover block, warn, empty `insurable_by`/`insurers`, `429`/`503`, `422` with and without `errors`.

- [x] **T9.2 Wire the check into Step 1** (M) · `trip-details-form.tsx`, `travellers/page.tsx`
- Await on submit; debounced (450 ms) and abortable re-check on change; warnings box; row errors shown on the traveller table.

- [ ] **T9.3 Tidy stale check errors on the landing form** (S) · `trip-details-form.tsx`
- The `/travellers` page clears old `.ageGroup` errors when a re-check passes; the landing form's single-traveller effect only adds errors. Clear them the same way, and also clear warnings when the effect is skipped for missing fields. Add a test for "block, fix, re-check passes".

- [ ] **T9.4 Optional lead for Individual** (M) · `utils/travel/travellers.ts`, `traveller-table.tsx`, `travellers/page.tsx`, `utils/mappers/travel-insurance/init-compare-quote.ts` · Dep none (Q6 in §9 can follow)
- `validateTravellerSet`: only Family/Group require exactly one lead; Individual accepts none or one. `ensureLead` stops forcing a lead for Individual. Table shows the radio as optional for Individual (§6.2).
- Mapper: for Individual send `is_lead` on the marked traveller, or on none; Family/Group keep sending it on every traveller. `normalizeTravellerOrder` still puts the marked lead (else the first adult, see §4.3) at index 0.
- Tests: Individual ×2 with no lead sends no `is_lead: true`; with one lead moves them to 0; Family ×3 still needs exactly one; row order is identical at compare and full-quote.

- [ ] **T9.5 Compare 422 for a missing `is_lead`** (S) · `hooks/use-travel-compare.ts` (`mapCompare422Errors`)
- Map `travellers.N.is_lead` to row N+1 and to the existing `travellers.lead` message for Family/Group (§7). Test with a fixture.

- [ ] **T9.6 Step 3 main contact without a marked lead** (S) · `quote/page.tsx`, `traveller-card.tsx`
- Row 0 is shown as the main contact with the Lead badge and a required email, whether or not the customer marked a lead (A5 stays: email required for row 0 only). Full-quote keeps `is_principal_applicant` on index 0 only (already built, `full-quote.ts`); add a test that it holds when no lead was marked.

**Suggested order:** T0 → T1 → T2.1 in parallel with T2.2–T2.5 → T3 → T4 → T5 → T6.1/6.2/6.4 → T6.3 → T7 → T8. T2.1 (cover panel) is independent and can ship first.

---

## 9. Open questions for the backend team

1. Does Oona validate age (e.g. over 75) at full-quote, and with what error key? Oona cards carry no `is_insurable`; the age-group check (note 7) now reports Oona in `insurable_by`, see Q8.
2. Is `age` in `traveller_premiums` computed on the departure date for annual trips as well?
3. For Family/Group on Malayan, are `traveller_premiums` always returned (we hide them but use them for the view-only sentence)?
4. Can the full-quote total differ from the card total (re-pricing)? We show a "Price updated" note if so.
5. Confirm the age guide beyond "Adult" (the screenshot is cut off).
6. (Note 8) For an Individual party with no marked lead, is it fine if row 0 is a child? We avoid it by putting the first adult at row 0.
7. (Note 7) Rate limit: our server calls the age-group check, not the browser. We forward the customer's `X-Forwarded-For`; does the backend limit on that header or on the server's IP? If the latter, all customers share 30 checks a minute.
8. (Note 7) Does the check at compare time replace Oona age validation at full-quote (Q1), or is full-quote still the only place Oona rejects an age?

## 10. Risks

| Risk | Mitigation |
|---|---|
| Store v1 sessions in flight during deploy | `migrate` resets safely; never invents birth dates. |
| Age drift between FE derivation and backend `age` | Departure-date basis, dev warning on mismatch (§4.1). |
| Group payment reaching old issuance pages | T6.3 guard; ship issuance doc before enabling Malayan Individual ×2+ in production (feature flag `NEXT_PUBLIC_TRAVEL_MULTI_TRAVELLER`, default on in stage, off in prod until both docs land). |
| `idFilesStore` indexes shifting when the lead moves to 0 | Clear on any canonical-order change (T1.5, T5.1). |
| PDF pagination with 10 travellers | T7.1 page-break rules and manual check. |
