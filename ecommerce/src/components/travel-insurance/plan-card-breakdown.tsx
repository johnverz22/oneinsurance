'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { PlanBreakdownRow } from '@/utils/travel/plan-view-model'
import { formatAmount as money } from '@/utils/currency'
import { cn } from '@/lib/utils'

interface PlanCardBreakdownProps {
  rows: PlanBreakdownRow[]
  currency: string
  hasMoreThanFour: boolean
}

export function PlanCardBreakdown({
  rows,
  currency,
  hasMoreThanFour,
}: PlanCardBreakdownProps) {
  const [showAll, setShowAll] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  if (rows.length === 0) return null

  const visibleRows = hasMoreThanFour && !showAll ? rows.slice(0, 3) : rows

  const listMarkup = (
    <div className="space-y-2">
      <ul className="divide-y divide-[#dfe7df] dark:divide-[#3d4140]" aria-label="Price per traveller">
        {visibleRows.map((row) => (
          <li
            key={row.index}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-[var(--text-main)]">{row.label}</span>
                {row.isLead && (
                  <span className="rounded bg-[#e2eddb] px-1.5 py-0.5 text-[10px] font-semibold text-[#006838] dark:bg-[#006838]/30 dark:text-[#d0e3c8]">
                    Lead
                  </span>
                )}
              </div>
              <p
                className={cn(
                  'mt-0.5 text-xs',
                  row.isInsurable
                    ? 'text-[var(--text-sub)]'
                    : 'font-medium text-[var(--warn-text)]'
                )}
              >
                {row.isInsurable
                  ? `${row.ageGroupLabel} · ${row.age} yrs · ${row.ageBandText}`
                  : `Not insurable · priced on ${row.ageBandText.replace('age band ', 'band ')}`}
              </p>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-main)]">
              {currency} {money(row.premium)}
            </span>
          </li>
        ))}
      </ul>

      {hasMoreThanFour && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="text-xs font-semibold text-[#006838] underline underline-offset-2 hover:text-[#00552e] dark:text-[#d0e3c8]"
        >
          {showAll ? 'Show fewer travellers' : `Show all ${rows.length} travellers`}
        </button>
      )}
    </div>
  )

  return (
    <div className="mt-3 rounded-lg border border-[#dfe7df] bg-[var(--subtle)] px-3 py-2.5 dark:border-[#3d4140]">
      {/* SM: collapsed disclosure by default */}
      <div className="sm:hidden">
        <button
          type="button"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-semibold text-[var(--text-main)]"
        >
          <span>Price per traveller ({rows.length})</span>
          <ChevronDown
            className={cn('size-4 transition-transform', mobileOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
        {mobileOpen && <div className="mt-2.5">{listMarkup}</div>}
      </div>

      {/* MD/LG: always visible */}
      <div className="hidden sm:block">
        <p className="mb-2 text-xs font-semibold text-[var(--text-main)]">
          Price per traveller
        </p>
        {listMarkup}
      </div>
    </div>
  )
}
