# Travel insurance revision: post-payment issuance (202, SSE, resume, per-individual policy pages)

**Repo:** `johnverz22/oneinsurance` → `ecommerce/`
**Contract sections:** `travel-fe-contract.md` §3 (group answer), §5 (issue), §6 (resume, "After a 202"), change notes Step 2, 3, 5, and `be-issue-quote-handoff.md`
**Companion:** [Main spec and tasks](travel-multi-traveller-spec-and-tasks.md). This document starts where its Phase 6 ends (payment taken, issue about to be called).
**Plans mockup:** <https://claude.ai/artifact/UWYNDycphBCJSRehNp7Szz> (premium summary reused on the policy overview).

---

## 1. Goal and scope

After payment, never lose a customer’s money state and never ask them to pay twice, whatever the insurer gateway does. Show every issued policy, **one policy page per individual** for an Individual party of two or more on Malayan, and generate the PDFs for each.

**In scope:** issue answers (`200`, `202`, `409`, `410`, `422`, `502`), SSE stream after a `202`, resume fallback polling, reload recovery, the processing/underpaid/unconfirmed screens, policy overview and per-policy pages, policy PDFs wiring.
**Out of scope:** admin Issue Failures screens, customer email after an admin settles a held quote (backend open item), compare SSE.

**Backend status that gates this work** (contract Status table, 10 Dec 2026)
- Issue stream and resume `stream_path` are merged and on stage; **the stage build must not switch to streams until the backend sends the go-ahead.** Build and test locally against stage.
- Issue answers `202` only after the gateway switches background issue on. Until then issue waits up to ~3 minutes for a group and answers `200`. **Both paths must work.**

---

## 2. Current code (what changes)

| Area | Today | Problem |
|---|---|---|
| `issuance/page.tsx` (965 lines) | `Stage` = `verifying \| issuing \| pending \| rejected \| unknown \| issueError \| noPayment \| noSession`; `issue()` retries up to `ISSUE_ATTEMPTS`, then a recovery probe; any non-200 is an error screen (`NeedsAttention`). | No `202`, no stream, no group shape, no `partially_issued` / `payment_underpaid` / `issue_unconfirmed` handling; client retries can double-submit. |
| `app/data/mutations/issue-quote-request.ts` | Parses `IssueQuoteResponseSchema`; throws `IssueQuoteError` for non-success; maps 5xx to "payment is safe". | Throws on `202` (`success:true` but not issued) and on coded `409/502`; loses `code` and `stream_path`. |
| `utils/proposal-loader.ts` | `checkProposalState` knows `resumable \| expired \| completed \| paid_not_issued \| not_found \| invalid \| unavailable`; `recoverIssuedPolicy` POSTs issue-quote as a read. | No `issue_in_progress` (202) state; probe via POST is wrong for groups and risks a double issue. |
| `store` | `issueQuoteResponse: IssueQuoteResponse \| null` (single `policy_no`); preserved across `resetForm`. | Cannot hold N policies. |
| `policy/page.tsx` (692 lines) | One `policy_no`, "Travel insurance · {travellers}", one PDF set. | No per-traveller policy or eCOC; wrong for groups. |
| `utils/generate-policy-pdfs.ts` | `PolicyDocData` is one policy. | Refactored in main spec T7.2; wired here. |

---

## 3. Behaviour: every answer and what the screen does

Branch on **status and `code`**, never on `success` or `message`. After payment, **no screen ever shows a Pay button**.

| Answer | Meaning | Stage | Customer copy (sample) | Actions |
|---|---|---|---|---|
| `200` | Issued; for a group every member issued | `completed` | Success | Go to policy overview |
| `202` `code: issue_in_progress` | Paid, issuing in background (`data.stream_path`) | `issuing-bg` | "Payment received. Your policy is being issued." | Open stream; no retry |
| `409` `issue_in_progress` | Same as 202, `success:false` | `issuing-bg` | same | same |
| `409` `request_in_progress` | Earlier request still waiting on gateway; **no stream** | `issuing-bg` (poll only) | same | Poll resume |
| `409` no code | Already issued, couldn’t read back | `recovering` | "Confirming your policy…" | Call resume once → `completed` |
| `502` `partially_issued` | Some issued, rest pending; support alerted | `processing` | "Payment received, being processed." + OI message | Show reference, support contact |
| `409` `issue_unconfirmed` | Insurer didn’t confirm; held | `processing` | "Payment received. We are confirming your policy with the insurer. We will contact you." | none |
| `409` `payment_underpaid` | Collected less than quoted; not issued | `support` | "Payment received; support will contact you." + OI message | none |
| `502` no code | Gateway failed/unreachable; some members may be issued | `processing` | "Payment received, being processed." | none |
| `410` | Quote lapsed before issue started | `support` | "Payment received; support will contact you." | none |
| `422` | Gateway refused; group keyed `quotes.N.travellers` | `support` | OI message + "Our team will contact you." | log; none |
| `404` | Wrong proposal number (our bug) | `support` | generic + log with proposal number | none |
| Network error / client timeout | Unknown | `recovering` | "Checking your policy…" | Call resume (never treat as failure) |

