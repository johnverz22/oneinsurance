'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { PlanBreakdownRow } from '@/utils/travel/plan-view-model'
import { formatTravellerRowLabel } from '@/utils/travel/plan-view-model'
import { formatAmount as money } from '@/utils/currency'
import { cn } from '@/lib/utils'

interface TravellerPriceListProps {
  rows: PlanBreakdownRow[]
  currency: string
  hasMoreThanFour: boolean
  className?: string
}

/** Per-traveller premium list shown in the price column of a plan card. */
export function TravellerPriceList({
  rows,
  currency,
  hasMoreThanFour,
  className,
}: TravellerPriceListProps) {
  const [showAll, setShowAll] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  if (rows.length === 0) return null

  const visibleRows = hasMoreThanFour && !showAll ? rows.slice(0, 3) : rows

  const list = (
    <>
      <ul className="traveller-price-list__rows" aria-label="Price per traveler">
        {visibleRows.map((row) => (
          <li key={row.index} className="traveller-price-list__row">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <span className="font-medium text-[var(--text-main)]">
                {formatTravellerRowLabel(row)}
              </span>
              {row.isLead && <span className="traveller-price-list__lead">Lead</span>}
              {!row.isInsurable && (
                <span className="w-full text-xs font-medium text-[var(--warn-text)]">
                  Not insurable
                </span>
              )}
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-[var(--text-main)]">
              {currency} {money(row.premium)}
            </span>
          </li>
        ))}
      </ul>
      {hasMoreThanFour && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 text-xs font-semibold text-[var(--primary)] underline underline-offset-2 hover:text-[var(--primary-hover)] dark:text-[#d0e3c8]"
        >
          {showAll ? 'Show fewer travelers' : `Show all ${rows.length} travelers`}
        </button>
      )}
    </>
  )

  return (
    <div className={cn('traveller-price-list', className)}>
      {/* Phone: collapsed disclosure */}
      <div className="sm:hidden">
        <button
          type="button"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-semibold text-[var(--text-main)]"
        >
          <span>Price per traveler ({rows.length})</span>
          <ChevronDown
            className={cn('size-4 transition-transform', mobileOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
        {mobileOpen && <div className="mt-2.5">{list}</div>}
      </div>

      {/* Tablet / desktop: always visible */}
      <div className="hidden sm:block">
        <p className="mb-2 text-xs font-semibold text-[var(--text-main)]">Price per traveler</p>
        {list}
      </div>
    </div>
  )
}
