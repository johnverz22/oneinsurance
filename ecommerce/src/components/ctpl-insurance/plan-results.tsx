'use client'

import { useMemo, useState } from 'react'
import { SlidersHorizontal, RotateCcw, AlertCircle, Check } from 'lucide-react'
import { COMPANIES } from '@/constants/companies'
import { cn } from '@/lib/utils'
import type { CtplCompareStatus, CtplCompareError } from '@/hooks/use-ctpl-compare'
import type { CtplPlan } from '@/types/ctpl-insurance'
import { PlanRow, getPlanPremium } from './plan-row'
import { PlanRowSkeleton } from './plan-row-skeleton'

type SortOption = 'lowest-premium' | 'highest-sum'

function getMaxSumInsured(plan: CtplPlan): number {
  let max = 0
  for (const b of plan.MainBenefits) {
    const val = Number(String(b.Silimit ?? '').replace(/,/g, ''))
    if (!Number.isNaN(val) && val > max) {
      max = val
    }
  }
  return max
}

interface PlanResultsProps {
  vehicleTitle: string
  status: CtplCompareStatus
  plans: CtplPlan[]
  error: CtplCompareError | null
  onSelectPlan: (plan: CtplPlan) => void
  onRetry: () => void
  onChooseAnotherClass: () => void
}