**Timeouts.** Until background issue is on, a group issue may take ~3 minutes. Set the client call timeout to **≥ 200 s** (single quotes ≥ 90 s per the BE handoff), keep the "issuing" screen up, and on timeout call resume instead of showing an error. Set `maxDuration` on the BFF issue route to match.

**Reload and re-entry.** On mount, if a payment reference exists, **call resume first**; call issue only when resume says `resumable` *and* payment is confirmed. Resume states map: `completed` → success; `issue_in_progress` (202) → open `data.stream_path`; `paid_not_issued` (409) → `processing`; `resumable` → continue as today; `expired` (410) → `support` if a payment exists, else new quote.

Reference/contact block on `processing` and `support` screens: proposal number (lead), payment reference, amount paid, support phone/email (constants `SUPPORT_PHONE`, `SUPPORT_EMAIL` already exported from `utils/generate-quote-pdf.ts`; move them to `constants/support.ts`), and "You can come back to this quote later" with the resume link (`buildProposalUrl`).

Copy rules: plain language, no "error", no red; use the neutral/amber info style. `aria-live="polite"` for stage changes; focus moves to the heading of the new state.

---

## 4. SSE and fallback

**Feature switch:** `NEXT_PUBLIC_TRAVEL_STREAMS` (default `false`) and `NEXT_PUBLIC_OI_API_BASE_URL` (OI base URL, e.g. stage `https://stage-api.oneinsurance.shop`). Flag off ⇒ polling only. Flip on stage only after the backend go-ahead; tell them when done (README step 5).

**Stream.** `new EventSource(base + stream_path)`. Named events; use `addEventListener`.

| Event | Final | Action |
|---|---|---|
| `issue_in_progress` | no | stay on "being issued" |
| `completed` | yes | close; call resume once (cookie resume token via BFF) → success from `data` |
| `paid_not_issued` | yes | close; `processing` |

Payload is `{ state, proposal_number, message }` only, with no policy data. The first event is the current state, so open the stream after any reload. Rules from the contract:
- Close on a final event (`source.close()`); close on unmount.
- `onerror` with `readyState === CONNECTING` is the 50-second reconnect: do nothing.
- `onerror` with `readyState === CLOSED`: fall back to polling.
- **Validate `stream_path`** before use: must match `^/api/v1/travel/issue-quote/[0-9a-f-]{36}/stream$`; otherwise ignore it and poll.

**Polling fallback** (also used for `request_in_progress` and when the flag is off): resume every **3 s for 30 s, then every 10 s**; stop at the first state that isn’t `issue_in_progress`; treat `503 unavailable` as "keep asking at the slow pace"; **stop after 5 minutes** and keep the message "Payment received, your policy is being issued. You can come back to this quote later; it shows the outcome whenever you do."

Hooks (new): `hooks/use-issue-outcome.ts` exposes `{ stage, policies?, message?, retry: never }` and owns stream, poller, timers and cleanup. Pure helpers in `utils/travel/issue-state.ts`: `mapIssueAnswer(status, body)`, `mapResumeState(status, body)`, `isValidStreamPath`.

---

## 5. Data model

