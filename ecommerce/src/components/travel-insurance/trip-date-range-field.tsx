'use client'

import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { addYears, format, isValid, parse, parseISO } from 'date-fns'
import * as Popover from '@radix-ui/react-popover'
import { cn } from '@/lib/utils'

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

  // Trigger display: show split "Departure → Return" or placeholder
  const hasRange = Boolean(value.departure && value.returnDate)
  const hasDep = Boolean(value.departure)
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

  return (
    <div>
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
              'ui-form-field mt-2 flex h-11 w-full items-center gap-0 overflow-hidden px-0 text-sm',
              hasError && 'border-red-600 outline-red-600',
            )}
          >
            {/* Departure slot */}
            <span
              className={cn(
                'flex flex-1 items-center gap-1.5 px-3',
                !value.departure && 'text-[var(--text-muted)]',
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
              <span className="min-w-0 truncate">
                {value.departure ? fmtDisplay(value.departure) : 'Departure'}
              </span>
            </span>

            {/* Separator arrow — small inline SVG */}
            <span className="flex shrink-0 items-center self-center px-1" aria-hidden>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--text-muted)]">
                <path d="M5 12h14"/>
                <path d="m12 5 7 7-7 7"/>
              </svg>
            </span>

            {/* Return slot */}
            <span
              className={cn(
                'flex flex-1 items-center justify-end gap-1.5 px-3 text-right',
                !value.returnDate && 'text-[var(--text-muted)]',
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
              <span className="min-w-0 truncate">
                {value.returnDate
                  ? annual
                    ? `${fmtDisplay(value.returnDate)} (auto)`
                    : fmtDisplay(value.returnDate)
                  : 'Return'}
              </span>
            </span>
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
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
              showOutsideDays
              classNames={{
                root: 'rdp-root p-3',
                months: 'rdp-months',
                month: 'rdp-month',
                month_caption: 'rdp-caption relative flex items-center justify-center mb-3 px-1 h-8',
                caption_label: 'rdp-caption_label text-sm font-semibold text-[var(--text-main)]',
                nav: 'rdp-nav absolute inset-x-0 flex items-center justify-between pointer-events-none',
                button_previous: 'rdp-nav_button rdp-nav_button_previous rdp-nav-btn pointer-events-auto',
                button_next: 'rdp-nav_button rdp-nav_button_next rdp-nav-btn pointer-events-auto',
                month_grid: 'rdp-table w-full border-collapse',
                weekdays: 'rdp-head_row',
                weekday: 'rdp-head_cell w-9 text-center text-xs font-medium text-[var(--text-muted)] pb-2',
                weeks: 'rdp-tbody',
                week: 'rdp-row',
                day: 'rdp-cell relative p-0',
                day_button: 'rdp-day rdp-day-btn',
                today: 'rdp-day_today',
                selected: 'rdp-day_selected',
                range_start: 'rdp-day_range_start',
                range_end: 'rdp-day_range_end',
                range_middle: 'rdp-day_range_middle',
                outside: 'rdp-day_outside',
                disabled: 'rdp-day_disabled',
                hidden: 'invisible',
              }}
              components={{
                Chevron: ({ orientation }) =>
                  orientation === 'left' ? (
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="size-4" aria-hidden="true" />
                  ),
              }}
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

      {/* Sub-row: errors or trip-length summary */}
      <div className="mt-1 min-h-[1.25rem]">
        {departureError || returnError ? (
          <p className="text-xs text-red-600 dark:text-red-400" role="alert">
            {departureError || returnError}
          </p>
        ) : annual && value.departure ? (
          <p className="text-xs font-semibold text-[#006838] dark:text-[#d0e3c8]">
            Return auto-set to one year after departure.
          </p>
        ) : hasRange ? (
          <p className="text-xs font-semibold text-[#006838] dark:text-[#d0e3c8]">
            {fmtDisplay(value.departure)} – {fmtDisplay(value.returnDate)}
            {' · '}
            {tripDaysLabel(value.departure, value.returnDate)}
          </p>
        ) : hasDep ? (
          <p className="text-xs text-[var(--text-muted)]">Select a return date</p>
        ) : null}
      </div>
    </div>
  )
}
