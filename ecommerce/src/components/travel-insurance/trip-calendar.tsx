'use client'

import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import type { ClassNames, DropdownProps } from 'react-day-picker'
import type { ComponentProps } from 'react'

/**
 * Shared react-day-picker configuration for the travel-insurance date pickers
 * (trip date range + birth date, incl. the /travelers page).
 *
 * Layout notes (styles live in globals.css under "rdp"):
 * - `navLayout="around"` renders  [<] [caption] [>]  as in-flow siblings in a
 *   3-column grid, so the nav buttons can never be covered by the caption.
 * - Month/year are visible native selects (no invisible overlay), which also
 *   gives the best picker UX on mobile.
 * - Pair with `fixedWeeks` so the popover keeps the same height on every month.
 */
export const tripCalendarProps = {
  navLayout: 'around' as const,
  fixedWeeks: true,
  showOutsideDays: true,
  captionLayout: 'dropdown' as const,
}

export const tripCalendarClassNames: Partial<ClassNames> = {
  root: 'rdp-root relative p-4',
  months: 'rdp-months',
  month: 'rdp-month',
  month_caption: 'rdp-caption',
  dropdowns: 'rdp-dropdowns',
  dropdown_root: 'rdp-dropdown_root',
  dropdown: 'rdp-dropdown',
  months_dropdown: 'rdp-dropdown-month',
  years_dropdown: 'rdp-dropdown-year',
  caption_label: 'rdp-caption_label',
  button_previous: 'rdp-nav-btn rdp-nav-btn-prev',
  button_next: 'rdp-nav-btn rdp-nav-btn-next',
  month_grid: 'rdp-table border-collapse',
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
}

/** Visible, styled native <select> with an inline chevron. */
function TripCalendarDropdown({
  options,
  className,
  classNames: _classNames,
  components: _components,
  ...selectProps
}: DropdownProps) {
  return (
    <span data-disabled={selectProps.disabled} className="rdp-dropdown_root">
      <select {...selectProps} className={className ? `rdp-dropdown ${className}` : 'rdp-dropdown'}>
        {options?.map(({ value, label, disabled }) => (
          <option key={value} value={value} disabled={disabled}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown className="rdp-dropdown_chevron" aria-hidden="true" />
    </span>
  )
}

function TripCalendarChevron({ orientation }: ComponentProps<'svg'> & { orientation?: string; disabled?: boolean; size?: number }) {
  if (orientation === 'left') return <ChevronLeft className="size-4" aria-hidden="true" />
  if (orientation === 'down') return <ChevronDown className="size-4" aria-hidden="true" />
  return <ChevronRight className="size-4" aria-hidden="true" />
}

export const tripCalendarComponents = {
  Dropdown: TripCalendarDropdown,
  Chevron: TripCalendarChevron,
}
