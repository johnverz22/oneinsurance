# CTPL landing page — mockup v1 vs `ecommerce` implementation

Route: `/[agent-code]/ctpl-insurance` · Mockup: `developers.oneinsurance.shop/mockups/ctpl/landing-page`
Repo state compared: `main` @ `7860b5b` · Revision 2 of this report (replaces the first, which had no rendered mockup)

## 0. Sources

| Source | Used for |
|---|---|
| Saved rendered canvas (`CTPL_insurance_for_LTO_registration_preview___UnoSure.webarchive`, `?_canvas=1` frame plus its CSS) | Exact markup, classes, copy, tokens, gradients |
| `FRONTEND-UPDATE-HANDOFF-2026-12-02_152021-SGT.md` (`oi-developer` `aa6fd96..ee92190`) | Intended behavior, section order, modal and back-to-top rules |
| v1 `design.md` and shared UI theme spec (rev. 20 Nov 2026) | Design-system rules |
| `ecommerce/src/**` CTPL files, `layout/header.tsx`, `layout/footer.tsx`, `mockup-styles.css` | Current implementation |

Scope decisions: **Health is ignored** (no Health nav link, product registry or page work). No code was changed.

Legend: ✅ matches · ⚠️ partial or minor drift · ❌ gap · 🚫 present in the app, **not part of this mockup**

## 1. Integration that must not change

| Area | Files |
|---|---|
| BFF routes | `src/app/api/ctpl-insurance/compare-quote/route.ts`, `plans/route.ts` |
| Compare hook (Echo/Reverb, dedupe, timeouts) | `src/hooks/use-ctpl-compare.ts` |
| Persisted selection | `src/store/ctpl-insurance-store.ts` |
| Payload builder, types, Zod | `src/utils/mappers/ctpl-insurance/compare-quote.ts`, `src/types/ctpl-insurance.ts` |
| Select plan → `/apply` | `benefits-detail-view.tsx`, `plan-results.tsx`, `plan-row.tsx`, `apply/page.tsx` |
| Flag and layout gate | `lib/product-flags.ts`, `ctpl-insurance/layout.tsx` |

Coupling to respect: `benefits-detail-view.tsx` imports `CtplCertificateCard` from `get-ctpl-section.tsx` and `getPlanPremium` from `plan-row.tsx`. Keep those exports if either file moves.

## 2. Not part of this mockup

The mockup's section order is **header → hero → insurer logos → comparison → coverage → sales support → claims support → FAQs → footer**, and the handoff says the journey guide and the extra navbar CTA were removed. The app currently has these extras:

| Item in the app | Where | Why it is outside v1 | Recommendation |
|---|---|---|---|
| 🚫 "Choose your CTPL plan" (`#plans`, 7 vehicle-class rows, "See full benefits") | `get-ctpl-section.tsx`, mounted in `page.tsx` | It belongs to **CTPL v2** (`landing-page-v2`). The handoff says v2's plan picker and benefits view are a separate route. | Keep the code (it feeds the live compare flow), but decide where it lives: move it behind the v2 route or keep it as a deliberate product addition. Do not delete the benefits routes. |
| 🚫 "How to prepare for LTO registration" (`#how-it-works`, scroll timeline, LTO PDF link) | `how-it-works-section.tsx` | The handoff states v1 **omits the journey guide**. | Remove from the v1 page; keep the component file if v2 or another route needs it. |
| 🚫 Header CTA "See plans" → `#plans` | `page.tsx` `cta` prop | Handoff: the extra navbar CTA was removed. The mockup header has no CTA button. | Pass `cta={null}` (the header supports it). |
| 🚫 Nav link "How it works" | `constants/ctpl/nav.ts` | Mockup nav is **Coverage** and **FAQs** only. | Remove the item. |
| 🚫 `/benefits/[slug]` pages, live `PlanResults`, `/apply` | `app/[agent-code]/ctpl-insurance/**` | v2 benefits view plus app-only integration. Not on the v1 canvas. | Preserve. This is the API integration. |
| 🚫 9th FAQ "Who can use CTPL?" | `constants/ctpl/faqs.ts` | The mockup has **8** FAQs. | Remove, or keep only if product wants it (the handoff says to preserve eight). |
| 🚫 Hero blobs (`insurance-hero-banners__blob--upper/--lower`) | `hero-section.tsx`, `mockup-styles.css` | Handoff: remove the decorative blobs from CTPL v1 and Health heroes. | Remove markup and CSS. |
| 🚫 `InfoStrip` | `info-strip.tsx` | Not on the v1 canvas and not mounted anywhere. | Delete or park for v2. |

