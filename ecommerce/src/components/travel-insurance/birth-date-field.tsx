'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { addYears, format, isValid, parse, startOfMonth, subDays } from 'date-fns'
import * as Popover from '@radix-ui/react-popover'
import { cn } from '@/lib/utils'
import {
  tripCalendarClassNames,
  tripCalendarComponents,
  tripCalendarProps,
} from '@/components/travel-insurance/trip-calendar'

interface BirthDateFieldProps {
  id?: string
  value: string // ISO yyyy-MM-dd
  onChange: (iso: string) => void
  /** aria-invalid propagation */
  error?: boolean
  describedBy?: string
  required?: boolean
  disabled?: boolean
  /** Extra classes for the trigger (e.g. `mt-0` when the field sits inside a row) */
  className?: string
  /**
   * Latest selectable date (ISO yyyy-MM-dd). Dates after this are disabled.
   * Defaults to yesterday. Use to enforce minimum-age rules — e.g. pass
   * `departure - 18 years` for adult-only fields, or `today - 1 year` for
   * fields that require the traveller to be at least 1 year old.
   */
  maxDate?: string
  /**
   * Inline badge rendered inside the trigger, right-aligned after the date text
   * — visible on large screens only (lg+), e.g. the traveller "Adult · 24 yrs"
   * pill in TravellerList. Mirrors the days/+1yr badge inside TripDateRangeField.
   */
  badge?: ReactNode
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
 * Birth date picker — matches the look and feel of TripDateRangeField.
 *
 * - Custom DayPicker popover, consistent across all browsers (no native date input).
 * - Min date: 100 years before today.
 * - Max date: `maxDate` prop if provided, otherwise yesterday.
 * - Default calendar view: lands on the maxDate month so the nearest valid
 *   year is immediately visible (adults for single-traveller, ≥1 yr for multi).
 */
export function BirthDateField({
  id = 'birth-date',
  value,
  onChange,
  error = false,
  describedBy,
  required,
  disabled,
  className,
  maxDate: maxDateProp,
  badge,
}: BirthDateFieldProps) {
  const [open, setOpen] = useState(false)

  const yesterday = useMemo(() => subDays(new Date(), 1), [])
  const minDate = useMemo(() => addYears(new Date(), -100), [])

  // Effective upper bound: caller-supplied maxDate, falling back to yesterday.
  const maxDate = useMemo(() => {
    if (!maxDateProp) return yesterday
    const parsed = parseIso(maxDateProp)
    return parsed && parsed < yesterday ? parsed : yesterday
  }, [maxDateProp, yesterday])

  // Default month shown when no value is selected: land on the maxDate month
  // so the nearest allowed year is immediately in view.
  const defaultMonth = useMemo(
    () => startOfMonth(maxDate),
    [maxDate]
  )

  const selected = parseIso(value)

  const handleSelect = (day: Date | undefined) => {
    if (!day) return
    onChange(toIso(day))
    setOpen(false)
  }

  const handleClear = () => {
    onChange('')
    setOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={disabled ? undefined : setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-invalid={error || undefined}
          aria-describedby={describedBy}
          aria-required={required}
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'ui-form-field mt-2 flex h-11 w-full items-center gap-2 px-3 text-sm',
            className,
            error && 'border-red-600 outline-red-600',
          )}
        >
          <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          <span className={cn('flex-1 text-left', !value && 'text-[var(--text-muted)]')}>
            {value ? fmtDisplay(value) : 'Select date'}
          </span>
          {/* lg+: inline badge inside the field (the date text span is flex-1,
              so the badge lands flush right) */}
          {badge && (
            <span className="hidden shrink-0 lg:inline-flex" aria-live="polite">
              {badge}
            </span>
          )}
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
            mode="single"
            selected={selected}
            onSelect={handleSelect}
            defaultMonth={selected ? startOfMonth(selected) : defaultMonth}
            {...tripCalendarProps}
            startMonth={startOfMonth(minDate)}
            endMonth={startOfMonth(maxDate)}
            disabled={[{ before: minDate }, { after: maxDate }]}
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
  )
}
