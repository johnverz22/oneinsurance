# CTPL landing page — mockup v1 vs `ecommerce` implementation

Route: `/[agent-code]/ctpl-insurance` · Mockup: `developers.oneinsurance.shop/mockups/ctpl/landing-page`
Repo state compared: `main` @ `7860b5b` · Design system reference: UI theme spec rev. 20 Nov 2026 (`/downloads/design/ui-theme`)

## 0. How this was produced (read first)

- **Mockup sources actually read:** the v1 page's `design.md` handoff, the shared UI theme spec, and the Developer view page. The rendered canvas (`/mockups/ctpl/landing-page?_canvas=1`) could **not** be fetched in this session, so anything that depends on exact pixels, class names or copy is marked **verify visually**.
- **Implementation read:** every file under `src/components/ctpl-insurance/`, the route `page.tsx`/`layout.tsx`/`benefits/[slug]`, constants, hook, store, BFF routes, and the existing plan `ctpl-landing-implementation.md`.
- **No code was changed.** This is a report only.

## 1. Integration that must not change

Presentation work stays out of these. Nothing in the diff below requires touching them.

| Area | Files |
|---|---|
| BFF routes | `src/app/api/ctpl-insurance/compare-quote/route.ts`, `plans/route.ts` |
| Compare hook (Echo/Reverb, dedupe, timeouts) | `src/hooks/use-ctpl-compare.ts` |
| Persisted selection | `src/store/ctpl-insurance-store.ts` |
| Payload builder, types, Zod schemas | `src/utils/mappers/ctpl-insurance/compare-quote.ts`, `src/types/ctpl-insurance.ts` |
| Select plan → `/apply` hand-off | `benefits-detail-view.tsx` (`handleCompare`, select handler), `plan-results.tsx`, `plan-row.tsx`, `apply/page.tsx` |
| Flag and layout gate | `lib/product-flags.ts`, `ctpl-insurance/layout.tsx` |

Coupling to respect: `benefits-detail-view.tsx` imports `CtplCertificateCard` from `get-ctpl-section.tsx` and `getPlanPremium` from `plan-row.tsx`. Keep those exports and their names if either file is edited.

## 2. Section-by-section diff

Legend: ✅ matches · ⚠️ partial / verify visually · ❌ gap · ➕ intentional addition (not in v1)

| # | Mockup v1 (per design.md) | Implementation | Status |
|---|---|---|---|
| 1 | Hero cycles motorcycle, sedan, pickup, SUV banners; first image loads immediately | `hero-section.tsx`: same 4 webp banners, 4.5 s rotation, `priority` on index 0, reduced-motion respected | ✅ |
| 2 | Dark-green diagonal overlay on hero | `.insurance-hero-banners__frame:after` in `mockup-styles.css` | ⚠️ verify angle/opacity at sm/md/lg |
| 3 | Insurer marquee below hero | `insurer-logos-strip.tsx`, 12 logos, duplicated aria-hidden group | ✅ |
| 4 | Embedded IFRC comprehensive comparison, with fallback link to IFRC Get Covered | `motor-comparison-embed.tsx`: attributes per handoff, fallback link, note that it is not a CTPL quote | ✅ |
| 5 | CTPL coverage section | `ctpl-coverage-section.tsx`, 4 cards | ⚠️ copy and icons verify |
| 6 | Sales and claims contact sections: transparent PNG portraits in borderless 112 px pale-gold circles | `support-sections.tsx`: **no portraits**, text-only rows | ❌ |
| 7 | Names and phone numbers 16 px, on separate lines | `text-sm`; name and phone share a line from `sm` up (`block sm:inline-block`) | ❌ |
| 8 | Viber actions are right-aligned **tertiary** | Outlined **secondary** button, "Chat via Viber" | ❌ |
| 9 | Presentation scheduler opens in a responsive modal from below the sales list; top-right close; focus returns to trigger | Plain link that opens the Apps Script URL in a new tab | ❌ |
| 10 | Insurance selector keeps theme colors when header changes on scroll | Header uses `.travel-header.is-stuck` and `travel-header__cta` via `cta` prop | ⚠️ verify product selector in light/dark, stuck and unstuck |
| 11 | Icon-only **Back to top** appears after the hero leaves the viewport | Only the footer's text link "Back to top" (`footer.tsx`, `min-h-8`) | ❌ |
| 12 | FAQs | `faq-section.tsx` + `constants/ctpl/faqs.ts` (9 merged v1/v2 items), JSON-LD in `page.tsx` | ✅ copy verify |
| 13 | Shared footer | `Footer` rendered from `layout.tsx` | ✅ |
| 14 | — | ➕ `#plans` "Choose your CTPL plan": 7 vehicle-class rows with "See full benefits" links (merged from v2) | ➕ |
| 15 | — | ➕ `#how-it-works` LTO timeline | ➕ |
| 16 | — | ➕ Header CTA "See plans" → `#plans` | ➕ |

