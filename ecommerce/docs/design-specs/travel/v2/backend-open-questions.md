# Open questions for the OI backend team — travel insurance

Compiled 11 December 2026 from the multi-traveller revision spec, the post-payment issuance spec, the API integration findings, and FE change notes steps 7–9 (traveller age check, optional lead for Individual parties, retries and double submits).

Questions are grouped by area. Items already answered by steps 7–9 are listed at the end so they are not re-asked.

---

## 1. Traveller age validation (`POST /api/v1/travel/travellers/age-groups/validate`)

1. ~~**Rate limit vs. server-side callers.**~~ **Answered (11 Dec 2026):** Backend confirmed the 30/min per-IP rate limit is public-API protection; keep the Next.js server-side BFF proxy (`/api/travel-insurance/age-groups/validate`) appending `Authorization: Bearer ${BACKEND_TOKEN}` so rate limits are bypassed without exposing credentials to the browser.
2. ~~**`insurable_by` / `not_checked` / `is_valid` semantics.**~~ **Answered (11 Dec 2026):** Status/advisory signals only — not strictly enforced by the backend. Actionable on the frontend as non-blocking warnings when an age group/band is not insurable for a given insurer (since insurers have different age bands).
3. ~~**`not_checked` and per-insurer `is_valid`.**~~ **Answered (11 Dec 2026):** Same as #2 — advisory status only; safe to proceed to compare and treat per-insurer `is_valid: false` as a non-blocking warning.
4. ~~**Coverage of the check.**~~ **Settled (11 Dec 2026):** Yes — `age-groups/validate` applies the same rules as compare for annual and multi-destination trips, evaluating age on the departure date.
5. ~~**Insurable age ranges.**~~ **Settled (11 Dec 2026):** Handled by `POST /api/v1/travel/travellers/age-groups/validate` (`insurable_by` / `insurers[]` per traveller). No hardcoded FE range table needed.
6. ~~**Add-on eligibility.**~~ **Settled (11 Dec 2026):** No special add-on eligibility rules (`covid19`, `hazardous_sports`, `sports_equipment`, `cruise`).

## 2. Compare and plan cards

7. ~~**Oona age validation at full-quote.**~~ **Settled (11 Dec 2026):** Covered at stage 1 by `age-groups/validate` (see #5); non-insurable insurers surface as view-only warnings on the FE.
8. ~~**`age` basis for annual trips.**~~ **Settled (11 Dec 2026):** Handled by the backend (departure date basis).
9. ~~**Family/Group `traveller_premiums`.**~~ **Settled (11 Dec 2026):** Yes — `traveller_premiums` are always populated for Family/Group on Malayan.
10. ~~**Re-pricing between compare and full-quote.**~~ **Settled (11 Dec 2026):** Yes — full-quote total can differ from the compare card total; `data.premium.amount` is always authoritative.

## 3. Party type and lead (post step-8)

11. ~~**Individual party without a lead — downstream behaviour.**~~ **Settled (11 Dec 2026):** Lead is either the first adult or the lead selected at `/travelers` (canonicalized to row 0); backend defaults row 0 as lead when `is_lead` is omitted.
12. ~~**Non-lead travellers in an Individual party.**~~ **Settled (11 Dec 2026):** Yes — lead's proposal number is the only entry point (member proposal numbers `404` on retrieve).
13. ~~**Several `is_lead` flags.**~~ **Settled (11 Dec 2026):** The UI does not permit multiple leads (`validateTravellerSet` + radio selection enforce exactly one lead).

## 4. Issue and policy retrieval

14. **Resume detail for groups.** Group is paid as one (no splitting). Still verify against the live API whether `paid_not_issued` resume includes `data.quotes[]` with per-member `status` and `policy_no`.
15. ~~**`certificate_url`.**~~ **Settled (11 Dec 2026):** Backend field (`issued.certificate_url` in `policy-types.ts`); populated by the backend when available.
16. ~~**eCOC by email.**~~ **Settled (11 Dec 2026):** Yes — handled by the backend.
17. **Stream endpoint access.** Should browsers connect to `stream_path` on the OI API base URL directly (CORS currently allows stage, production and `localhost:3000`), or is a proxy route expected? Other origins (preview deployments) would need the proxy.
18. ~~**Admin-settled held quotes.**~~ **Settled (11 Dec 2026):** Yes — backend handles this and the resume response indicates `completed` with the policies.

## 5. API contract

19. ~~**`slug` value.**~~ **Settled (11 Dec 2026):** Hardcoded as `"travel-insurance"` for this project (configured in the admin portal; programmatic retrieval to be asked later).
20. ~~**Compare SSE stream.**~~ **Settled (11 Dec 2026):** SSE is the new mechanism replacing polling (`useTravelCompare` listens to `EventSource` on `stream_path` when returned, with polling retained as fallback).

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