export function PlanResults({
  vehicleTitle,
  status,
  plans,
  error,
  onSelectPlan,
  onRetry,
  onChooseAnotherClass,
}: PlanResultsProps) {
  const [sortBy, setSortBy] = useState<SortOption>('lowest-premium')
  const [selectedProviders, setSelectedProviders] = useState<string[]>([])
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  // Available providers from received plans
  const availableProviders = useMemo(() => {
    const codes = Array.from(new Set(plans.map((p) => p.CarrierCode)))
    return codes.map((code) => {
      const match = COMPANIES.find((c) => c.carrierCode === code)
      return {
        code,
        name: match?.companyName ?? code,
      }
    })
  }, [plans])

  const toggleProvider = (code: string) => {
    setSelectedProviders((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }

  // Filtered and sorted plans
  const visiblePlans = useMemo(() => {
    const filtered =
      selectedProviders.length === 0
        ? plans
        : plans.filter((p) => selectedProviders.includes(p.CarrierCode))

    return [...filtered].sort((a, b) => {
      if (sortBy === 'highest-sum') {
        return getMaxSumInsured(b) - getMaxSumInsured(a)
      }
      const pa = getPlanPremium(a) ?? Number.POSITIVE_INFINITY
      const pb = getPlanPremium(b) ?? Number.POSITIVE_INFINITY
      return pa - pb
    })
  }, [plans, selectedProviders, sortBy])

  if (status === 'idle') return null

  const liveAnnouncement =
    status === 'loading'
      ? `Searching for the best ${vehicleTitle} CTPL plans for you.`
      : status === 'partial'
        ? `Showing ${plans.length} ${plans.length === 1 ? 'plan' : 'plans'} so far while checking more insurers.`
        : status === 'ready'
          ? plans.length === 0
            ? `No plans available for ${vehicleTitle}.`
            : `${visiblePlans.length} ${visiblePlans.length === 1 ? 'plan' : 'plans'} available for ${vehicleTitle}.`
          : error?.message ?? 'Unable to load plans.'

  const filterControls = (
    <div className="space-y-6">
      {/* Sort */}
      <div>
        <h4 className="text-sm font-bold text-[var(--text-main)] dark:text-[var(--text-main)]">
          Sort plans
        </h4>
        <div className="mt-2.5 flex flex-col gap-2">
          <button
            type="button"
            aria-pressed={sortBy === 'lowest-premium'}
            onClick={() => setSortBy('lowest-premium')}
            className={cn(
              'flex min-h-11 w-full items-center justify-between rounded-md border px-3.5 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#006838] dark:focus-visible:outline-white',
              sortBy === 'lowest-premium'
                ? 'border-[#006838] bg-[#e2eddb] font-semibold text-[#006838] dark:border-[#d0e3c8] dark:bg-[#304538] dark:text-[#d0e3c8]'
                : 'border-[#dfe7df] bg-white text-[var(--text-sub)] hover:bg-[#f1f2f0] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-sub)] dark:hover:bg-[#303232]'
            )}
          >
            <span>Lowest premium</span>
            {sortBy === 'lowest-premium' && <Check className="size-4 shrink-0" aria-hidden="true" />}
          </button>

          <button
            type="button"
            aria-pressed={sortBy === 'highest-sum'}
            onClick={() => setSortBy('highest-sum')}
            className={cn(
              'flex min-h-11 w-full items-center justify-between rounded-md border px-3.5 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#006838] dark:focus-visible:outline-white',
              sortBy === 'highest-sum'
                ? 'border-[#006838] bg-[#e2eddb] font-semibold text-[#006838] dark:border-[#d0e3c8] dark:bg-[#304538] dark:text-[#d0e3c8]'
                : 'border-[#dfe7df] bg-white text-[var(--text-sub)] hover:bg-[#f1f2f0] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-sub)] dark:hover:bg-[#303232]'
            )}
          >
            <span>Highest sum insured</span>
            {sortBy === 'highest-sum' && <Check className="size-4 shrink-0" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Provider filter */}
      {availableProviders.length > 0 && (
        <div>
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[var(--text-main)] dark:text-[var(--text-main)]">
              Providers
            </h4>
            {selectedProviders.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedProviders([])}
                className="min-h-11 px-1 text-xs font-semibold text-[#006838] hover:underline dark:text-[#d0e3c8]"
              >
                Clear
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2 lg:flex-col">
            {availableProviders.map((provider) => {
              const active = selectedProviders.includes(provider.code)
              return (
                <button
                  key={provider.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleProvider(provider.code)}
                  className={cn(
                    'inline-flex min-h-11 items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#006838] dark:focus-visible:outline-white lg:w-full',
                    active
                      ? 'border-[#006838] bg-[#e2eddb] font-semibold text-[#006838] dark:border-[#d0e3c8] dark:bg-[#304538] dark:text-[#d0e3c8]'
                      : 'border-[#dfe7df] bg-white text-[var(--text-sub)] hover:bg-[#f1f2f0] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-sub)] dark:hover:bg-[#303232]'
                  )}
                >
                  <span className="truncate">{provider.name}</span>
                  {active && <Check className="size-4 shrink-0" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div
      id="ctpl-plans"
      tabIndex={-1}
      className="mt-12 scroll-mt-24 border-t border-[#dfe7df] pt-10 focus:outline-hidden dark:border-[#3d4140]"
    >
      {/* Polite live region for screen readers */}
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-xl font-bold text-[var(--text-main)] sm:text-2xl dark:text-[var(--text-main)]">
            {vehicleTitle} CTPL plans
          </h3>
          <p className="mt-1 text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            {status === 'loading' && 'Searching for the best plans for you…'}
            {status === 'partial' &&
              `Showing ${plans.length} ${plans.length === 1 ? 'plan' : 'plans'} — checking more insurers…`}
            {status === 'ready' &&
              plans.length > 0 &&
              `Showing ${visiblePlans.length} of ${plans.length} ${plans.length === 1 ? 'plan' : 'plans'}.`}
          </p>
        </div>

        {/* Mobile filter toggle (sm only) */}
        {(status === 'partial' || status === 'ready') && plans.length > 0 && (
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-md border border-[#dfe7df] bg-white px-4 py-2 text-sm font-semibold text-[var(--text-main)] hover:bg-[#f1f2f0] md:hidden dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-main)] dark:hover:bg-[#303232]"
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            <span>{mobileFiltersOpen ? 'Hide filters' : 'Filters & sort'}</span>
          </button>
        )}
      </div>

      {/* Loading state */}
      {status === 'loading' && (
        <div className="mt-6 space-y-4">
          <PlanRowSkeleton />
          <PlanRowSkeleton />
          <PlanRowSkeleton />
        </div>
      )}

      {/* Error state */}
      {status === 'error' && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 p-6 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-[#dc2626] dark:text-red-400" aria-hidden="true" />
            <div className="flex-1">
              <h4 className="text-base font-bold">Unable to load CTPL plans</h4>
              <p className="mt-1 text-sm leading-relaxed">
                {error?.message ?? 'Something went wrong while fetching quotes.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#006838] px-4 py-2 text-sm font-semibold text-white hover:bg-[#00552e] focus-visible:outline-2 focus-visible:outline-[#006838] dark:focus-visible:outline-white"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={onChooseAnotherClass}
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#dfe7df] bg-white px-4 py-2 text-sm font-semibold text-[var(--text-main)] hover:bg-[#f1f2f0] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-main)]"
                >
                  Try another vehicle class
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {status === 'ready' && plans.length === 0 && (
        <div className="mt-6 rounded-lg border border-[#dfe7df] bg-white p-8 text-center dark:border-[#3d4140] dark:bg-[#262828]">
          <h4 className="text-lg font-bold text-[var(--text-main)] dark:text-[var(--text-main)]">
            No plans available for this vehicle class
          </h4>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            No insurers returned a live quote for {vehicleTitle} right now. You can retry or select a different vehicle class above.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onChooseAnotherClass}
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#006838] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#00552e] focus-visible:outline-2 focus-visible:outline-[#006838] dark:focus-visible:outline-white"
            >
              Try another vehicle class
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-[#dfe7df] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--text-main)] hover:bg-[#f1f2f0] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-main)]"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* Partial / Ready with plans */}
      {(status === 'partial' || status === 'ready') && plans.length > 0 && (
        <div className="mt-6 flex flex-col gap-6 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start">
          {/* Mobile collapsible filters */}
          {mobileFiltersOpen && (
            <aside
              aria-label="Filter and sort CTPL plans"
              className="rounded-lg border border-[#dfe7df] bg-white p-4 md:hidden dark:border-[#3d4140] dark:bg-[#262828]"
            >
              {filterControls}
            </aside>
          )}

          {/* Tablet (md) and Desktop (lg 248px rail) filters */}
          <aside
            aria-label="Filter and sort CTPL plans"
            className="hidden rounded-lg border border-[#dfe7df] bg-white p-5 md:block dark:border-[#3d4140] dark:bg-[#262828]"
          >
            {filterControls}
          </aside>

          {/* Plan rows */}
          <div className="space-y-4">
            {visiblePlans.length === 0 ? (
              <div className="rounded-lg border border-[#dfe7df] bg-white p-6 text-center dark:border-[#3d4140] dark:bg-[#262828]">
                <p className="text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                  No plans match your selected provider filter.
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedProviders([])}
                  className="mt-3 inline-flex min-h-11 items-center justify-center rounded-md border border-[#006838] px-4 py-2 text-sm font-semibold text-[#006838] hover:bg-[#f1f2f0] dark:border-[#d0e3c8] dark:text-[#d0e3c8] dark:hover:bg-[#303232]"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              visiblePlans.map((plan) => (
                <PlanRow
                  key={`${plan.CarrierCode}::${plan.CarrierPlanCode}`}
                  plan={plan}
                  onSelect={onSelectPlan}
                />
              ))
            )}

            {status === 'partial' && <PlanRowSkeleton />}
          </div>
        </div>
      )}
    </div>
  )
}
