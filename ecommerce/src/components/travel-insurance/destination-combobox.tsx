'use client'

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { Search, X } from 'lucide-react'
import { CountryFlag } from '@/components/ui/country-flag'
import { cn } from '@/lib/utils'

export type DestinationOption = {
  value: string
  label: string
  area: string
  flag?: string
}

interface DestinationComboboxProps {
  /** id for the focusable control (trigger button in single mode, inline input in multi mode). */
  id?: string
  options: DestinationOption[]
  value?: string
  onValueChange?: (value: string) => void
  multiple?: boolean
  values?: string[]
  onValuesChange?: (values: string[]) => void
  placeholder?: string
  mode: 'international' | 'domestic'
  label?: string
  disabled?: boolean
  error?: boolean
  /** Marks the control as required for assistive tech. */
  required?: boolean
  /** id of an element describing the control (e.g. an error message). */
  describedBy?: string
  allowClear?: boolean
  showChips?: boolean
  /** When true a "→ PH" pill is shown in the trigger and the footer checkbox is checked */
  returnToPH?: boolean
  /** Called when the user toggles the "Return to PH" checkbox in the header */
  onReturnToPHChange?: (checked: boolean) => void
}

const AREA_LABELS: Record<string, string> = {
  APAC: 'Asia Pacific',
  SCHENGEN: 'Schengen',
  WORLD: 'Worldwide',
  DOMESTIC: 'Philippines',
}

/** Breakpoint: < 640px is "mobile" for the bottom-sheet dropdown */
function useIsMobile() {
  return useSyncExternalStore(
    (callback) => {
      window.addEventListener('resize', callback)
      return () => window.removeEventListener('resize', callback)
    },
    () => window.innerWidth < 640,
    () => false
  )
}

/** Track a trigger element's bounding rect so the portal dropdown can position itself */
function useTriggerRect(ref: React.RefObject<HTMLElement | null>, open: boolean) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  useEffect(() => {
    if (!open || !ref.current) { setRect(null); return }
    const update = () => setRect(ref.current?.getBoundingClientRect() ?? null)
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [open, ref])
  return rect
}