The mockup also has things the app lacks (section 3).

## 3. Section-by-section diff

| # | Mockup v1 (rendered) | Implementation | Status |
|---|---|---|---|
| 1 | Header: logo, nav **Coverage**, **FAQs**, product selector, theme control. No CTA button | Adds "How it works" link and "See plans" CTA | ❌ (section 2) |
| 2 | Product selector items have a 20 px decorative icon before the label, 12 px gap: plane, first-aid kit, **car**, **ship**, **tools**, shield-check | Text only, no icons. Local icon folder has plane, first-aid-kit and shield-check but **no car, ship or tools** | ❌ |
| 3 | Selector is excluded from sticky recoloring: `.travel-header.is-stuck :is(a,button):not(.travel-products-selector *)`. Trigger keeps `bg-white dark:bg-ink-43`, `text-brand`/white | `header.tsx` recolors the trigger and chevron when `isStuck` (white text, `hover:bg-white/15`) | ❌ |
| 4 | Dropdown right-anchored on desktop, 288 px (`w-72`), arrow on the right; arrow keys, Home, End, Escape, focus-out and outside-click dismissal | Right-anchored, `w-72`, arrow ✔. Keyboard model beyond click is not implemented (no arrow/Home/End handling seen) | ⚠️ |
| 5 | Hero: 4 banners, first `fetchpriority="high"`, others deferred; `object-position: 75% center` mobile, `center` at lg | 4 banners, `priority` on first ✔; same object-position rules ✔ | ✅ |
| 6 | Hero overlay: `linear-gradient(to top right, #183d2c 25%, #183d2c1a)`, **no blobs** | Flat `#080f0bb8` overlay (left-to-right gradient at lg) **plus two animated blobs** | ❌ |
| 7 | Hero copy, CTAs: **Compare motor insurance** → `#compare-motor` (primary), **See what's covered** → `#coverage` (secondary). Always centered | Same labels and targets ✔. Adds `lg:justify-start` / `lg:mx-0`; `h1` second line has no `text-brand dark:text-main-text-dark`; paragraph lacks `text-ink-35 dark:text-ink-07`; secondary lacks `dark:border-ink-16 dark:text-main-text-dark` | ⚠️ verify against the banner-background CSS |
| 8 | Insurer marquee directly below the hero, 12 insurers, first group with alt text, duplicate group hidden, `loading="eager"` | Same 12 insurers in the same order, duplicate group `aria-hidden` ✔. Local assets instead of Drive thumbnails (better). `next/image` defaults to lazy | ✅ (⚠️ eager vs lazy) |
| 9 | Comparison: eyebrow, h2 "Compare motor insurance", intro "Review motor cover options from **our** partner insurers.", iframe 1200 px, `scrolling="no"`, title "Compare Motor Insurance", same sandbox/allow | Intro reads "from **IFRC's** partner insurers". Iframe attributes ✔; no `scrolling` attribute (matches the Next.js handoff); adds `bg-white dark:rounded-xl` | ⚠️ copy |
| 10 | Comparison note is `text-base leading-6`; fallback link ✔ | Note is `text-xs` | ❌ typography |
| 11 | Coverage: eyebrow, h2, 4 cards, footnote `text-base leading-6` | Copy ✔ identical. Footnote is `text-xs` | ⚠️ typography |
| 12 | Sales support: left copy and **Explore Our Products**, right contact list | Copy and link ✔ | ✅ |
| 13 | Contact row: 112 px (`size-28`) borderless circle, `bg-gold-04` (`#f8efd8`), `object-cover`, empty alt, `loading="lazy"` | **No portraits** | ❌ |
| 14 | Name and phone 16 px (`text-base leading-6`), phone in its own `block` span | `text-sm`; phone `block sm:inline-block` (same line from sm up) | ❌ |
| 15 | **Chat via Viber** tertiary: transparent, `hover:bg-ink-02`, `active:bg-sage`, `ml-auto` so wrapped actions stay flush right | Outlined secondary button; no `ml-auto` | ❌ |
| 16 | **Schedule a Product Presentation** is a **primary button**, right-aligned under the list (`mt-4 flex justify-end`) | Text link to the Apps Script URL in a new tab | ❌ |
| 17 | Modal: native `<dialog>`, `@cancel.prevent`, `closedby="none"`, `h-[85dvh] w-[calc(100%-2rem)] max-w-7xl rounded-2xl`, header with h2 and 44 px top-right close (autofocus), iframe titled "Product presentation scheduling form" filling the rest | Not implemented | ❌ |
| 18 | Claims support: copy, **Notify Our Service Team**, Assigned Servicing Team with portraits | Copy and link ✔; same contact gaps as rows 13–15 | ⚠️ |
| 19 | FAQs: shell, 8 disclosures, answers `text-base leading-6`, IC link | 9 disclosures (section 4); answers `text-sm`; IC link ✔ | ⚠️ |
| 20 | Floating **Back to top**: 48 px round, `bg-brand text-white shadow-lg`, `right/bottom max(1rem, safe-area)` and `sm:right-6 sm:bottom-6`, shown only after the hero leaves the viewport (`data-customer-hero`) | Only the footer text link | ❌ |
| 21 | Footer: 4 columns at xl (brand, explore, contact, **disclaimer**), 2 at md, 1 on phones; disclaimer is italic `text-base` with a brand/sage "Disclaimer:" label; address `text-base` | 3-column grid (`xl:grid-cols-[1.1fr_1fr_1.1fr]`), **no disclaimer**, address `text-sm` | ❌ |

