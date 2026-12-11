'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Briefcase,
  Check,
  Send,
  Trash2,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthFetch } from '@/hooks/use-auth-fetch'
import { useHasHydrated, useIsAuthenticated } from '@/store/admin-auth-store'
import { SearchInput } from '@/components/ui/search-input'
import { PaginationBar } from '@/components/ui/pagination-bar'
import { StatusPill } from '@/components/ui/status-pill'
import { ConfirmDialog } from '@/components/ui/modal'
import { DataTable } from '@/components/ui/data-table'
import { tableMutedCls } from '@/lib/ui-classes'
import { ActionIcon } from '@/components/ui/action-icon'
import { ExportMenu } from '@/components/ui/export-menu'
import { TableHeader } from '@/components/ui/table-header'
import { DateRangeField, type DateRange } from '@/components/ui/date-range-field'
import { exportToCSV } from '@/lib/export-to-csv'
import { downloadExport } from '@/lib/download-export'
import { extractApiError } from '@/lib/api-error'
import type { Agent, AgentsResponse, Applicant } from '@/types/admin/people'
import type { Paginated } from '@/types/admin/catalog'

const SIGNUP_URL = `${process.env.NEXT_PUBLIC_AFFILIATE_BASE_URL ?? 'https://stage-agent.oneinsurance.shop'}/signup`

/** Applicant application_type values that map to a licensed agent */
function isAgentApplicant(a: Applicant): boolean {
  return a.application_type === 'agent'
}

/**
 * A unified row — either a registered agent account or an approved applicant
 * waiting to sign up (no account yet).
 */
type AgentRow =
  | { kind: 'registered'; data: Agent }
  | { kind: 'applicant'; data: Applicant }

function rowKey(row: AgentRow): string {
  return row.kind === 'registered' ? `r-${row.data.id}` : `a-${row.data.id}`
}

function rowEmail(row: AgentRow): string {
  return row.data.email
}

function rowDisplayName(row: AgentRow): string {
  if (row.kind === 'applicant') {
    return `${row.data.first_name} ${row.data.last_name}`.trim() || 'N/A'
  }
  const a = row.data
  if (a.name) {
    return a.name
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ')
  }
  return [a.first_name, a.last_name].filter(Boolean).join(' ') || 'N/A'
}

function rowCode(row: AgentRow): string {
  if (row.kind === 'applicant') return 'N/A'
  const a = row.data
  return (a.settings?.code ?? a.agent_code ?? 'N/A').toUpperCase()
}

function rowPhone(row: AgentRow): string {
  if (row.kind === 'applicant') return 'N/A'
  return row.data.phone || 'N/A'
}

function rowStatus(row: AgentRow): string {
  if (row.kind === 'applicant') return 'pending signup'
  return row.data.status
}