```ts
// src/types/travel-insurance/issued-policies.ts (new)
export interface IssuedTraveller {
  firstName: string; lastName: string
  isLead: boolean
  ageGroup: 'adult' | 'child' | null
  certificateNumber: string | null     // eCOC
}
export interface IssuedPolicy {
  proposalNumber: string               // member's own, display/reference only
  policyNo: string
  premium: string                      // this policy's premium (decimal string)
  planName: string
  travellers: IssuedTraveller[]        // 1 for individual-split; N for family/group/single
  certificateUrl: string | null
  issuedAt: string | null
}
export interface IssuedPolicySet {
  leadProposalNumber: string           // use for pay/issue/resume
  partyType: 'individual' | 'family' | 'group'
  isSplit: boolean                     // true when one policy per traveller
  total: string                        // data.premium.amount
  payment: { reference: string; amount: string; paidAt: string | null; method?: string }
  policies: IssuedPolicy[]             // canonical traveller order, lead first
  issuedAt: string | null
}
```

- `normalizeIssued(data)` in `utils/travel/issued-policies.ts`: `data.quotes` present ⇒ `isSplit: true`, one policy per member (lead = member whose proposal number equals `data.proposal_number`, moved to index 0); otherwise one policy from the top-level `policy_no`, `travellers[]`, `certificate_url`.
- Store: replace `issueQuoteResponse` with `issuedPolicySet` (keep the preserve-across-`resetForm` behaviour and its comment). Persist version bump with a migration that wraps an old single `issueQuoteResponse` into a one-policy set.
- `IssueQuoteResponseSchema` becomes a union: single 200, group 200, `202` accepted, coded error body `{ success:false, code, message, proposal_number?, data? }`.
- Never trust or display a member proposal number as *the* reference; show the lead’s as "Reference", and member numbers only as "Policy reference" on that policy’s page.

---

## 6. Policy pages: one per individual

### 6.1 Routes

| Route | Shows |
|---|---|
| `/[agent-code]/travel-insurance/policy` | **Overview.** Single policy / Family / Group: the existing page (one policy, all travellers, each eCOC). Individual ×2+ split: "Your N policies" overview. |
| `/[agent-code]/travel-insurance/policy/[n]` (1-based, canonical order) | **Per-individual policy page**, only for split sets. `n` out of range or non-split ⇒ redirect to overview. |

Data comes from `issuedPolicySet` in the store (rehydrated from resume on reload; URL carries only `n`, never policy numbers). If the store is empty, call resume with the proposal number from the cookie/query as today; if nothing recoverable, show the existing "no policy" screen.

### 6.2 Overview (split sets)

- Header: "Your policies are issued" (success), payment summary once: **Total paid PHP 648.00**, payment reference, paid date, method; "N policies, paid once".
- A card per policy (LG 3 per row up to 3, MD 2, SM 1): traveller name with Lead badge, age group, policy number, eCOC number, premium, status "Issued", buttons **View policy** (→ `/policy/[n]`), **Download eCOC**, **Coverage summary**.
- Footer actions: **Download receipt** (one receipt for the whole payment), **Download all coverage summaries** (single combined PDF, T-I9).
- If some policies are still pending (only when resume exposes per-member status, see §9): issued ones show normally; the others show "Being processed" with no buttons. Otherwise the whole set stays on the processing screen.

### 6.3 Per-policy page

Same visual system as today’s `policy/page.tsx`, scoped to one policy:
- Title "Policy issued · Traveller 2" (name, Lead badge, age group), **policy number**, **eCOC number**, plan, insurer, trip dates and route, this policy’s premium, coverage highlights.
- Switcher: previous/next and a segmented control "Traveller 1 · Maria / Traveller 2 · Luis" (becomes a select on SM), plus "All policies" back link.
- Downloads: **Certificate of Cover (eCOC)** (`certificateUrl`, else the existing pending note), **Coverage summary** (this policy), **Receipt** (the single payment receipt, labelled "covers all N policies").
- Right rail on LG: premium for this policy and a muted "Total paid for all policies PHP 648.00". SM: stacked, sticky download bar.
- Emergency hotlines section unchanged.
- Because neither OI nor the insurer emails the eCOC yet (contract "Still open"), add the line "Save or download your eCOC now. You’ll need it when you travel." on both pages.

### 6.4 Responsive and accessibility

SM / MD / LG as above. Policy number and eCOC are selectable text with a copy button (`aria-label="Copy policy number for Traveller 2"`). Page `<title>` includes the traveller name. Landmarks, heading order (h1 per page), and focus to h1 on route change.

---

## 7. PDFs

Generators are refactored in **main spec T7.2** (per-policy `PolicyDocData`, single-payment receipt). Wiring here:

