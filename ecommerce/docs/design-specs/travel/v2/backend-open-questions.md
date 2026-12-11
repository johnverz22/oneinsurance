# Open questions for the OI backend team — travel insurance

Compiled 11 December 2026 from the multi-traveller revision spec, the post-payment issuance spec, the API integration findings, and FE change notes steps 7–9 (traveller age check, optional lead for Individual parties, retries and double submits).

Questions are grouped by area. Items already answered by steps 7–9 are listed at the end so they are not re-asked.

---

## 1. Traveller age validation (`POST /api/v1/travel/travellers/age-groups/validate`)

1. ~~**Rate limit vs. server-side callers.**~~ **Answered (11 Dec 2026):** Backend confirmed the 30/min per-IP rate limit is public-API protection; keep the Next.js server-side BFF proxy (`/api/travel-insurance/age-groups/validate`) appending `Authorization: Bearer ${BACKEND_TOKEN}` so rate limits are bypassed without exposing credentials to the browser.
2. ~~**`insurable_by` / `not_checked` / `is_valid` semantics.**~~ **Answered (11 Dec 2026):** Status/advisory signals only — not strictly enforced by the backend. Actionable on the frontend as non-blocking warnings when an age group/band is not insurable for a given insurer (since insurers have different age bands).
3. ~~**`not_checked` and per-insurer `is_valid`.**~~ **Answered (11 Dec 2026):** Same as #2 — advisory status only; safe to proceed to compare and treat per-insurer `is_valid: false` as a non-blocking warning.
4. **Coverage of the check.** Does the endpoint apply the same rules as compare for annual trips and multi-destination trips — in particular, is age evaluated on the departure date?
5. **Insurable age ranges.** What are the insurable age ranges per insurer/plan (e.g. Malayan Travel Master, Oona)? The age-guide screenshot we have is cut off after "Adult". Can `insurable_by` be treated as the source of truth for "this insurer cannot insure this traveller", or is there a definitive range table?
6. **Add-on eligibility.** Do add-ons (`covid19`, `hazardous_sports`, `sports_equipment`, `cruise`) have their own eligibility rules — e.g. age, destination, or trip-type restrictions? If a traveller selects an add-on they aren't eligible for, is it rejected at full-quote (and on which error key, e.g. `travellers.N.selected_addons`), silently dropped, or priced anyway? And is that eligibility exposed anywhere before full-quote — on `age-groups/validate` or on the compare response?

## 2. Compare and plan cards

7. **Oona age validation at full-quote.** Oona compare cards carry no `traveller_premiums`/`is_insurable` data. If a traveller is outside Oona's insurable range, what does full-quote return — which error key, and is it a per-traveller `422` or a plan-level refusal?
8. **`age` basis for annual trips.** Is `traveller_premiums[].age` computed on the departure date for annual trips as well, or per-leg / per-trip?
9. **Family/Group `traveller_premiums`.** For Family/Group parties on Malayan, are `traveller_premiums` always populated? They are needed to identify which traveller is uninsurable and to explain view-only pricing.
10. **Re-pricing between compare and full-quote.** Can the full-quote total differ from the compare card total (premium changed between the two calls)? If yes, is there any signal, or should clients always treat `data.premium.amount` as authoritative?

## 3. Party type and lead (post step-8)

11. **Individual party without a lead — downstream behaviour.** Backend confirmed it defaults row 0 as lead traveller when no `is_lead` is set in the payload. Still confirm for downstream: which traveller is `is_principal_applicant` at full-quote, whose proposal number payment/resume operate under, and who receives the resume code email.
12. **Non-lead travellers in an Individual party.** Do non-lead travellers receive any email or artefact (eCOC, policy documents)? Each Individual traveller is their own quotation with their own proposal number — can a non-lead traveller retrieve their own policy, or is the lead's proposal number the only entry point? (Today a member proposal number returns `404` on retrieve — is that intended?)
13. **Several `is_lead` flags.** If an Individual compare is sent with `is_lead: true` on more than one traveller, is the request accepted with row 0 as lead (as the change note implies), or rejected? We want deterministic behaviour to rely on.

## 4. Issue and policy retrieval

14. **Resume detail for groups.** For a group quote in `paid_not_issued`, does the resume response include `data.quotes[]` with each member's `status` and `policy_no`? If yes, issued members can be shown while the rest are pending; if no, the whole set reports as processing.
15. **`certificate_url`.** Is it ever populated (e.g. for Malayan), or is the eCOC number the only artefact a customer can use? This determines whether policy pages show a download link or a "certificate pending" note.
16. **eCOC by email.** Will customers receive the eCOC by email? The contract lists this as open. Until then, clients must prompt users to download it from the policy page.
17. **Stream endpoint access.** Should browsers connect to `stream_path` on the OI API base URL directly (CORS currently allows stage, production and `localhost:3000`), or is a proxy route expected? Other origins (preview deployments) would need the proxy.
18. **Admin-settled held quotes.** There is currently no customer notification when an admin settles a held quote. When a customer later resumes or checks that quote, does resume simply return `completed` with the policies — or is there an additional state/copy we should expect?

## 5. API contract

19. **`slug` value.** The compare-quote docs show `"slug": "ifrc"` in examples, but we send `"travel-insurance"` (the value used before the flat-payload change). Confirm which slug the travel product expects — i.e. whether compare-quote will reject `"travel-insurance"`.
20. **Compare SSE stream.** The websocket-plus-polling compare flow is live; an SSE stream for compare results was proposed but is awaiting a go-ahead. What is the status — is there a timeline, or should polling remain the long-term mechanism?

---

## Already answered — do not re-ask

- **Lead required for every multi-traveller party** — superseded by step 8: `is_lead` is optional for Individual parties; Family/Group still require exactly one lead on every traveller (missing `is_lead` now returns its own `422` on `travellers.N.is_lead`).
- **FE deriving `age_group` from birth date** — superseded by step 7: `age-groups/validate` now checks each traveller's age and Adult/Child pick before compare, returning `age_group.expected` per insurer. Clients call it before compare and block rows where `age_group_is_valid` is `false`.
- **Pacific Cross static plans** — removed client-side; no backend dependency.
- **Idempotency / double-submit protection** — answered by step 9 (contract §7). `Idempotency-Key` is supported on `compare-quote/init` and `full-quote`; OI passes it to the insurer gateway. Repeated key + same body replays the original answer (not a `409`); repeated key while the first request is in flight → `409` (retry with the same key after ~1–2 s); repeated key + different body → `422`. Keys last at least 24 hours. Full-quote is protected even without the header (OI derives the key from the body); **compare init is not** — OI generates a random key per request, so clients must send `Idempotency-Key` there. Issue needs nothing new (OI derives its own key).

### Implementation notes from step 9 (built)

- Send `Idempotency-Key` on **compare init** and **full-quote**: one new UUID per submit; reuse the same key only when retrying that exact body.
- Generate a **new key whenever the body changes**, including after fixing fields that returned `422` — an old key with a new body gets a `422`.
- Retry with the **same key and short backoff** (`1s`, `2s`) on: network errors, timeouts, 5xx, `409` on compare init, and `409 request_in_progress` on full-quote. Do **not** retry a `422` as-is.
- Disable the submit button while a request is in flight; the key only protects what still gets through.
- On full-quote replay, `resume_token` is newly issued each time but earlier tokens remain valid.
- Live on stage and `main` now — no backend dependency outstanding.