## 4. FAQ copy diff (mockup has 8)

| # | Question | Difference in the app |
|---|---|---|
| 1 | What is CTPL, and when do I need it? | Reworded ("required by the LTO…", passenger wording) |
| 2 | How much can CTPL pay? | Identical |
| 3 | Repairs or property damage? | App adds "your own vehicle" and "such as comprehensive motor insurance" |
| 4 | Already have comprehensive? | Identical |
| 5 | What is a Certificate of Cover? | App: "Keep your Certificate of Cover ready and confirm…"; mockup: "Ask your insurer how it is submitted or validated…" |
| 6 | How long does CTPL last? | "dates shown on your certificate" vs "dates on your certificate" |
| 7 | What does "no-fault" mean? | **Material.** Mockup states **₱30,000 per person**. App says "the no-fault limit in your policy's schedule of benefits" and has no figure |
| 8 | How do I start a claim? | "states" vs "says" |
| — | Who can use CTPL? | **App only** |

Correction to report revision 1: the ₱30,000 figure in `benefits-detail-view.tsx` is **consistent with mockup v1**, which also states ₱30,000. The risk is now the reverse: the landing FAQ omits it. Confirm the figure with compliance, then use one value everywhere.

## 5. Design-system conformance

| Finding | Where | Rule |
|---|---|---|
| Body-type notes at `text-xs`, FAQ answers `text-sm`, contact lines `text-sm`, footer address `text-sm` | embed note, coverage note, plans footnote, FAQs, contacts, footer | Handoff: `text-base` (16 px) for body, FAQ answers, notices, help copy, contact info, footer explanatory text. Headings, nav, labels and controls keep their scale |
| Off-token colors: `#5faf1a`, `#8f641a`, `#e2eddb`, `#304538` | `get-ctpl-section.tsx`, `info-strip.tsx` | UI theme §4 |
| Selector recolors on sticky | `header.tsx` | Handoff: exclude the whole selector from sticky recoloring |
| Viber is secondary, not tertiary | `support-sections.tsx` | UI theme §8 |
| 44 px targets: footer "Back to top" is `min-h-8` | `footer.tsx` | UI theme §8 |
| Modal must be the shared card-style dialog pattern | new | UI theme §12 |

