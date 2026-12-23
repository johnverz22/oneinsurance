# Implementation plan: cover note number, new verify flow, web cover-note page

**Date:** 23 December 2026  
**Scope:** Travel insurance — step-21 (`cover_note_no` display) + step-23 (new verify endpoints) + web cover-note page + "View cover note (Web)" button on the policy page.

---

## Reference documents

| Doc | Path / URL |
|---|---|
| Step-21 handoff (cover note number) | `/Users/john/Downloads/step-21-2026-12-22-2244-cover-note-number.md` |
| Step-22 handoff (plan coverages on policy page) | `/Users/john/Downloads/step-22-2026-12-22-2250-plan-coverages-on-the-policy-page.md` |
| Step-23 handoff (new verify endpoints) | `/Users/john/Downloads/step-23-2026-12-23-1959-verify-by-proposal-or-cover-note.md` |
| Full backend contract | `/Users/john/Downloads/travel-updates/travel-fe-contract.md` |
| Retrieve dialog mockup (image) | `/Users/john/Downloads/viber_image_2026-12-23_15-16-40-165.png` |
| Policy page "View cover note (Web)" button (image) | `/Users/john/Downloads/viber_image_2026-12-23_15-18-40-980.png` |
| Web cover-note mockup — Individual (live) | https://developers.oneinsurance.shop/mockups/cover-notes/travel-individual |
| Web cover-note mockup — Shared/family (live) | https://developers.oneinsurance.shop/mockups/cover-notes/travel-shared |
| PDF cover-note mockup — Individual (live) | https://developers.oneinsurance.shop/mockups/cover-notes/travel-individual/pdf |
| PDF cover-note mockup — Shared/family (live) | https://developers.oneinsurance.shop/mockups/cover-notes/travel-shared/pdf |

---

## Key files to read before starting

| File | Why |
|---|---|
| `src/types/travel-insurance/policy-types.ts` | `IssueQuoteDataSchema`, `IssueCoverageSchema`, `IssueQuoteTravellerSchema` — extend these for new fields |
| `src/utils/proposal-loader.ts` | `requestResumeOtp`, `verifyResumeOtp`, `loadProposalIntoStore`, `hydrateCompletedFromResume` — replace/extend |
| `src/components/travel-insurance/proposal-retrieve.tsx` | `ProposalRetrieveForm`, `ResumeOtpPanel`, `ProposalRetrieve` — rework copy and logic |
| `src/components/travel-insurance/proposal-retrieve-dialog.tsx` | `ProposalRetrieveDialog` — rework search + OTP routing |
| `src/app/[agent-code]/travel-insurance/policy/page.tsx` | `IssuedPolicy` type, `policies` memo, per-traveller buttons — add `coverNoteNo`, new button |
| `src/app/api/travel-insurance/full-quote/[proposalNumber]/otp/route.ts` | Old OTP send route (to deprecate) |
| `src/app/api/travel-insurance/full-quote/[proposalNumber]/otp/verify/route.ts` | Old OTP verify route (to deprecate) |
| `src/lib/resume-token-server.ts` | `setResumeToken`, `getResumeToken`, `withClientIp`, `forwardRetryAfter` — reuse in new BFF routes |

---

## Backend API summary (step-23)

### `POST /api/v1/travel/verify`
Body: `{ "reference": "<proposal number or cover note number>" }`  
Any case accepted; leading/trailing spaces trimmed.

