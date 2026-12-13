'use client'

import { useMemo, useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { addYears, format, isValid, parse, startOfMonth, subDays } from 'date-fns'
import * as Popover from '@radix-ui/react-popover'
import { cn } from '@/lib/utils'

interface BirthDateFieldProps {
  id?: string
  value: string // ISO yyyy-MM-dd
  onChange: (iso: string) => void
  /** aria-invalid propagation */
  error?: boolean
  describedBy?: string
  required?: boolean
  disabled?: boolean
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
 * - Max date: yesterday (must be born before today).
 * - Default calendar view: 25 years before today, so adults are immediately visible.
 */
export function BirthDateField({
  id = 'birth-date',
  value,
  onChange,
  error = false,
  describedBy,
  required,
  disabled,
}: BirthDateFieldProps) {
  const [open, setOpen] = useState(false)

  const yesterday = useMemo(() => subDays(new Date(), 1), [])
  const minDate = useMemo(() => addYears(new Date(), -100), [])

  // Default month shown when no value is selected: 25 years ago
  const defaultMonth = useMemo(
    () => startOfMonth(addYears(new Date(), -25)),
    []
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
            error && 'border-red-600 outline-red-600',
          )}
        >
          <CalendarDays className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
          <span className={cn('flex-1 text-left', !value && 'text-[var(--text-muted)]')}>
            {value ? fmtDisplay(value) : 'Select date'}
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
            mode="single"
            selected={selected}
            onSelect={handleSelect}
            defaultMonth={selected ? startOfMonth(selected) : defaultMonth}
            captionLayout="dropdown"
            startMonth={startOfMonth(minDate)}
            endMonth={startOfMonth(new Date())}
            disabled={[{ before: minDate }, { after: yesterday }]}
            showOutsideDays
            classNames={{
              root: 'rdp-root relative p-3',
              months: 'rdp-months',
              month: 'rdp-month',
              month_caption: 'rdp-caption relative flex items-center justify-center mb-3 px-9 h-8',
              caption_label: 'rdp-caption_label text-sm font-semibold text-[var(--text-main)]',
              nav: 'rdp-nav absolute inset-x-0 top-0 flex items-center justify-between pointer-events-none',
              button_previous: 'rdp-nav_button rdp-nav_button_previous rdp-nav-btn pointer-events-auto',
              button_next: 'rdp-nav_button rdp-nav_button_next rdp-nav-btn pointer-events-auto',
              month_grid: 'rdp-table border-collapse',
              weekdays: 'rdp-head_row',
              weekday: 'rdp-head_cell w-9 text-center text-xs font-medium text-[var(--text-muted)] pb-2',
              weeks: 'rdp-tbody',
              week: 'rdp-row',
              day: 'rdp-cell relative p-0',
              day_button: 'rdp-day rdp-day-btn',
              today: 'rdp-day_today',
              selected: 'rdp-day_selected',
              outside: 'rdp-day_outside',
              disabled: 'rdp-day_disabled',
              hidden: 'invisible',
            }}
            components={{
              Chevron: ({ orientation }) =>
                orientation === 'left' ? (
                  <ChevronLeft className="size-4" aria-hidden="true" />
                ) : orientation === 'down' ? (
                  <ChevronDown className="size-4" aria-hidden="true" />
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
  )
}