| Document | Output | Notes |
|---|---|---|
| Certificate of Cover (eCOC) | Link to `certificateUrl` per policy | Pending note if null. |
| Coverage summary | One PDF per policy: `coverage-summary-{policyNo}.pdf` | Lists that policy’s traveller(s), age group, eCOC number, plan benefits. |
| Coverage summary, all | One combined PDF, a section per policy (new `downloadCoverageSummaryAll`) | Avoids N browser download prompts. |
| Receipt | **One** per payment: `receipt-{paymentRef}.pdf` | Total paid, payment ref, method, paid date; for split sets a line per policy (traveller, policy no, premium) summing to the total. Never one receipt per member. |
| Quote PDF | Unchanged here (main spec T7.1) | Reachable from Review before payment. |

Mapping function `toPolicyDocData(set, index)` and `toReceiptData(set)` live in `utils/travel/issued-policies.ts`; sums use integer cents and are asserted equal to the total.

---

## 8. Tasks

Conventions as in the main spec (S/M/L, lint + `tsc` clean). **Dep** includes main-spec tasks. Tests assume `vitest` and Playwright from main T0.1.

**I0 Flags and env** (S)
- Add `NEXT_PUBLIC_TRAVEL_STREAMS` (default false) and `NEXT_PUBLIC_OI_API_BASE_URL` to `lib/feature-flags.ts` / env docs. Move `SUPPORT_*` constants to `constants/support.ts` (re-export from the PDF module).

**I1 Types and normaliser** (M) · `types/travel-insurance/issued-policies.ts`, `policy-types.ts`, `utils/travel/issued-policies.ts` · Dep main T5.6
- §5 types; `IssueQuoteResponseSchema` union; `normalizeIssued`, `toPolicyDocData`, `toReceiptData`.
- Tests: single 200, group 200 (lead not first in `quotes[]` ⇒ reordered), missing certificate numbers, sum of premiums equals total, old v1 store blob migration.

**I2 Issue mutation** (M) · `app/data/mutations/issue-quote-request.ts` · Dep I1
- Return a discriminated result `{ kind: 'issued' | 'accepted' | 'processing' | 'support' | 'recovering', … }` via `mapIssueAnswer`; stop throwing for known coded answers; keep throwing only for unknown shapes. Client timeout ≥ 200 s; no automatic retry loop that re-POSTs after a `202`/coded `409`.
- Tests: table in §3, one test per row.

**I3 BFF issue route** (S) · `app/api/travel-insurance/issue-quote/route.ts` (194 lines) · Dep none
- Confirm it forwards **status, `code`, headers and body untouched** for `202`, `409`, `410`, `502`, `422`; set `maxDuration`; do not swallow non-2xx into a generic body.

**I4 Outcome hook** (L) · `hooks/use-issue-outcome.ts`, `utils/travel/issue-state.ts` · Dep I2, I0
- Stream, validated path, polling fallback (3 s ×30 s, 10 s, stop 5 min), `503` tolerance, cleanup on unmount, single resume call on `completed`, hydrate `issuedPolicySet`.
- Tests (fake timers + stubbed `EventSource`): `issue_in_progress → completed`; stream `CLOSED` falls back to polling; reconnect (`CONNECTING`) ignored; invalid `stream_path` ignored; 5-minute cap; unmount closes the source.

**I5 Resume states** (M) · `utils/proposal-loader.ts` (`ProposalStateKind`, `checkProposalState` ~L266–294, `recoverIssuedPolicy` ~L310) · Dep I1
- Add `issue_in_progress` (status 202, `data.stream_path`, `success:false` is not an error). Replace the POST-probe `recoverIssuedPolicy` with a resume `GET` + normaliser. Keep the POST probe only as a last-resort single-quote fallback behind a comment, or remove it after the backend confirms resume `completed` always carries policies.
- Retrieve flows (`proposal-retrieve*.tsx`) route `completed` → policy overview, `issue_in_progress` / `paid_not_issued` → issuance (processing).

**I6 Issuance page** (L) · `issuance/page.tsx`, `components/travel-insurance/issuance-tracker.tsx` · Dep I4, I5
- Replace the `Stage` union with: `verifying | issuing | issuing-bg | recovering | processing | support | rejected | noPayment | noSession | completed`. Remove `ISSUE_ATTEMPTS` re-POST loop and the old recovery probe. Mount sequence per §3 "Reload and re-entry". Reuse `IssuanceStepper` / `IssuanceProgressTracker` for `issuing`/`issuing-bg`; restyle `NeedsAttention` into neutral `processing` / `support` screens with the reference block.
- Done when: every row in §3 renders its copy, none renders a Pay button, a double-tap never sends a second issue after a `202`.