| HTTP status | `data.state` | Meaning | UI action |
|---|---|---|---|
| `202` | `resumable` | Quote found, code sent | Show OTP panel with `data.sent_to`, `data.expires_in_seconds` (600), `data.next` |
| `202` | `completed` | Policy found, code sent | Show OTP panel (same) |
| `404` | `not_found` | Unknown number | "We couldn't find that number." |
| `410` | `expired` | Quote lapsed | "This quote has expired. Start a new quote." |
| `409` | `paid` / `issue_in_progress` | Payment taken, policy being prepared | "Payment received, being processed. Try again in a few minutes." Never offer payment. |
| `409` | `paid_not_issued` | Support alerted | "Payment received, contact support." Never offer payment. |
| `409` | `no_email` | No email on file | "No email on file. Contact support." |
| `422` | `invalid` | Not a valid number format | "That doesn't look like a proposal or cover note number." |
| `503` | `unavailable` | Gateway down | "Service temporarily unavailable. Try again shortly." |
| `429` | — | Rate limited | Wait `Retry-After` seconds |

`data.next` values on `202`: `resume_full_quote` (go to review/payment) or `policy_page` (show policy).  
`data.scope` values: `quotation` (whole group or single) or `member` (one traveller's cover note number in a group).

### `POST /api/v1/travel/verify/confirm`
Body: `{ "reference": "<same number>", "code": "<6 digits>" }`

| HTTP status | Meaning | UI action |
|---|---|---|
| `200` | Verified — `data.next` and full policy/quote data in `data` | Route by `data.next` (see below) |
| `422` | Wrong / expired / used code | Show under field |
| `429` | Too many attempts — locked | Show lockout message; `Retry-After` |
| `404`/`409`/`410`/`503` | Quote changed after code was sent — `data.state` present | Handle per step-1 table above |

On `200`:
- `data.success` is `true` even for `state: completed` (unlike `GET /full-quote` where `completed` has `success: false`).
- `data` is the full resume shape — same as `GET /full-quote/{number}` with `X-Resume-Token`. Pass directly to `hydrateCompletedFromResume` when `next === 'policy_page'`, or to `hydrateFromQuotePayload` when `next === 'resume_full_quote'`.
- `data.resume_token` and `data.expires_at` (30 min): store in httpOnly cookie keyed to `data.proposal_number`. When `scope === 'member'`, also key the cookie to the cover note number entered (that token only works for that member's cover on `GET /full-quote/{coverNoteNo}`).

**Group member scope (`scope === 'member'`):**  
Confirm returns single-quote shape (no `quotes[]`) — just that member's `proposal_number`, `policy_no`, `cover_note_no`, `premium`, `coverages`, `travellers[0]`. `payment.amount` is the group total; `premium.amount` is this member's share.  
Resume with this token: use the cover note number, not the proposal number. The proposal number returns `not_found` with a member token.

---

## Task list

### 1 — Types and schema
_File: `src/types/travel-insurance/policy-types.ts`_

- [ ] **1.1** Add `VerifyResponseSchema` and `VerifyConfirmResponseSchema` Zod schemas covering:
  - `state`, `scope` (`quotation | member`), `reference_type` (`proposal | cover_note`), `next` (`resume_full_quote | policy_page | null`), `sent_to`, `expires_in_seconds` for the verify (send) response.
  - Full confirmed data shape for confirm: extends the existing resume completed shape; adds `scope`, `next`, `reference`, `reference_type`.
  - Export inferred types: `VerifyResponse`, `VerifyConfirmData`.

- [ ] **1.2** Add `coverNoteNo: string | null` to the `IssuedPolicy` local type in `src/app/[agent-code]/travel-insurance/policy/page.tsx` and populate it from `q.cover_note_no` (group members, `issued.quotes[]`) or `issued.cover_note_no` (single/family policy) in the `policies` useMemo.

---

### 2 — New BFF routes
_No existing routes — create new files_

- [ ] **2.1** Create `src/app/api/travel-insurance/verify/route.ts`  
  `POST` only. Proxies `{ reference }` to `POST ${BASE_URL}/travel/verify`.  
  Pass client IP via `withClientIp`. Forward `Retry-After` via `forwardRetryAfter`.  
  Return backend body and status as-is — all status codes carry structured meaning for the client.  
  No token to store at this step.

- [ ] **2.2** Create `src/app/api/travel-insurance/verify/confirm/route.ts`  
  `POST` only. Accepts `{ reference, code }`. Proxies to `POST ${BASE_URL}/travel/verify/confirm`.  
  On `200`:
  - Extract `resume_token` and `expires_at` from `body.data`.
  - Call `setResumeToken(res, body.data.proposal_number, resumeToken, expiresAt)`.
  - When `body.data.scope === 'member'`, also call `setResumeToken(res, body.data.reference, resumeToken, expiresAt)` (tokens the cover-note-number-keyed resume lookup).
  - Delete `resume_token` from `body.data` before returning.
  Pass client IP. Forward `Retry-After` on `429`.

---

### 3 — New client-side verify utilities
_File: `src/utils/proposal-loader.ts`_

- [ ] **3.1** Add `sendVerify(reference)` function.  
  Calls `POST /api/travel-insurance/verify` with `{ reference }`.  
  Returns typed discriminated union:
  ```ts
  type VerifySendResult =
    | { status: 'sent'; sentTo: string; expiresInSeconds: number; next: 'resume_full_quote' | 'policy_page'; scope: 'quotation' | 'member' }
    | { status: 'not_found' | 'expired' | 'being_issued' | 'paid_not_issued' | 'no_email' | 'invalid' | 'unavailable'; message: string }
    | { status: 'rate_limited'; retryAfterSeconds: number }
  ```

- [ ] **3.2** Add `confirmVerify(reference, code)` function.  
  Calls `POST /api/travel-insurance/verify/confirm` with `{ reference, code }`.  
  Returns:
  ```ts
  type VerifyConfirmResult =
    | { status: 'verified'; next: 'resume_full_quote' | 'policy_page'; scope: 'quotation' | 'member'; data: VerifyConfirmData }
    | { status: 'invalid'; message: string }
    | { status: 'invalid_format'; message: string }
    | { status: 'locked'; message: string }
    | { status: 'state_changed'; state: string; message: string }
    | { status: 'error'; message: string }
  ```
  On `verified` + `next === 'policy_page'`: call `hydrateCompletedFromResume(body, data.proposal_number)` before returning (store is hydrated).  
  On `verified` + `next === 'resume_full_quote'`: call `hydrateFromQuotePayload` path equivalent (or return data for caller to route).

---

### 4 — Retrieve dialog and OTP panel
_Files: `src/components/travel-insurance/proposal-retrieve.tsx`, `src/components/travel-insurance/proposal-retrieve-dialog.tsx`_

- [ ] **4.1** Update all heading and copy strings per mockup image 1:
  - Dialog/panel title: **"Retrieve your proposal or cover note"** (not "Retrieve your proposal")
  - Body copy: *"Enter your proposal reference to review your saved quote and continue to payment. If your policy has been issued, you can view your cover note."*
  - Form label: **"Proposal or cover note number"**
  - Placeholder: `e.g. OI-DEMO-0001` (or keep actual format `MIC-TMPHPC2-…` / `IGW-CN-…`)
  - Submit button: **"Retrieve →"** (not "Search")
  - `ProposalRetrieve` (review page panel) copy updated similarly.

- [ ] **4.2** Replace `loadProposalIntoStore` call in `ProposalRetrieveDialog.search()` with `sendVerify(reference)`.  
  Route by result:
  - `sent` → save reference in state, show `ResumeOtpPanel` with `sentTo`, `expiresInSeconds`, `next`, `scope`
  - `not_found` / `invalid` → inline notice
  - `expired` → "Start a new quote" notice
  - `being_issued` / `paid_not_issued` → "being processed" notice, no payment link
  - `unavailable` → retry notice
  - `rate_limited` → rate-limit notice with countdown

- [ ] **4.3** Rework `ResumeOtpPanel` to use `confirmVerify(reference, code)` instead of `verifyResumeOtp`.
  - Accept props: `reference` (proposal or cover note number), `sentTo` (masked email, e.g. `a**@example.com`), `expiresInSeconds` (600), `next`, `scope`.
  - Show: *"A code has been sent to **a\*\*@example.com**. It expires in 10 minutes."*
  - After `verified`:
    - `next === 'policy_page'` → route to `/${agentCode}/travel-insurance/policy` (store already hydrated by `confirmVerify`).
    - `next === 'resume_full_quote'` → route to `/${agentCode}/travel-insurance/review?proposal=${data.proposal_number}`.
  - For `state_changed` → surface error message inline; offer to go back to the form.
  - Code resend: re-call `sendVerify(reference)` and refresh `sentTo`/`expiresInSeconds` from the new response.
  - Rename `proposalNo` prop to `reference` throughout (it can now hold a cover note number).

- [ ] **4.4** Update `ProposalRetrieve` (review page full-panel variant) the same way as 4.1–4.3.

- [ ] **4.5** Update the FAQ copy on the landing page (`page.tsx`, FAQ entry `id: 'retrieve-existing-proposal'`) to mention cover note numbers alongside proposal references.

---

### 5 — Policy page: cover note number display + "View cover note (Web)" button
_File: `src/app/[agent-code]/travel-insurance/policy/page.tsx`_

- [ ] **5.1** Add `coverNoteNo: string | null` to `IssuedPolicy`; populate in `policies` memo (see task 1.2).

- [ ] **5.2** Show `coverNoteNo` in the per-traveller ref tiles (multi-policy list) and in the single-policy `refs[]` strip.
  - Label: **"Cover note number"**
  - Same copy-button treatment as policy number.
  - When `policy_no` is null/`'Pending'` and `coverNoteNo` is set, use `coverNoteNo` as the primary reference in the confirmation header ("Policy issued" / "Your policy number is …").

- [ ] **5.3** Add **"View cover note (Web) ↗"** button per mockup image 2.
  - Styled as outlined secondary (green text, green border, pale green hover background, `ArrowUpRight` icon).
  - URL: `/${agentCode}/travel-insurance/cover-note/${encodeURIComponent(coverNoteNo)}`.
  - For multi-policy (Individual group): appears per traveller row, alongside the existing "Cover notes (PDF)" button. Only shown when `coverNoteNo` is non-null.
  - For single-policy: appears in the documents card above the "Download cover note (PDF)" button.

- [ ] **5.4** Update the disclaimer note beneath the PDF button to: *"Sample PDF · The official eCOC is delivered by email."* (per mockup image 2 — currently says "The official eCOC is delivered by email and shown in the insurer documents section above.").

---

### 6 — New web cover-note page
_New route: `src/app/[agent-code]/travel-insurance/cover-note/[coverNoteNo]/page.tsx`_

Reference mockup structure (fetch to verify before coding):
- Individual: https://developers.oneinsurance.shop/mockups/cover-notes/travel-individual
- Shared: https://developers.oneinsurance.shop/mockups/cover-notes/travel-shared

- [ ] **6.1** Create route and page component.  
  Route params: `agent-code`, `coverNoteNo`.  
  Client component (mirrors the policy page recovery pattern). On mount, check store for a matching `issued.cover_note_no` — if present and matches, render directly. Otherwise attempt `GET /api/travel-insurance/full-quote/{coverNoteNo}` (BFF injects resume-token cookie). If `completed`, hydrate store via `hydrateCompletedFromResume` and render. If `needs_verification` (no token / expired), show the verify gate (task 6.4).

- [ ] **6.2** Build `CoverNoteContent` matching the web mockup layout:
  - **Header strip**: UnoSure logo (light), "Cover note" outlined pill, "Download PDF" link (top-right).
  - **Cover note number hero**: label "Cover Note Number", large `coverNoteNo` in heading size.
  - **Policy Details section**: plan name + insurer, sum insured, trip type (single/annual), coverage area/zone, travel dates, duration, route.
  - **Policy Parties table**: columns — Name, Role (Principal / Dependant), Principal (Yes/—), Date of birth, Age at trip start, Beneficiary. One row per traveller. For a member-scoped view, one row only.
  - **Payment Details section**: payment reference, method (`payment.brand`), payment date (`payment.paid_at`), amount paid (this traveller's `premium.amount` + note "Total payment: ₱X" when `scope === 'member'` and total differs).
  - **Coverage and Benefits section**: grouped by category using `coveragesToGroups()` from the policy page (extract to a shared util or import). Note "This policy lists benefit limits per insured traveller." when multi-party.
  - **Important Information**: disclaimer + "Conditions and exclusions apply."
  - **Footer**: support email, phone, "Apply again at oneinsurance.shop".

- [ ] **6.3** Handle both shapes:
  - **Single / shared / family** (`issued.quotes` absent): one parties table with all `issued.travellers[]`. Benefits from `issued.coverages[]`.
  - **Group member view** (`scope === 'member'`; no `quotes[]` in the data): same layout — only one traveller row. `payment` block shows member's premium + "(Group total: ₱Y)" note.
  - Re-use `coveragesToGroups()` — already built in `policy/page.tsx`, extract to `src/utils/travel/coverages.ts` so both pages can import it.

- [ ] **6.4** Verify gate (unauthenticated / no token):
  - Show a minimal centred card: plan name + cover note number as context, then the same `ResumeOtpPanel` with `reference = coverNoteNo`, pre-wired.
  - After `confirmed` + `policy_page`, re-render the page content (replace gate with cover note).
  - Use the same styled card as `travel-applicant-card` for visual consistency.

- [ ] **6.5** "Download PDF" in the cover note page triggers `downloadCoverageSummary(docData)` from `generate-policy-pdfs.ts`. Build `docData` from the same fields as the web cover note — reuse the same data preparation logic.

---

### 7 — Extract shared utility
_New file: `src/utils/travel/coverages.ts`_

- [ ] **7.1** Move `coveragesToGroups(coverages, chosenCodes)` out of `policy/page.tsx` into `src/utils/travel/coverages.ts`. Update the policy page import. Import the same function in the cover-note page (task 6.3).

---

### 8 — Deprecation cleanup (after stage confirmation)
_Do after the new flow is confirmed working on stage._

- [ ] **8.1** Remove `requestResumeOtp` and `verifyResumeOtp` from `src/utils/proposal-loader.ts`.
- [ ] **8.2** Remove BFF routes `src/app/api/travel-insurance/full-quote/[proposalNumber]/otp/route.ts` and `.../otp/verify/route.ts`.
- [ ] **8.3** Confirm with backend team that OI can remove the old `/otp` and `/otp/verify` endpoints.

---

## Open questions / decisions needed

1. **Cover-note page URL scheme**: `travel-insurance/cover-note/[coverNoteNo]` or something else? The mockup doesn't show the URL.
2. **Task 6 rendering mode**: client component with store hydration (consistent with policy page) vs. server component with token from cookie (cleaner for direct links but requires passing the resume token server-side). Recommendation: client component for consistency; the BFF already injects the token.
3. **Task 4.3 resend flow**: re-calling `sendVerify` for a resend means the backend sends a new code. Confirm this is the intended behaviour (vs. a separate `/resend` endpoint). Step-23 says nothing about a resend endpoint, so yes.
4. **Task 5.3 — when `coverNoteNo` is null**: a few October stage policies have `cover_note_no: null` (step-21). The "View cover note (Web)" button should not appear in that case. The PDF button still works.
5. **Step-22 "Still open"**: backend asked whether the cover-note page needs sub-limit/unit/waiting-period fields from issue's `200` (resume omits them). Confirm once the cover-note page is designed — if the page needs them, ask the backend to add them to resume.
