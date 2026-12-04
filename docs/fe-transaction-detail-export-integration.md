# Frontend Integration: Transaction Detail Export (CSV)

**Date:** November 30, 2026  
**Related Backend Handoff:** [be-transaction-detail-export-handoff.md](./be-transaction-detail-export-handoff.md)  
**Apps Updated:** `agent`, `admin`

---

## Summary

Replaced client-side single-transaction CSV generation in both the Agent Portal and Admin Portal with downloads streamed from the backend endpoint `GET /api/v1/transactions/{identifier}/export` through Next.js BFF route handlers.

---

## Changes Implemented

### 1. Agent Portal (`agent/`)

- **`agent/src/lib/api-helpers.ts`**
  - Added `proxyFileDownload(req, upstreamPath)` to stream binary/CSV responses from `${BASE_URL}${upstreamPath}` without parsing or re-encoding the body.
  - Preserves `Content-Type`, `Content-Disposition`, and `Cache-Control: no-store` headers on `2xx` responses, and passes through upstream JSON errors (e.g. `404` / `401`) on non-`2xx` responses.
- **`agent/src/app/api/transactions/[id]/export/route.ts`** *(new)*
  - Added `GET /api/transactions/[id]/export` BFF handler calling `proxyFileDownload(req, \`/transactions/${encodeURIComponent(id)}/export\`)`.
- **`agent/src/app/(portal)/sales/transactions/[id]/transaction-detail-client.tsx`**
  - Removed the client-side CSV builder (`exportRows`, `escapeCsvCell`, `exportDateParts`, `parseDisplayDate`, `formatCompactTravelDates`, `toFiniteNumber`, `exportAmount`, and `useAgentUser`).
  - Updated `DownloadMenu` to accept `authFetch` and `proposalNumber` and call `GET /api/transactions/${encodeURIComponent(identifier)}/export` (preferring `proposalNumber`, falling back to `fileBase`).
  - Reads the filename from `Content-Disposition` (fallback: `transaction-${identifier}.csv`), downloads the blob, and surfaces error messages (e.g. `404` "Transaction not found") via `toast.error`.

### 2. Admin Portal (`admin/`)

- **`admin/src/app/api/admin/transactions/[id]/export/route.ts`** *(new)*
  - Added `GET /api/admin/transactions/[id]/export` BFF handler using the existing `proxyFileDownload(req, \`/transactions/${encodeURIComponent(id)}/export\`)`.
- **`admin/src/components/transactions/transaction-detail-client.tsx`**
  - Removed `summaryToCsvRow()` and `exportToCSV` usage.
  - Wired the CSV option in `ExportMenu` to `downloadExport(authFetch, \`/api/admin/transactions/${encodeURIComponent(identifier)}/export\`, \`transaction-${identifier}.csv\`)` (preferring `summary.proposalNumber`, falling back to route `id`), with `isExporting` busy state.
- **`admin/src/components/agents/agent-cases-client.tsx`**
  - Added `ExportMenu` (PDF and CSV) in `CaseDetailDialog`'s header alongside `StatusPill`.
  - CSV export calls `downloadExport` against `/api/admin/transactions/${encodeURIComponent(identifier)}/export` (preferring `summary.proposalNumber`, falling back to `transactionId`).
  - PDF export calls `downloadCoverageSummary(toPolicyPdfData(summary))`.

---

## Traveller Details (Open Question Alignment)

- Both `agent` (`transaction-detail-client.tsx`) and `admin` (`transaction-summary-cards.tsx`) already render each traveller's date of birth and gender in the transaction detail UI, matching the backend CSV export behavior.

---

## Verification

- `cd agent && npx tsc --noEmit` — passed (exit code `0`)
- `cd admin && npx tsc --noEmit` — passed (exit code `0`)

> **Note:** End-to-end CSV downloads require backend PR #58 (`GET /api/v1/transactions/{identifier}/export`) to be deployed to the target environment.
