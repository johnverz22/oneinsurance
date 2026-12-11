'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Send, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthFetch } from '@/hooks/use-auth-fetch'
import { useHasHydrated, useIsAuthenticated } from '@/store/admin-auth-store'
import { SearchInput } from '@/components/ui/search-input'
import { PaginationBar } from '@/components/ui/pagination-bar'
import { StatusPill } from '@/components/ui/status-pill'
import { ConfirmDialog } from '@/components/ui/modal'
import { DataTable } from '@/components/ui/data-table'
import { ActionIcon } from '@/components/ui/action-icon'
import { ExportMenu } from '@/components/ui/export-menu'
import { TableHeader } from '@/components/ui/table-header'
import { DateRangeField, type DateRange } from '@/components/ui/date-range-field'
import { SelectField } from '@/components/ui/select-field'
import { exportToCSV } from '@/lib/export-to-csv'
import { downloadExport } from '@/lib/download-export'
import { extractApiError } from '@/lib/api-error'
import { tableMutedCls } from '@/lib/ui-classes'
import type { ReferralPartner, ReferralPartnersResponse, Applicant } from '@/types/admin/people'
import type { Paginated } from '@/types/admin/catalog'

type PartnerTypeFilter = 'agent' | 'referral_partner' | ''

const SIGNUP_URL = `${process.env.NEXT_PUBLIC_AFFILIATE_BASE_URL ?? 'https://stage-agent.oneinsurance.shop'}/signup`

/** Applicant application_type values that map to referral partner */
function isReferralApplicant(a: Applicant): boolean {
  return a.application_type === 'referral_partner' || a.application_type === 'referral'
}

/**
 * A unified row — either a registered agent account or an approved applicant
 * waiting to sign up (no account yet).
 */
type PartnerRow =
  | { kind: 'registered'; data: ReferralPartner }
  | { kind: 'applicant'; data: Applicant }

function rowKey(row: PartnerRow): string {
  return row.kind === 'registered' ? `r-${row.data.id}` : `a-${row.data.id}`
}

function rowEmail(row: PartnerRow): string {
  return row.data.email
}

function rowDisplayName(row: PartnerRow): string {
  if (row.kind === 'applicant') {
    return `${row.data.first_name} ${row.data.last_name}`.trim() || 'N/A'
  }
  const p = row.data
  if (p.name) {
    return p.name
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ')
  }
  return [p.first_name, p.last_name].filter(Boolean).join(' ') || 'N/A'
}

function rowCode(row: PartnerRow): string {
  if (row.kind === 'applicant') return '—'
  const p = row.data
  return (p.settings?.code ?? p.agent_code ?? 'N/A').toUpperCase()
}

function rowPhone(row: PartnerRow): string {
  if (row.kind === 'applicant') return '—'
  return row.data.phone || 'N/A'
}

function rowStatus(row: PartnerRow): string {
  // Approved applicants haven't signed up yet — show a distinct label
  if (row.kind === 'applicant') return 'pending signup'
  return row.data.status
}

function partnerTypeLabel(type: string | null | undefined): string {
  if (type === 'referral_partner') return 'Referral Partner'
  if (type === 'agent') return 'Agent'
  return 'Referral Partner'
}