## 6. Implementation prompt (single prompt, sm / md / lg)

> Update `ecommerce/src/app/[agent-code]/ctpl-insurance/page.tsx` and its presentation components to match the CTPL v1 mockup, without touching any API integration (BFF routes under `src/app/api/ctpl-insurance`, `use-ctpl-compare`, `ctpl-insurance-store`, mappers, types, benefits routes, `/apply`, flag gate).
>
> **Remove from the v1 page:** `HowItWorksSection`, the `GetCtplSection` mount (keep the file; `CtplCertificateCard` is imported by `benefits-detail-view.tsx`), the `cta` prop (`cta={null}`), the "How it works" nav item, the 9th FAQ, and the hero blobs (markup and CSS). Delete or park `info-strip.tsx`.
>
> **Hero:** replace the `.insurance-hero-banners__frame:after` background with `linear-gradient(to top right, #183d2c 25%, #183d2c1a)` at every breakpoint (drop the lg-only gradient). Add the missing `h1` span, paragraph and secondary-button color classes; keep the CTA row centered at sm, md and lg.
>
> **Header:** exclude the product selector from `is-stuck` recoloring (stable `bg-white dark:bg-[#171919]` trigger); add 20 px decorative icons with a 12 px gap (plane, first-aid-kit, car, ship, tools, shield-check; copy `car.svg`, `ship.svg`, `tools.svg` from the reference repo, since only three of six exist locally); add arrow, Home, End and Escape keyboard handling.
>
> **Copy and type:** comparison intro → "…from our partner insurers."; move the embed note, coverage footnote, FAQ answers, contact lines and footer address to `text-base`; sync the 8 FAQ answers to the mockup, including the ₱30,000 no-fault line once compliance confirms it.
>
> **Contacts (sales and claims):** add the four 336×336 PNG portraits from `public/images/mockups/{sales-team,servicing-team}/` in 112×112 borderless `rounded-full bg-[#f8efd8] object-cover` circles with empty alt, shown before the text; name and phone on separate 16 px lines; **Chat via Viber** as a borderless tertiary button (hover `#f1f2f0`, active `#d0e3c8`, dark hover `#303232`, active `#3d4140`, `ml-auto`, min 44 px).
>
> **Presentation modal:** make **Schedule a Product Presentation** a primary button right-aligned under the sales list. It opens a native `<dialog>` (`showModal()`), `max-w-7xl`, `w-[calc(100%-2rem)]`, `h-[85dvh]`, with a header (h2 and a 44 px top-right close icon that takes initial focus) and the scheduler iframe filling the rest. Only the close button dismisses it (prevent `cancel`, ignore backdrop clicks); focus returns to the trigger. Reuse the existing sandbox and `allow` attributes.
>
> **Back to top:** add a client component, 48 px round brand-green chevron button with an accessible name, `bottom/right: max(1rem, safe-area)` and 24 px from `sm`, revealed when the hero has scrolled above the viewport (IntersectionObserver). Scroll to 0 (instant under reduced motion) and move focus to `#main` before hiding.
>
> **Footer:** on landing pages add the verbatim disclaimer as the fourth desktop column (one column on phones, two at md, four at xl); address text at `text-base`.
>
> **Verify at sm (390), md (768) and lg (1366), light and dark:** no horizontal overflow, contact rows wrap with Viber flush right, modal scrolls inside, selector colors do not change when the header turns green, keyboard traversal and visible focus, reduced motion, and the existing `tests/ctpl-landing.spec.ts` (update its expectations for removed sections and the 8 FAQs).

## 7. Open questions

1. Should the v2 plan picker stay on the v1 route as a product addition, or move to a `landing-page-v2` equivalent? It currently sits between coverage and the journey guide.
2. Is ₱30,000 the confirmed no-fault limit? The plan's earlier ₱15,000 vs ₱30,000 note should be closed.
3. Portrait PNGs and the missing `car`/`ship`/`tools` icons are not in the saved archive for the selector; they need to come from the reference repo (`oi-developer`). The four portraits are in the archive and can be extracted.