export function AgentsTab() {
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

  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null)
  const [activateTarget, setActivateTarget] = useState<Agent | null>(null)
  const [busy, setBusy] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const isSearching = !!searchDebounced

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  // ── Registered agents (have an account) ─────────────────────────────────

  const {
    data: listData,
    isLoading: listLoading,
    isError: listError,
    error: listErrorObj,
  } = useQuery<AgentsResponse>({
    queryKey: ['admin-agents', 'list', page, perPage, dateFrom, dateTo],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: String(perPage),
        sort_by: 'created_at',
        sort_order: 'desc',
        partner_type: 'agent',
      })
      if (dateFrom) params.set('date_from', dateFrom)
      if (dateTo) params.set('date_to', dateTo)
      const res = await authFetch(`/api/admin/agents?${params}`)
      if (!res.ok) {
        const json = await res.json().catch(() => null)
        throw new Error(extractApiError(json, 'Failed to load agents'))
      }
      return (await res.json()) as AgentsResponse
    },
    enabled: enabled && !isSearching,
  })

  const {
    data: searchData,
    isLoading: searchLoading,
    isError: searchError,
    error: searchErrorObj,
  } = useQuery<AgentsResponse>({
    queryKey: ['admin-agents', 'search', searchDebounced],
    queryFn: async () => {
      const res = await authFetch('/api/admin/agents/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: searchDebounced, partner_type: 'agent' }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => null)
        throw new Error(extractApiError(json, 'Failed to search agents'))
      }
      return (await res.json()) as AgentsResponse
    },
    enabled: enabled && isSearching,
  })

  // ── Approved applicants (no account yet, waiting to sign up) ─────────────

  const { data: applicantsData } = useQuery<Paginated<Applicant>>({
    queryKey: ['admin-agent-applicants'],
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
  const registeredAgents = registeredData?.data?.data ?? []

  const registeredEmails = new Set(registeredAgents.map((a) => a.email.toLowerCase()))
  const pendingApplicants = (applicantsData?.data ?? [])
    .filter(isAgentApplicant)
    .filter((a) => !registeredEmails.has(a.email.toLowerCase()))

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

  const rows: AgentRow[] = [
    ...filteredApplicants.map((a): AgentRow => ({ kind: 'applicant', data: a })),
    ...registeredAgents.map((a): AgentRow => ({ kind: 'registered', data: a })),
  ]

  const isLoading = isSearching ? searchLoading : listLoading
  const isError = isSearching ? searchError : listError
  const error = isSearching ? searchErrorObj : listErrorObj
  const pagination = isSearching ? undefined : registeredData?.data
  const totalCount = (registeredData?.data?.total ?? 0) + pendingApplicants.length

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin-agents'] })
    await queryClient.invalidateQueries({ queryKey: ['admin-agent-applicants'] })
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setBusy(true)
    try {
      const res = await authFetch(`/api/admin/agents/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.message ?? 'Failed to delete agent')
      toast.success(json?.message ?? 'Agent deleted')
      setDeleteTarget(null)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete agent')
    } finally {
      setBusy(false)
    }
  }

  async function handleActivate() {
    if (!activateTarget) return
    setBusy(true)
    try {
      const res = await authFetch('/api/auth/activate-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: activateTarget.id }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.message ?? 'Failed to activate agent')
      toast.success(json?.message ?? 'Agent activated')
      setActivateTarget(null)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to activate agent')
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
        toast.info('No agents to export')
        return
      }
      exportToCSV(
        rows.map((row) => ({
          agent_code: rowCode(row),
          name: rowDisplayName(row),
          email: rowEmail(row),
          phone: rowPhone(row),
          status: rowStatus(row),
        })),
        `agents-${new Date().toISOString().split('T')[0]}.csv`
      )
      toast.success(`Exported ${rows.length} agent(s)`)
      return
    }

    setIsExporting(true)
    try {
      const params = new URLSearchParams({
        sort_by: 'created_at',
        sort_order: 'desc',
        partner_type: 'agent',
      })
      if (dateFrom) params.set('date_from', dateFrom)
      if (dateTo) params.set('date_to', dateTo)
      const result = await downloadExport(
        authFetch,
        `/api/admin/agents/export?${params}`,
        `agents-${new Date().toISOString().split('T')[0]}.csv`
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
        title="Agent management"
        count={totalCount || null}
        noun="agent"
      />

      <div className="mt-5">
        <div className="portal-table-filters">
          <form
            role="search"
            aria-label="Search agents"
            className="portal-table-filters__form"
            onSubmit={(e) => e.preventDefault()}
          >
            <div className="portal-table-filters__date w-full">
              <DateRangeField
                id="agents-range"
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
                placeholder="Search agents"
              />
            </div>
            {(search || dateRange) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setDateRange(null)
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

      <DataTable<AgentRow>
        className="mt-5"
        minWidth="min-w-[760px]"
        bodyClassName="text-sm"
        columns={[
          {
            header: 'Agent code',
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
            className: 'whitespace-nowrap',
            cell: (row) => (
              <span className={tableMutedCls}>{rowPhone(row)}</span>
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
            className: 'py-3',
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
                    href={`/agents/${row.data.id}/cases`}
                    label={`View cases for ${rowDisplayName(row)}`}
                    hint="Cases"
                  >
                    <Briefcase aria-hidden="true" />
                  </ActionIcon>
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
                  {status === 'inactive' && (
                    <ActionIcon
                      label={`Activate ${rowDisplayName(row)}`}
                      hint="Activate"
                      onClick={() => setActivateTarget(row.data)}
                    >
                      <Check aria-hidden="true" />
                    </ActionIcon>
                  )}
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
            : 'Failed to load agents. Please try again.'
        }
        emptyMessage={
          searchDebounced || hasDateFilter
            ? 'No agents match your search.'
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
        title="Delete agent?"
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
        confirmLabel="Delete agent"
        loading={busy}
        destructive
      />

      <ConfirmDialog
        open={!!activateTarget}
        onClose={() => setActivateTarget(null)}
        onConfirm={handleActivate}
        title="Activate agent?"
        message={
          <>
            Activate{' '}
            <strong>
              {activateTarget
                ? [activateTarget.name, activateTarget.first_name, activateTarget.last_name]
                    .filter(Boolean)
                    .join(' ') || activateTarget.email
                : ''}
            </strong>
            ? The agent will regain access to the portal.
          </>
        }
        confirmLabel="Activate"
        loading={busy}
      />
    </div>
  )
}