export function ReferralPartnersTab() {
  const authFetch = useAuthFetch()
  const queryClient = useQueryClient()
  const hasHydrated = useHasHydrated()
  const isAuthenticated = useIsAuthenticated()
  const enabled = hasHydrated && isAuthenticated

  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')
  const [searchDebounced, setSearchDebounced] = useState('')
  const [dateRange, setDateRange] = useState<DateRange | null>(null)
  const dateFrom = dateRange?.from ?? ''
  const dateTo = dateRange?.to ?? ''
  const hasDateFilter = !!dateRange
  const [partnerType, setPartnerType] = useState<PartnerTypeFilter>('referral_partner')

  const [deleteTarget, setDeleteTarget] = useState<ReferralPartner | null>(null)
  const [busy, setBusy] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const isSearching = !!searchDebounced

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  // ── Registered partners (have an agent account) ──────────────────────────

  const {
    data: listData,
    isLoading: listLoading,
    isError: listError,
    error: listErrorObj,
  } = useQuery<ReferralPartnersResponse>({
    queryKey: ['admin-referral-partners', 'list', page, perPage, dateFrom, dateTo, partnerType],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(perPage),
        sort_by: 'created_at',
        sort_order: 'desc',
      })
      if (dateFrom) params.set('date_from', dateFrom)
      if (dateTo) params.set('date_to', dateTo)
      if (partnerType) params.set('partner_type', partnerType)
      const res = await authFetch(`/api/admin/referral-partners?${params}`)
      if (!res.ok) {
        const json = await res.json().catch(() => null)
        throw new Error(extractApiError(json, 'Failed to load referral partners'))
      }
      return (await res.json()) as ReferralPartnersResponse
    },
    enabled: enabled && !isSearching,
  })

  const {
    data: searchData,
    isLoading: searchLoading,
    isError: searchError,
    error: searchErrorObj,
  } = useQuery<ReferralPartnersResponse>({
    queryKey: ['admin-referral-partners', 'search', searchDebounced, partnerType],
    queryFn: async () => {
      const body: { keyword: string; partner_type?: string } = {
        keyword: searchDebounced,
      }
      if (partnerType) body.partner_type = partnerType
      const res = await authFetch('/api/admin/referral-partners/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => null)
        throw new Error(extractApiError(json, 'Failed to search referral partners'))
      }
      return (await res.json()) as ReferralPartnersResponse
    },
    enabled: enabled && isSearching,
  })

  // ── Approved applicants (no account yet, waiting to sign up) ─────────────
  // Always fetched so the tab stays in sync regardless of search/date state.

  const { data: applicantsData } = useQuery<Paginated<Applicant>>({
    queryKey: ['admin-referral-partner-applicants'],
    queryFn: async (): Promise<Paginated<Applicant>> => {
      const params = new URLSearchParams({
        per_page: '100',
        sort_by: 'created_at',
        sort_order: 'desc',
        status: 'approved',
      })
      const res = await authFetch(`/api/admin/applicants?${params}`)
      if (!res.ok) {
        return { data: [], current_page: 1, last_page: 1, total: 0, per_page: 100, from: null, to: null, next_page_url: null, prev_page_url: null }
      }
      const json = await res.json()
      return (json?.data ?? json) as Paginated<Applicant>
    },
    enabled,
  })

  const registeredData = isSearching ? searchData : listData
  const registeredPartners = registeredData?.data?.data ?? []

  // De-duplicate: hide approved applicants whose email already has an account
  const registeredEmails = new Set(registeredPartners.map((p) => p.email.toLowerCase()))
  const pendingApplicants = (applicantsData?.data ?? [])
    .filter(isReferralApplicant)
    .filter((a) => !registeredEmails.has(a.email.toLowerCase()))

  // Client-side filter for the applicant rows to match current search/date
  const filteredApplicants = pendingApplicants.filter((a) => {
    if (isSearching) {
      const q = searchDebounced.toLowerCase()
      return (
        a.first_name.toLowerCase().includes(q) ||
        a.last_name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q)
      )
    }
    if (dateFrom && a.created_at < dateFrom) return false
    if (dateTo && a.created_at > dateTo + 'T23:59:59') return false
    return true
  })

  // Approved-not-yet-registered rows first, then registered partners
  const rows: PartnerRow[] = [
    ...filteredApplicants.map((a): PartnerRow => ({ kind: 'applicant', data: a })),
    ...registeredPartners.map((p): PartnerRow => ({ kind: 'registered', data: p })),
  ]

  const isLoading = isSearching ? searchLoading : listLoading
  const isError = isSearching ? searchError : listError
  const error = isSearching ? searchErrorObj : listErrorObj
  const pagination = isSearching ? undefined : registeredData?.data

  // Total count includes the approved-but-unregistered applicants
  const totalCount = (registeredData?.data?.total ?? 0) + pendingApplicants.length

  const hasActiveFilter = !!(search || dateRange || partnerType)

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin-referral-partners'] })
    await queryClient.invalidateQueries({ queryKey: ['admin-referral-partner-applicants'] })
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/referral-partners/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.message ?? 'Failed to delete referral partner')
      toast.success(json?.message ?? 'Referral partner deleted')
      setDeleteTarget(null)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete referral partner')
    } finally {
      setBusy(false)
    }
  }

  async function handleSendSignupLink(email: string) {
    try {
      const res = await authFetch('/api/admin/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          role: 'agent',
          invitation_url: SIGNUP_URL,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(extractApiError(json, 'Failed to send signup link'))
      toast.success(json?.message ?? `Signup link sent to ${email}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send signup link')
    }
  }

  async function handleExport() {
    if (isSearching) {
      if (rows.length === 0) {
        toast.info('No referral partners to export')
        return
      }
      exportToCSV(
        rows.map((row) => ({
          partner_code: rowCode(row),
          name: rowDisplayName(row),
          email: rowEmail(row),
          phone: rowPhone(row),
          partner_type:
            row.kind === 'registered'
              ? partnerTypeLabel(row.data.partner_type ?? row.data.settings?.partner_type)
              : 'Referral Partner',
          status: rowStatus(row),
        })),
        `referral-partners-${new Date().toISOString().split('T')[0]}.csv`
      )
      toast.success(`Exported ${rows.length} referral partner(s)`)
      return
    }

    setIsExporting(true)
    try {
      const params = new URLSearchParams({
        sort_by: 'created_at',
        sort_order: 'desc',
      })
      if (dateFrom) params.set('date_from', dateFrom)
      if (dateTo) params.set('date_to', dateTo)
      if (partnerType) params.set('partner_type', partnerType)
      const result = await downloadExport(
        authFetch,
        `/api/admin/referral-partners/export?${params}`,
        `referral-partners-${new Date().toISOString().split('T')[0]}.csv`
      )
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      toast.success('Export started')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div>
      <TableHeader
        title="Referral partner management"
        count={totalCount || null}
        noun="referral partner"
      />

      <div className="mt-5">
        <div className="portal-table-filters">
          <form
            role="search"
            aria-label="Search referral partners"
            className="portal-table-filters__form"
            onSubmit={(e) => e.preventDefault()}
          >
            <div className="portal-table-filters__date w-full">
              <DateRangeField
                id="referral-partners-range"
                value={dateRange}
                disabled={isSearching}
                onApply={(range) => {
                  setDateRange(range)
                  setPage(1)
                }}
              />
            </div>
            <div className="portal-table-filters__search w-full">
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v)
                  setPage(1)
                }}
                placeholder="Search referral partners"
              />
            </div>
            <div className="w-full sm:w-auto">
              <label htmlFor="referral-partner-type-filter" className="sr-only">
                Partner type
              </label>
              <SelectField
                id="referral-partner-type-filter"
                value={partnerType}
                onChange={(e) => {
                  setPartnerType(e.target.value as PartnerTypeFilter)
                  setPage(1)
                }}
                className="mt-0 min-h-10 w-full sm:w-48"
              >
                <option value="">All types</option>
                <option value="referral_partner">Referral Partner</option>
                <option value="agent">Agent</option>
              </SelectField>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setDateRange(null)
                  setPartnerType('referral_partner')
                  setPage(1)
                }}
                className="btn-tertiary"
              >
                Clear
              </button>
            )}
            <div
              className="portal-table-filters__actions"
              role="group"
              aria-label="Table actions"
            >
              <ExportMenu
                disabled={isExporting}
                items={[{ id: 'csv', label: 'CSV', onSelect: handleExport }]}
              />
            </div>
          </form>
        </div>
        {isSearching && (
          <p className="mt-2 text-sm text-[var(--text-sub)]">
            Date range does not apply while searching.
          </p>
        )}
      </div>

      <DataTable<PartnerRow>
        className="mt-5"
        minWidth="min-w-[760px]"
        bodyClassName="text-sm"
        columns={[
          {
            header: 'Partner code',
            rowHeader: true,
            className: 'font-normal',
            cell: (row) => (
              <span className={tableMutedCls}>{rowCode(row)}</span>
            ),
          },
          {
            header: 'Name',
            mobile: 'primary',
            cell: (row) => (
              <span className={`font-semibold ${tableMutedCls}`}>
                {rowDisplayName(row)}
              </span>
            ),
          },
          {
            header: 'Email',
            cell: (row) => (
              <span className={tableMutedCls}>{rowEmail(row)}</span>
            ),
          },
          {
            header: 'Phone',
            cell: (row) => (
              <span className={tableMutedCls}>{rowPhone(row)}</span>
            ),
          },
          {
            header: 'Type',
            cell: (row) => (
              <span className={tableMutedCls}>
                {row.kind === 'registered'
                  ? partnerTypeLabel(row.data.partner_type ?? row.data.settings?.partner_type)
                  : 'Referral Partner'}
              </span>
            ),
          },
          {
            header: 'Status',
            mobile: 'badge',
            cell: (row) => <StatusPill status={rowStatus(row)} />,
          },
          {
            header: 'Actions',
            mobile: 'action',
            cell: (row) => {
              if (row.kind === 'applicant') {
                return (
                  <div className="flex items-center gap-1">
                    <ActionIcon
                      label={`Resend signup link to ${rowDisplayName(row)}`}
                      hint="Resend link"
                      onClick={() => handleSendSignupLink(rowEmail(row))}
                    >
                      <Send aria-hidden="true" />
                    </ActionIcon>
                  </div>
                )
              }
              const status = row.data.status?.toLowerCase()
              return (
                <div className="flex items-center gap-1">
                  <ActionIcon
                    href={`/agents/${row.data.id}/profile`}
                    label={`View profile of ${rowDisplayName(row)}`}
                    hint="Profile"
                  >
                    <UserRound aria-hidden="true" />
                  </ActionIcon>
                  <ActionIcon
                    label={`Delete ${rowDisplayName(row)}`}
                    hint="Delete"
                    failure
                    onClick={() => setDeleteTarget(row.data)}
                  >
                    <Trash2 aria-hidden="true" />
                  </ActionIcon>
                  {(status === 'pending' || status === 'for interview') && (
                    <ActionIcon
                      label={`Resend signup link to ${rowDisplayName(row)}`}
                      hint="Resend link"
                      onClick={() => handleSendSignupLink(rowEmail(row))}
                    >
                      <Send aria-hidden="true" />
                    </ActionIcon>
                  )}
                </div>
              )
            },
          },
        ]}
        rows={rows}
        getRowKey={rowKey}
        isLoading={isLoading}
        isError={isError}
        errorMessage={
          error instanceof Error
            ? error.message
            : 'Failed to load referral partners. Please try again.'
        }
        emptyMessage={
          searchDebounced || hasDateFilter
            ? 'No referral partners match your search.'
            : 'No records found.'
        }
      />

      {pagination && (
        <PaginationBar
          className="mt-5"
          currentPage={pagination.current_page}
          lastPage={pagination.last_page}
          total={pagination.total}
          from={pagination.from ?? undefined}
          to={pagination.to ?? undefined}
          onPageChange={setPage}
          perPage={perPage}
          onPerPageChange={(n) => {
            setPerPage(n)
            setPage(1)
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete referral partner?"
        message={
          <>
            Remove{' '}
            <strong>
              {deleteTarget
                ? [deleteTarget.name, deleteTarget.first_name, deleteTarget.last_name]
                    .filter(Boolean)
                    .join(' ') || deleteTarget.email
                : ''}
            </strong>{' '}
            ({deleteTarget?.email})? This action cannot be undone.
          </>
        }
        confirmLabel="Delete"
        loading={busy}
        destructive
      />
    </div>
  )
}