**I7 Never pay again** (S) · `payment/page.tsx`, `review/page.tsx`, `proposal-retrieve*.tsx` · Dep I5
- If a payment reference exists for the lead proposal (store or resume state `paid_not_issued | issue_in_progress | completed`), the payment and review pages redirect to the issuance state instead of rendering a pay form. Remove main T6.3 interim guard.

**I8 Policy overview and per-policy pages** (L) · `policy/page.tsx` (refactor), new `policy/[n]/page.tsx`, `components/travel-insurance/policy-overview.tsx`, `policy-detail.tsx`, `policy-switcher.tsx` · Dep I1, I4
- §6. Keep today’s single-policy page output pixel-equivalent for non-split sets (regression check). Extract the shared sections of the current 692-line page into components rather than duplicating them.
- Tests: split set shows N cards, each links to `/policy/n`; `/policy/5` of 2 redirects; non-split set never exposes `/policy/n`; reload on `/policy/2` rehydrates via resume.

**I9 PDF wiring** (M) · `policy/*`, `utils/generate-policy-pdfs.ts` · Dep main T7.2, I1
- Buttons per §7, dynamic import as today, new `downloadCoverageSummaryAll`, receipt shows per-policy lines. Filename patterns as listed.
- Tests: receipt lines sum to total; combined summary has one section per policy; per-policy summary lists only that policy’s traveller.

**I10 Completed-group retrieve** (S) · `proposal-retrieve*.tsx`, `proposal-loader.ts` · Dep I5, I8
- "Retrieve a proposal or policy" with a lead proposal number that is `completed` opens the overview; entering a **member** proposal number returns `404` from OI: show "Use the reference from your first policy (the lead traveller’s)" instead of "not found".

**I11 E2E and QA** (L) · `tests/travel-issuance.spec.ts` · Dep I6–I10
- Stub `EventSource` with `page.addInitScript`; mock issue/resume with `page.route`. Run at SM/MD/LG. Scenarios: (1) `200` single; (2) `200` group → overview + two policy pages + downloads; (3) `202` → stream `completed` → success; (4) `202` → stream `paid_not_issued` → processing; (5) stream error `CLOSED` → polling reaches `completed`; (6) `409 request_in_progress` → polling only; (7) `502 partially_issued`, `409 issue_unconfirmed`, `409 payment_underpaid`, `410`: right copy, no Pay button anywhere, reload keeps the state; (8) reload mid-issue → resume `issue_in_progress` → stream reopens; (9) double-tap Pay/Issue sends one issue; (10) member proposal number retrieval message.
- Manual: keyboard run, screen reader on stage changes, dark mode, 200 % zoom.

**I12 Rollout** (S)
- Order: IGW then OI on stage (backend); this FE with `NEXT_PUBLIC_TRAVEL_STREAMS=false`; test against stage locally with streams on; on backend go-ahead flip the flag on the stage build; confirm to the backend team; production only after background issue is switched on and Malayan Individual ×2+ (main spec flag) is enabled together with this work.

**Suggested order:** I0 → I1 → I2/I3 → I4/I5 → I6/I7 → I8 → I9/I10 → I11 → I12.

---

## 9. Open questions for the backend team

1. Does resume `paid_not_issued` for a group include `data.quotes[]` with each member’s `status` and `policy_no`? If yes we show issued policies and mark the rest "Being processed"; if no, the whole set shows as processing.
2. Is `certificate_url` ever populated for Malayan, or is the eCOC number the only artefact? (Drives the pending note on every policy page.)
3. Will the customer ever receive the eCOC by email (contract "Still open")? Until then the pages carry the "save your eCOC" prompt.
4. Should the browser open `stream_path` on the OI base URL directly (assumed, per contract) or via a BFF proxy? CORS currently allows stage, production and `localhost:3000`; other preview origins would need a proxy.
5. After an admin settles a held quote there is no customer email (BE handoff "Open item"). Do we show anything extra when the customer later resumes a settled quote? (Assumed: resume simply returns `completed`.)
