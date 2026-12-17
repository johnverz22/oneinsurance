'use client'

import { useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { addYears, format, isValid, parse, parseISO, startOfMonth } from 'date-fns'
import * as Popover from '@radix-ui/react-popover'
import { cn } from '@/lib/utils'
import {
  tripCalendarClassNames,
  tripCalendarComponents,
  tripCalendarProps,
} from '@/components/travel-insurance/trip-calendar'

export interface TripDateRange {
  departure: string // ISO yyyy-MM-dd
  returnDate: string // ISO yyyy-MM-dd
}

interface TripDateRangeFieldProps {
  id?: string
  value: TripDateRange
  onChange: (next: TripDateRange) => void
  /** Earliest selectable date (ISO yyyy-MM-dd) — defaults to today */
  minDate?: string
  /** When true the return date is locked to departure + 1 year */
  annual?: boolean
  departureError?: string
  returnError?: string
  /**
   * Field label. Rendered here (not by the parent) so that on mobile the
   * days/“+1 yr” badge can sit at the top-right of the field, on the label row.
   */
  label?: ReactNode
}

function parseIso(str: string): Date | undefined {
  if (!str) return undefined
  const d = parse(str, 'yyyy-MM-dd', new Date())
  return isValid(d) ? d : undefined
}

function toIso(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

function fmtDisplay(isoStr: string): string {
  const d = parseIso(isoStr)
  return d ? format(d, 'MMM d, yyyy') : ''
}

/**
 * Compact range text for narrow screens: the year is only stated once when
 * departure and return share it (“Dec 20 → Dec 27, 2026”); otherwise each
 * side keeps its own year.
 */
function fmtCompactRange(dep: string, ret: string): { text: string; empty: boolean } {
  const a = parseIso(dep)
  const b = parseIso(ret)
  if (!a && !b) return { text: 'Departure → Return', empty: true }
  if (a && b && a.getFullYear() === b.getFullYear()) {
    return { text: `${format(a, 'MMM d')} → ${format(b, 'MMM d, yyyy')}`, empty: false }
  }
  return {
    text: `${a ? format(a, 'MMM d, yyyy') : 'Departure'} → ${b ? format(b, 'MMM d, yyyy') : 'Return'}`,
    empty: false,
  }
}

function tripDaysLabel(dep: string, ret: string): string {
  const a = parseIso(dep)
  const b = parseIso(ret)
  if (!a || !b) return ''
  const days = Math.round((b.getTime() - a.getTime()) / 86400000) + 1
  if (days < 1) return ''
  return `${days} day${days > 1 ? 's' : ''}`
}

/**
 * Trip date range field — single calendar popover for departure + return.
 * Based on the admin/agent DateRangeField, adapted for travel insurance:
 *
 * - Shows "Departure" and "Return" labels inside the trigger
 * - Enforces a minimum selectable date (today)
 * - In annual mode the return date is auto-set to departure + 1 year and the
 *   calendar is disabled
 * - Displays a "X days" summary below the trigger
 */
export function TripDateRangeField({
  id = 'trip-date-range',
  value,
  onChange,
  minDate,
  annual = false,
  departureError,
  returnError,
  label,
}: TripDateRangeFieldProps) {
  const [open, setOpen] = useState(false)

  const depDate = parseIso(value.departure)
  const retDate = parseIso(value.returnDate)

  // react-day-picker range selection state
  const selected =
    depDate || retDate
      ? { from: depDate, to: retDate }
      : undefined

  const minDateObj = minDate ? parseIso(minDate) : undefined

  // Bound month navigation: earliest allowed month → 3 years out (covers annual +1yr returns)
  const navStartMonth = startOfMonth(minDateObj ?? new Date())
  const navEndMonth = startOfMonth(addYears(new Date(), 3))

  // Trigger display: show split "Departure → Return" or placeholder
  const hasError = Boolean(departureError || returnError)

  const handleSelect = (range: { from?: Date; to?: Date } | undefined) => {
    if (!range?.from) return

    const dep = toIso(range.from)
    const ret = range.to ? toIso(range.to) : ''

    if (annual) {
      // Annual: fix return to dep + 1 year regardless of what calendar returns
      onChange({ departure: dep, returnDate: toIso(addYears(range.from, 1)) })
      setOpen(false)
      return
    }

    onChange({ departure: dep, returnDate: ret })

    // Close once both ends are picked
    if (range.from && range.to) {
      setOpen(false)
    }
  }

  const handleClear = () => {
    onChange({ departure: '', returnDate: '' })
    setOpen(false)
  }

  // For annual mode: selecting a departure locks it immediately
  const annualSelected = annual && depDate
    ? { from: depDate, to: depDate }
    : undefined

  const daysLabel = tripDaysLabel(value.departure, value.returnDate)
  const badgeText = annual ? (value.departure ? '+1 yr' : '') : daysLabel
  const compact = fmtCompactRange(value.departure, value.returnDate)

  const badge = badgeText ? (
    <span className="shrink-0 rounded-full bg-[#d0e3c8] px-2.5 py-0.5 text-xs font-semibold text-[#006838] dark:bg-[#1a3d28] dark:text-[#d0e3c8]">
      {badgeText}
    </span>
  ) : null

  return (
    <div>
      {/* Label row — on mobile the badge lives here (top-right) so the trigger keeps all its width */}
      {label !== undefined && (
        <div className="flex min-h-5 items-center justify-between gap-2">
          <label htmlFor={id} className="block text-sm font-medium text-[var(--text-main)]">
            {label}
          </label>
          <span className="sm:hidden">{badge}</span>
        </div>
      )}
      <Popover.Root open={open} onOpenChange={annual ? undefined : setOpen}>
        <Popover.Trigger asChild>
          <button
            id={id}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-invalid={hasError || undefined}
            onClick={() => setOpen((v) => !v)}
            className={cn(
              'ui-form-field mt-2 flex h-11 w-full items-center gap-2 px-3 text-sm',
              hasError && 'border-red-600 outline-red-600',
            )}
          >
            {/* Mobile (< sm): one calendar icon + compact range text */}
            <span
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2 sm:hidden',
                compact.empty && 'text-[var(--text-muted)]',
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
              <span className="truncate">{compact.text}</span>
            </span>

            {/* sm+: full departure → return with two icons */}
            <span
              className={cn(
                'hidden min-w-0 shrink items-center gap-1.5 sm:flex',
                !value.departure && 'text-[var(--text-muted)]',
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
              <span className="truncate">{value.departure ? fmtDisplay(value.departure) : 'Departure'}</span>
            </span>

            <span className="hidden shrink-0 text-[var(--text-muted)] sm:block" aria-hidden>
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
              </svg>
            </span>

            <span
              className={cn(
                'hidden min-w-0 shrink items-center gap-1.5 sm:flex',
                !value.returnDate && 'text-[var(--text-muted)]',
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
              <span className="truncate">{value.returnDate ? fmtDisplay(value.returnDate) : 'Return'}</span>
            </span>

            {/* sm+: spacer + inline badge (on mobile the badge is in the label row) */}
            <span className="hidden flex-1 sm:block" aria-hidden />
            <span className="hidden sm:inline-flex">{badge}</span>
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            collisionPadding={8}
            className={cn(
              'rdp-popover z-50 rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-lg',
              'data-[state=open]:animate-in data-[state=closed]:animate-out',
              'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
              'data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
              'data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2',
            )}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <DayPicker
              mode="range"
              selected={annual ? annualSelected : (selected as { from: Date; to: Date } | undefined)}
              onSelect={handleSelect as (range: { from?: Date; to?: Date } | undefined) => void}
              disabled={minDateObj ? { before: minDateObj } : undefined}
              numberOfMonths={1}
              {...tripCalendarProps}
              startMonth={navStartMonth}
              endMonth={navEndMonth}
              classNames={tripCalendarClassNames}
              components={tripCalendarComponents}
            />

            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-3 pb-3 pt-2">
              <button
                type="button"
                onClick={handleClear}
                className="min-h-9 rounded-md px-3 text-sm font-semibold text-[#006838] hover:bg-[var(--subtle)] focus-visible:outline-2 focus-visible:outline-[#006838] dark:text-[#d0e3c8]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-9 rounded-md px-3 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--subtle)] focus-visible:outline-2 focus-visible:outline-[#006838]"
              >
                Done
              </button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {/* Error text only — no trip-length helper text */}
      {hasError && (
        <div className="mt-1 min-h-[1.25rem]">
          <p className="text-xs text-red-600 dark:text-red-400" role="alert">
            {departureError || returnError}
          </p>
        </div>
      )}
    </div>
  )
}