export function DestinationCombobox({
  id: idProp,
  options,
  value = '',
  onValueChange,
  multiple = false,
  values = [],
  onValuesChange,
  placeholder = 'Select destination',
  mode,
  label = 'Destination',
  disabled = false,
  error = false,
  required = false,
  describedBy,
  allowClear = false,
  showChips = true,
  returnToPH,
  onReturnToPHChange,
}: DestinationComboboxProps) {
  const uid = useId()
  const listboxId = `${uid}-listbox`
  const inputId = idProp ?? `${uid}-input`
  const liveId = `${uid}-live`

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  /** For SM: whether the user has tapped to expand all chips */
  const [chipsExpanded, setChipsExpanded] = useState(false)
  const [liveMessage, setLiveMessage] = useState('')

  const isMobile = useIsMobile()
  /** Outer box (wraps chips + input) — used for focus ring and outside-click */
  const boxRef = useRef<HTMLDivElement>(null)
  /** Single-select trigger button ref — used for portal positioning */
  const singleTriggerRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // For desktop portal positioning — track the trigger's rect
  const triggerRect = useTriggerRect(
    multiple ? (boxRef as React.RefObject<HTMLElement | null>) : (singleTriggerRef as React.RefObject<HTMLElement | null>),
    open && !isMobile
  )

  /* ── Derived state ─────────────────────────────────────────────────────── */
  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    const sorted = [...options].sort((a, b) => a.label.localeCompare(b.label))
    if (!q) return sorted
    return sorted.filter((opt) => opt.label.toLowerCase().includes(q))
  }, [options, query])

  const groupedOptions = useMemo(() => {
    const groups = new Map<string, DestinationOption[]>()
    for (const opt of filteredOptions) {
      if (!groups.has(opt.area)) groups.set(opt.area, [])
      groups.get(opt.area)!.push(opt)
    }
    const ordered: { area: string; items: DestinationOption[] }[] = []
    const seen = new Set<string>()
    for (const opt of filteredOptions) {
      if (seen.has(opt.area)) continue
      seen.add(opt.area)
      ordered.push({ area: opt.area, items: groups.get(opt.area) || [] })
    }
    return ordered
  }, [filteredOptions])

  const flatOptions = useMemo(
    () => groupedOptions.flatMap((g) => g.items),
    [groupedOptions]
  )

  const selectedValues = useMemo(
    () => (multiple ? values : value ? [value] : []),
    [multiple, values, value]
  )
  const selectedOptions = useMemo(
    () =>
      selectedValues
        .map((v) => options.find((o) => o.value === v))
        .filter((o): o is DestinationOption => Boolean(o)),
    [options, selectedValues]
  )
  const selectedOption = selectedOptions[0]

  /* ── Actions ───────────────────────────────────────────────────────────── */
  const pick = useCallback(
    (v: string) => {
      if (multiple) {
        const next = selectedValues.includes(v)
          ? selectedValues.filter((x) => x !== v)
          : [...selectedValues, v]
        onValuesChange?.(next)
        const opt = options.find((o) => o.value === v)
        if (opt) {
          setLiveMessage(
            selectedValues.includes(v)
              ? `Removed ${opt.label}`
              : `Added ${opt.label}`
          )
        }
      } else {
        onValueChange?.(v)
        setOpen(false)
      }
    },
    [multiple, onValuesChange, onValueChange, selectedValues, options]
  )

  /** Keep focus in the flyout search while open; otherwise on the field. */
  const refocusPrimary = () => {
    ;(open ? searchInputRef.current ?? inputRef.current : inputRef.current)?.focus()
  }

  const handleClearAll = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation()
    if (multiple) {
      onValuesChange?.([])
      setLiveMessage('All destinations cleared')
    } else {
      onValueChange?.('')
    }
    refocusPrimary()
  }

  const removeChip = (v: string) => {
    pick(v)
    refocusPrimary()
  }

  /* ── Open / close ──────────────────────────────────────────────────────── */
  const openDropdown = () => {
    if (disabled) return
    setQuery('')
    setActiveIndex(0)
    setOpen(true)
  }

  const closeDropdown = () => {
    setOpen(false)
    inputRef.current?.focus()
  }

  /* ── Effects ───────────────────────────────────────────────────────────── */

  useEffect(() => {
    if (!open) return
    // Desktop portal renders display:none until triggerRect is measured —
    // focusing then is a no-op, so wait for the rect.
    if (!isMobile && !triggerRect) return
    ;(searchInputRef.current ?? inputRef.current)?.focus()
  }, [open, isMobile, triggerRect])

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      const t = e.target as Node
      if (dropdownRef.current?.contains(t) || boxRef.current?.contains(t) || singleTriggerRef.current?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  useEffect(() => {
    if (!open) return
    function handler(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeDropdown()
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((prev) =>
          prev + 1 < flatOptions.length ? prev + 1 : flatOptions.length - 1
        )
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : 0))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const opt = flatOptions[activeIndex]
        if (opt) pick(opt.value)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, flatOptions, activeIndex, pick]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !dropdownRef.current) return
    const active = dropdownRef.current.querySelector(`[data-index="${activeIndex}"]`)
    active?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && query === '' && multiple && selectedValues.length > 0) {
      const last = selectedValues[selectedValues.length - 1]
      pick(last)
    }
  }

  /* ── Chip rendering ────────────────────────────────────────────────────── */
  const CHIP_LIMIT_SM = 2
  const visibleChips =
    isMobile && multiple && !chipsExpanded && selectedOptions.length > CHIP_LIMIT_SM
      ? selectedOptions.slice(0, CHIP_LIMIT_SM)
      : selectedOptions
  const hiddenCount =
    isMobile && multiple && !chipsExpanded
      ? Math.max(0, selectedOptions.length - CHIP_LIMIT_SM)
      : 0

  /* ── Single-select display ─────────────────────────────────────────────── */
  const showPlaceholder = multiple ? selectedOptions.length === 0 : !selectedOption

  /* ── Desktop portal inline style ──────────────────────────────────────── */
  const portalStyle: React.CSSProperties =
    triggerRect
      ? {
          position: 'fixed',
          top: triggerRect.bottom + 4,
          left: triggerRect.left,
          width: Math.max(triggerRect.width, 480),
          zIndex: 9999,
        }
      : { display: 'none' }

  /* ── Dropdown panel ────────────────────────────────────────────────────── */
  const DropdownContent = (
    <div
      ref={dropdownRef}
      id={listboxId}
      role="listbox"
      aria-multiselectable={multiple || undefined}
      aria-label={label}
      style={isMobile ? undefined : portalStyle}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'flex flex-col overflow-hidden rounded-lg border border-[#c7d4c9] bg-white shadow-xl dark:border-[#565c58] dark:bg-[#262828]',
        isMobile && 'fixed inset-x-0 bottom-0 z-50 max-h-[80vh] rounded-b-none',
      )}
    >
      {isMobile && (
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-[#c7d4c9] dark:bg-[#565c58]" />
      )}

      {/* Top bar — Return to PH checkbox (when provided) opposite selected count + Done */}
      {(onReturnToPHChange || multiple) && (
        <div className="flex items-center justify-between gap-3 border-b border-[#dfe7df] px-3 py-2 dark:border-[#3d4140]">
          {onReturnToPHChange ? (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-main)]">
              <input
                type="checkbox"
                checked={returnToPH ?? false}
                onChange={(e) => onReturnToPHChange(e.target.checked)}
                className="size-4 shrink-0 accent-[#006838]"
              />
              <span className="flex items-center gap-1.5">
                Return to
                <span className="fi fi-ph inline-block size-3.5 shrink-0 rounded-sm" aria-hidden />
                Philippines
              </span>
            </label>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-3">
            {multiple && (
              <span className="text-xs text-[var(--text-muted)]">
                {selectedValues.length} selected
              </span>
            )}
            {multiple && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-8 items-center justify-center rounded-md bg-[#006838] px-4 text-xs font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838]"
              >
                Done
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search */}
      <div className="border-b border-[#dfe7df] bg-white p-3 dark:border-[#3d4140] dark:bg-[#262828]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden
          />
          <input
            ref={searchInputRef}
            id={`${uid}-search`}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="Search country or city"
            className="ui-form-field w-full pl-9"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={
              flatOptions[activeIndex] ? `${uid}-option-${activeIndex}` : undefined
            }
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      </div>

      {/* Options — 2-col grid on desktop */}
      <div className="max-h-[50vh] overflow-y-auto sm:max-h-72">
        {flatOptions.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-[var(--text-muted)]">
            No destinations found.
          </p>
        ) : (
          groupedOptions.map((group) => (
            <div key={group.area} role="group" aria-label={AREA_LABELS[group.area] || group.area}>
              {/* Group header — full-width span across both columns */}
              <div className="bg-[#f1f2f0] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] dark:bg-[#303232] dark:text-[var(--text-muted)]">
                {AREA_LABELS[group.area] || group.area}
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2">
                {group.items.map((opt) => {
                  const flatIndex = flatOptions.findIndex((o) => o.value === opt.value)
                  const isActive = flatIndex === activeIndex
                  const isSelected = selectedValues.includes(opt.value)
                  return (
                    <li
                      key={opt.value}
                      id={`${uid}-option-${flatIndex}`}
                      data-index={flatIndex}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                      onClick={() => pick(opt.value)}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm transition-colors',
                        isActive || isSelected
                          ? 'bg-[#e2eddb] text-[var(--text-main)] dark:bg-[#304538] dark:text-[var(--text-main)]'
                          : 'text-[var(--text-main)] hover:bg-[#f1f2f0] dark:text-[var(--text-main)] dark:hover:bg-[#303232]'
                      )}
                    >
                      {opt.flag && <CountryFlag flag={opt.flag} className="size-4 shrink-0" />}
                      <span className="flex-1 truncate">{opt.label}</span>
                      {isSelected && (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="size-3.5 shrink-0 text-[#006838]"
                        >
                          <path d="M20 6L9 17l-5-5" />
                        </svg>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </div>

    </div>
  )

  /* ── Render ────────────────────────────────────────────────────────────── */

  // Single-select mode
  if (!multiple) {
    return (
      <div className="relative">
        <button
          ref={singleTriggerRef}
          type="button"
          id={idProp ?? uid}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-describedby={describedBy}
          aria-label={required ? `${label} (required)` : label}
          disabled={disabled}
          onClick={openDropdown}
          className={cn(
            'ui-form-field flex w-full items-center justify-between gap-2 text-left',
            disabled && 'cursor-not-allowed opacity-60',
            error && 'border-red-500 outline-red-500'
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selectedOption?.flag ? (
              <CountryFlag flag={selectedOption.flag} className="size-5 shrink-0" />
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5 shrink-0 text-[var(--text-muted)]"
                aria-hidden
              >
                <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                <path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
                <path d="M3.6 9l16.8 0" />
                <path d="M3.6 15l16.8 0" />
                <path d="M11.5 3a17 17 0 0 0 0 18" />
                <path d="M12.5 3a17 17 0 0 1 0 18" />
              </svg>
            )}
            <span className={cn('truncate', showPlaceholder && 'text-[var(--text-muted)]')}>
              {selectedOption?.label || placeholder}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {allowClear && selectedValues.length > 0 && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear destination"
                onClick={(e) => {
                  e.stopPropagation()
                  onValueChange?.('')
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onValueChange?.('')
                  }
                }}
                className="inline-flex size-6 items-center justify-center rounded-full hover:bg-[#f1f2f0] dark:hover:bg-[#303232]"
              >
                <X className="size-4 text-[var(--text-muted)]" aria-hidden />
              </span>
            )}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cn('size-5 shrink-0 text-[var(--text-muted)] transition-transform', open && 'rotate-180')}
              aria-hidden
            >
              <path d="M6 9l6 6l6 -6" />
            </svg>
          </span>
        </button>

        {open && (
          isMobile
            ? createPortal(
                <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
                  {DropdownContent}
                </div>,
                document.body
              )
            : createPortal(DropdownContent, document.body)
        )}
      </div>
    )
  }

  /* ── Multi-select: chips-inside-box layout ─────────────────────────────── */
  return (
    <div className="relative">
      <div id={liveId} role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </div>

      <div
        ref={boxRef}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-multiselectable
        aria-disabled={disabled}
        aria-required={required || undefined}
        aria-invalid={error || undefined}
        aria-label={label}
        onClick={() => {
          if (!disabled && !open) openDropdown()
        }}
        className={cn(
          'relative flex min-h-[2.75rem] w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-md border border-[var(--field-border)] bg-[var(--card)] px-1.5 py-1',
          'focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-[var(--primary)] dark:focus-within:outline-white',
          error && 'border-red-500',
          disabled && 'cursor-not-allowed opacity-60'
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Chips — full field height, rounded-md to match the outer border */}
          {showChips &&
            visibleChips.map((opt) => (
              <span
                key={opt.value}
                title={opt.label}
                className="inline-flex h-9 max-w-[10rem] shrink-0 items-center gap-1.5 rounded-md border border-[#c7d4c9] bg-[#f1f2f0] pl-2 pr-1 text-sm font-medium text-[var(--text-main)] dark:border-[#565c58] dark:bg-[#303232] dark:text-[var(--text-main)]"
              >
                {opt.flag && <CountryFlag flag={opt.flag} className="size-5 shrink-0" />}
                <span className="truncate">{opt.label}</span>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); removeChip(opt.value) }}
                  aria-label={`Remove ${opt.label}`}
                  className="relative inline-flex size-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[#dfe7df] hover:text-[var(--text-main)] dark:text-[var(--text-muted)] dark:hover:bg-[#3d4140] dark:hover:text-[var(--text-main)] sm:size-5 [&]:after:absolute [&]:after:-inset-1 [&]:sm:after:content-none [&]:after:content-['']"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </span>
            ))}

          {/* "+N more" chip on mobile */}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setChipsExpanded(true) }}
              className="inline-flex h-9 shrink-0 items-center rounded-md border border-[#c7d4c9] bg-[#e2eddb] px-2.5 text-sm font-semibold text-[#006838] dark:border-[#565c58] dark:bg-[#304538] dark:text-[#d0e3c8]"
              aria-label={`Show ${hiddenCount} more selected destinations`}
            >
              +{hiddenCount}
            </button>
          )}

          {/* → PH pill */}
          {returnToPH && selectedValues.length > 0 && (
            <span
              aria-label="Returns to Philippines"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#c7d4c9] bg-[#e2eddb] px-2.5 text-sm font-semibold text-[#006838] dark:border-[#565c58] dark:bg-[#304538] dark:text-[#d0e3c8]"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              <span className="fi fi-ph inline-block size-4 shrink-0 rounded-sm" aria-hidden />
              <span>PH</span>
            </span>
          )}

          {/* Inline trigger — read-only; filtering happens in the flyout search */}
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value=""
            readOnly
            onFocus={() => { if (!open) openDropdown() }}
            onKeyDown={handleInputKeyDown}
            placeholder={showPlaceholder ? placeholder : ''}
            disabled={disabled}
            aria-label={label}
            aria-required={required || undefined}
            aria-invalid={error || undefined}
            aria-describedby={describedBy}
            aria-autocomplete="list"
            aria-controls={open ? listboxId : undefined}
            aria-activedescendant={
              open && flatOptions[activeIndex] ? `${uid}-option-${activeIndex}` : undefined
            }
            className="pointer-events-none caret-transparent min-w-[5rem] shrink-0 bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] outline-none dark:text-[var(--text-main)] dark:placeholder:text-[var(--text-muted)]"
            style={{ width: showPlaceholder ? '100%' : 'auto' }}
          />
        </div>

        {/* Right-side: Clear + chevron */}
        <span className="ml-auto flex shrink-0 items-center gap-1 pl-1">
          {selectedValues.length >= 2 && (
            <button
              type="button"
              onClick={(e) => handleClearAll(e)}
              aria-label="Clear all selected destinations"
              className="rounded text-xs font-semibold text-[#006838] underline underline-offset-2 hover:text-[#00552e] focus-visible:outline-2 focus-visible:outline-[#006838] dark:text-[#d0e3c8] dark:hover:text-white"
            >
              Clear
            </button>
          )}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn('size-5 shrink-0 text-[var(--text-muted)] transition-transform', open && 'rotate-180')}
            aria-hidden
          >
            <path d="M6 9l6 6l6 -6" />
          </svg>
        </span>
      </div>

      {open && (
        isMobile
          ? createPortal(
              <div className="fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
                {DropdownContent}
              </div>,
              document.body
            )
          : createPortal(DropdownContent, document.body)
      )}
    </div>
  )
}
