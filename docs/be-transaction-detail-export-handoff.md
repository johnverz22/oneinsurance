# Backend Handoff: Transaction Detail Export (CSV)

**Date:** November 27, 2026
**Target:** Frontend team (Agent Portal and Admin, transaction detail view)
**Backend change:** PR #58 (`feature/transaction-detail-export`). Not on staging until it is merged and deployed.

---

## Summary

The transaction detail view's **Export** builds its CSV in the browser by flattening the view object (`unosure-transaction-{payment}-preview.csv`). Please replace it with a download from the new backend endpoint below.

Problems with the current file:

| Problem | Example from the current file |
|---|---|
| Unreadable keys | `policy details.coverage.Medical & emergency expenses.0.1` |
| The same fact repeated | travellers listed twice; `holder` = `insured`; `route` = `trip route`; `agent code` = `partner code`; the date four ways |
| Display text instead of data | `₱3,454.59`, `Oct 23, 2026`, `Dec 12 – Dec 18, 2026`, and `N/A` / `Not available` / `Not issued` for a missing value |
| Wrong values on a pending sale | a policy number and `₱0.00` commission while the status is `Pending` |
| Internal ID exported | `id` |

---

## Endpoint

```
GET /api/v1/transactions/{identifier}/export
```

- **Auth:** `Authorization: Bearer <token>` (Sanctum), the same token as `GET /transactions/{identifier}`.
- **`{identifier}`:** proposal number, merchant transaction ID or transaction ID, as for the detail endpoint.
- **Who may call it:** an admin for any transaction, an agent for their own.

### Responses

| Status | When | Body |
|---|---|---|
| `200` | allowed | the CSV file (below) |
| `404` | the transaction does not exist **or** belongs to another agent | `{"success": false, "message": "Transaction not found", "data": null}` |
| `401` | no or bad token | Sanctum's JSON |

### 200 headers

```
Content-Type: text/csv; charset=UTF-8
Content-Disposition: attachment; filename=transaction-{proposal_number}-{YYYY-MM-DD}.csv
Cache-Control: no-store
```

The body starts with a UTF-8 BOM so Excel shows `₱` and accented names correctly. Do not strip it.

---

## File layout

One table, four columns: `Section, Field, Value, Note`.

```csv
Section,Field,Value,Note
Transaction,"Proposal number",MIC-TMPHPC2-261024-000002,
Transaction,Status,completed,
Transaction,"Payment status",PAID,
Transaction,"Payment status code",00,
Transaction,"Created at",2026-10-23T00:22:00+00:00,
Payment,"Merchant transaction ID",MER-1,
Payment,Amount,3454.59,
Payment,"Paid amount",3454.59,
Payment,Currency,PHP,
Payment,"Payment brand",GCash,
Payment,"Transaction date","2026-10-24 09:00:00",
Policy,"Policy number",POL-77,
Policy,"Certificate number","ECOC-1, ECOC-2",
Policy,Insurer,"Malayan Insurance",
Policy,Product,"Travel Master",
Policy,"Line of business","Travel Insurance",
Policy,Plan,"TM Asian",
Policy,"Plan sum insured",500000.00,
Policy,"Policy holder","Ana B Cruz",
Policy,"Issued at",2026-10-24T01:00:00+00:00,
Agent,"Agent code",AGT-7,
Commission,"Net commission",345.46,
Trip,"Trip type",single,
Trip,"Origin country",PH,
Trip,"Destination countries",JP,
Trip,"Return destination",PH,
Trip,"Departure date",2026-12-12,
Trip,"Return date",2026-12-18,
Trip,"Traveller count",2,
"Traveller 1",Name,"Ana B Cruz",
"Traveller 1","Principal applicant",Yes,
"Traveller 1","Date of birth",1988-04-12,
"Traveller 1",Gender,female,
"Traveller 1","Certificate number",ECOC-1,
"Traveller 1","Selected add-ons",covid19,
"Traveller 2",Name,"Ben Cruz",
...
"Coverage - Medical","Emergency medical expenses",500000.00,
"Coverage - Medical","Emergency evacuation",Included,"Actual Cost"
Add-on,"COVID-19 Protection",250000.00,"Selected for Traveller 1"
```

Rules:

- **Each fact appears once.**
- **Amounts** are plain numbers (`3454.59`). The currency is its own row.
- **Dates:** `Created at` and `Issued at` are ISO 8601 with their offset (UTC). Trip dates are `YYYY-MM-DD`. `Transaction date` is as the payment provider sent it.
- **A missing value is an empty cell**, never `N/A`.
- **Net commission** is empty until a commission is logged. That happens when the policy is issued, so it is empty on a pending sale, not `0.00`.
- **Countries** are ISO2 codes (`PH`, `JP`). Destinations are comma-separated.
- **Coverage rows** come from the plan's benefits. A limit with no amount shows `Included`, and the insurer's note (e.g. `Actual Cost`) goes in `Note`.
- **Add-on rows** are the plan's optional benefits. `Note` says `Selected for Traveller 1, Traveller 3` or `Not selected`.
- **A value starting with `=`, `+`, `-` or `@`** gets a leading `'` so a spreadsheet does not run it as a formula.

### Pending vs issued

The trip, travellers and coverages come from the quote the backend keeps **when the policy is issued**. A pending transaction therefore has only these sections: **Transaction, Payment, Policy, Agent, Commission**. Its policy number, certificate number and commission are empty.

If the detail view shows trip or traveller data for a pending transaction, it comes from somewhere else (the resume-quote call, or demo data), and the export will not have it.

### Not in the file

- A traveller's ID number, email, mobile, address and beneficiary are never exported.
- No trip duration. Use the departure and return dates; the FE's inclusive count (7 days for Dec 12–18) and the IGW's pricing count (6) differ.

---

## Frontend changes

1. Replace the client-side CSV builder for one transaction with a call to `GET /transactions/{identifier}/export`. Pass the proposal number.
2. **BFF:** stream the response body through as binary. Keep `Content-Type` and `Content-Disposition`, and don't parse it as JSON or re-encode it. Only `404`/`401` come back as JSON.
3. Save the file with the filename from `Content-Disposition` instead of building `unosure-transaction-…-preview.csv`.
4. On `404`, show "Transaction not found". Don't retry.

```js
const res = await fetch(`/api/v1/transactions/${encodeURIComponent(proposalNumber)}/export`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!res.ok) throw new Error((await res.json()).message);

const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1]
  ?? `transaction-${proposalNumber}.csv`;
const url = URL.createObjectURL(await res.blob());
Object.assign(document.createElement('a'), { href: url, download: name }).click();
URL.revokeObjectURL(url);
```

---

## Questions for the frontend team

- Do users need a CSV of a single transaction, or a printable summary (PDF)? The old filename said "preview".
- Should the export include each traveller's date of birth and gender? They are in the file now because the old export had them; removing them is a small backend change.