## 3. Design-system conformance (against the UI theme spec)

| Finding | Where | Spec reference | Severity |
|---|---|---|---|
| Body-type notes use `text-xs`; the mockup convention is 16 px for body copy, help text, notices and contact details | embed note, coverage note, plans footnote, contact lines | "Shared mockup conventions" in v1 design.md; §6 | Medium |
| FAQ answers and questions use `text-sm` | `faq-section.tsx` | §6: body is `text-base` | Medium |
| Colors outside the token table: `#5faf1a` (bullet hover), `#8f641a` (row subtitle), `#e2eddb` and `#304538` (info strip) | `get-ctpl-section.tsx`, `info-strip.tsx` | §4: one definition per color, no ad-hoc values; gold small text discouraged | Medium |
| Raw hex repeated across files (`#006838`, `#fcfdfb`, `#262828`, `#dfe7df`) instead of tokens | all CTPL components | §4 token source of truth | Low (consistent with how travel is built today) |
| Viber action not tertiary | `support-sections.tsx` | §8 button hierarchy | Medium |
| Footer "Back to top" target is 32 px tall | `footer.tsx` | §8: 44 px targets | Low (shared component) |
| Scheduler would need the shared dialog pattern when built | — | §12: native `<dialog>`, title only, 44 px X close, `x-card-actions`-style footer, focus return | Required when implemented |

## 4. Code and content issues found along the way

1. **`InfoStrip` is built but never rendered.** `info-strip.tsx` (the v2 four-card strip) is not imported by `page.tsx`. Either mount it or delete it.
2. **Hard-coded no-fault figure.** `benefits-detail-view.tsx` shows "No-fault indemnity ₱30,000". The plan flags a ₱15,000 vs ₱30,000 discrepancy and says not to hard-code it unless confirmed. FAQ and info strip deliberately avoid the number.
3. **Hero CTA conflict in the plan.** The original request replaced "Read the FAQs" with v2's **Get CTPL**. The shipped hero has **Compare motor insurance** and **See what's covered**, and the header CTA is **See plans**. The plan doc contradicts itself on this (CT-02-2 vs section 3 and D12). Confirm which is intended.
4. **Mockup captures are not in the repo.** `docs/mockups/` holds only the travel HTML; the CTPL captures cited by "Revision 3" of the plan are not committed, so this diff cannot be reproduced offline.
5. **Mockup asset provenance.** `public/images/mockups/ctpl/README.md` still says rights are unverified for the v2-derived 3D images.

## 5. Suggested change list (presentation only, API untouched)

| Priority | Change | Files |
|---|---|---|
| 1 | Add transparent portraits in 112 px pale-gold (`#f8efd8`) borderless circles, names and phones on separate 16 px lines, tertiary right-aligned Viber action | `support-sections.tsx`, new assets in `public/images/` |
| 2 | Presentation scheduler modal under the sales list: native `<dialog>`, top-right 44 px close, focus returns to trigger, scrollable on small screens | `support-sections.tsx` (client island) |
| 3 | Floating icon-only Back to top, visible once the hero leaves the viewport, 44 px, reduced-motion aware | new component mounted in `page.tsx` |
| 4 | Bump notes and FAQ copy to `text-base`; replace off-token colors | `faq-section.tsx`, `motor-comparison-embed.tsx`, `ctpl-coverage-section.tsx`, `get-ctpl-section.tsx` |
| 5 | Decide on `InfoStrip` (mount or remove) and on the ₱30,000 figure | `page.tsx`, `benefits-detail-view.tsx` |
| 6 | Resolve the hero CTA question (item 3 above) | `hero-section.tsx`, `page.tsx` |

## 6. Responsive checks to run for each change

- **sm (≤ 639):** contact rows stack, portrait above or beside text without overflow; Viber action full-width or right-aligned without wrapping badly; modal is full-width with scrollable body; Back to top clear of the bottom edge.
- **md (640–1023):** two-column contact layout holds; modal max width and centered; no horizontal page scroll.
- **lg (≥ 1024):** two-column sections match v1; Back to top does not collide with the footer.
- Light and dark at 390 px and 1366×768; keyboard traversal and visible focus; `prefers-reduced-motion`.
- Existing Playwright spec `tests/ctpl-landing.spec.ts` must still pass (hero CTAs, iframe attributes, compare flow, overflow at 390/768/1280).
