'use client'

import { format, parseISO, subYears } from 'date-fns'
import { Check, Info, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AgeGroup, PartyType, TravellerEntry } from '@/types/travel-insurance/travellers'
import { ageOn, deriveAgeGroup } from '@/utils/travel/age'
import { MAX_TRAVELLERS, isChildOnlyTrip, minTravellers } from '@/utils/travel/travellers'
import { BirthDateField } from '@/components/travel-insurance/birth-date-field'

interface TravellerListProps {
  travellers: TravellerEntry[]
  partyType: PartyType
  departureIso: string
  fieldErrors: Record<string, string>
  /** Traveller ids for which some plans will be view only. */
  viewOnlyIds: ReadonlySet<string>
  onChangeDob: (index: number, dob: string) => void
  onChangeLead: (index: number) => void
  onAdd: () => void
  onRemove: (index: number) => void
}

const PARTY_LABELS: Record<PartyType, string> = {
  individual: 'Individual',
  family: 'Family',
  group: 'Group',
}

/**
 * Birth date rows that continue the trip fields above (same label style, same
 * field height, no outer box). Party type and traveller count live in the
 * fields above, so they are not repeated here.
 */
export function TravellerList({
  travellers,
  partyType,
  departureIso,
  fieldErrors,
  viewOnlyIds,
  onChangeDob,
  onChangeLead,
  onAdd,
  onRemove,
}: TravellerListProps) {
  const minCount = minTravellers(partyType)
  const canRemove = travellers.length > minCount
  const canAdd = travellers.length < MAX_TRAVELLERS
  // With no adult on the trip, any child can be the lead.
  const childOnly = isChildOnlyTrip(travellers, departureIso)

  // Latest allowed DOB for multi-traveller: the traveller must be at least
  // 1 year old on the departure date.
  const maxDobForMulti = departureIso
    ? format(subYears(parseISO(departureIso), 1), 'yyyy-MM-dd')
    : format(subYears(new Date(), 1), 'yyyy-MM-dd')

  return (
    <section aria-labelledby="traveller-list-label" className="mt-5">
      <p
        id="traveller-list-label"
        className="text-sm font-medium text-[var(--text-main)]"
      >
        Birth date of each traveller <span aria-hidden className="text-red-600">*</span>
      </p>

      <div
        role="radiogroup"
        aria-label="Principal traveller"
        className="mt-1 divide-y divide-[var(--border)]"
      >
        {travellers.map((traveller, idx) => {
          const displayNo = traveller.displayIndex ?? idx + 1
          const age = ageOn(traveller.dateOfBirth, departureIso)
          const derivedGroup: AgeGroup = deriveAgeGroup(traveller.dateOfBirth, departureIso) ?? 'adult'
          const canBeLead = childOnly || derivedGroup === 'adult'
          const dobError = fieldErrors[`travellers.${idx}.dateOfBirth`]
          const ageGroupError = fieldErrors[`travellers.${idx}.ageGroup`]
          const isViewOnly = viewOnlyIds.has(traveller.id)
          const dobInputId = `traveller-dob-${idx}`
          const dobErrorId = `traveller-dob-error-${idx}`
          const ageGroupErrorId = `traveller-age-group-error-${idx}`
          const removeLabel = !canRemove
            ? `${PARTY_LABELS[partyType]} trips require at least ${minCount} traveller${minCount > 1 ? 's' : ''}`
            : `Remove traveller ${displayNo}`

          return (
            // tt-row-mount: new rows grow and fade in
            <div key={traveller.id} className="tt-row-mount">
              <div className="tt-row-inner">
                {/*
                 * Mobile  (< sm): 2-column grid [1fr_auto]
                 *   Row 1 (order 1–2): "Traveller N · Adult · age"  |  X button
                 *   Row 2 (order 3–4): date field (flex-1)           |  Principal/Make principal (w-[120px])
                 *   Row 3 (order 5):   full-width notice
                 *
                 * sm–lg: 5-column grid
                 *   [76px | date | age-group pill | principal button | X]
                 *
                 * lg+:    4-column grid — the age-group pill moves inside the date
                 *   field (BirthDateField `badge`, same treatment as the trip-days
                 *   badge inside the travel dates field)
                 *   [76px | date + age badge | principal button | X]
                 */}
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 py-3 sm:grid-cols-[76px_minmax(0,1fr)_128px_136px_44px] sm:gap-x-3 sm:gap-y-2 lg:grid-cols-[76px_minmax(0,1fr)_136px_44px]">

                  {/* ── Row 1 mobile: label (full width) ── */}
                  <div className="order-1 col-span-2 flex min-w-0 items-baseline gap-x-3 sm:col-span-1">
                    <span className="text-sm font-medium text-[var(--text-sub)]">
                      Traveller {displayNo}
                    </span>
                    {traveller.dateOfBirth && (
                      <span className="text-xs text-[var(--text-sub)] sm:hidden">
                        <span className="font-semibold text-[var(--text-main)]">
                          {derivedGroup === 'adult' ? 'Adult' : 'Child'}
                        </span>
                        {age !== null && <span className="ml-1">{age} yrs</span>}
                      </span>
                    )}
                  </div>

                  {/* ── Row 2 mobile: date field | Principal | X ── */}
                  {/* Birth date — lg+ carries the Adult/Child age badge inline */}
                  <div className="order-2 min-w-0 sm:order-2 sm:col-span-1">
                    <label htmlFor={dobInputId} className="sr-only">
                      Traveller {displayNo} birth date
                    </label>
                    <BirthDateField
                      id={dobInputId}
                      value={traveller.dateOfBirth}
                      onChange={(iso) => onChangeDob(idx, iso)}
                      error={Boolean(dobError)}
                      describedBy={dobError ? dobErrorId : undefined}
                      className="mt-0"
                      maxDate={maxDobForMulti}
                      badge={
                        traveller.dateOfBirth ? (
                          <span
                            aria-label={`Traveller ${displayNo} age group: ${derivedGroup}${age !== null ? `, ${age} years old` : ''}`}
                            className="rounded-full bg-[#d0e3c8] px-2.5 py-0.5 text-xs font-semibold text-[#006838] dark:bg-[#1a3d28] dark:text-[#d0e3c8]"
                          >
                            {derivedGroup === 'adult' ? 'Adult' : 'Child'}
                            {age !== null && <span className="ml-1 font-normal opacity-75">{age} yrs</span>}
                          </span>
                        ) : undefined
                      }
                    />
                  </div>

                  {/* Principal + Remove — single flex group on mobile (auto column),
                      spans principal+remove columns on desktop */}
                  <div className="order-3 flex items-center gap-1 sm:order-4 sm:col-span-2 sm:gap-2">
                    {/* Principal pill */}
                    <label
                      title={!canBeLead ? 'A principal must be 18 or older' : undefined}
                      className={cn(
                        'relative inline-flex h-11 w-[120px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition-colors sm:w-auto sm:flex-1',
                        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-0 has-[:focus-visible]:outline-[var(--primary)]',
                        traveller.isLead
                          ? 'text-[var(--primary)]'
                          : 'text-[var(--text-sub)] hover:text-[var(--primary)]',
                        canBeLead ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
                      )}
                    >
                      <input
                        type="radio"
                        name="lead-traveller"
                        checked={traveller.isLead}
                        disabled={!canBeLead}
                        onChange={() => onChangeLead(idx)}
                        aria-label={`Set Traveller ${displayNo} as principal`}
                        className="peer sr-only"
                      />
                      {traveller.isLead && <Check className="size-4" aria-hidden="true" />}
                      <span>{traveller.isLead ? 'Principal' : 'Make principal'}</span>
                    </label>

                    {/* Remove */}
                    <button
                      type="button"
                      onClick={() => onRemove(idx)}
                      disabled={!canRemove}
                      aria-label={`Remove traveller ${displayNo}`}
                      title={removeLabel}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-[var(--text-sub)] hover:bg-[var(--subtle)] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Age group — sm to lg only (col 3, before principal+remove).
                      lg+ the pill moves into the date field badge, so the
                      column drops out of the grid entirely. */}
                  <div
                    className="order-4 hidden min-w-0 sm:order-3 sm:col-span-1 sm:block lg:hidden"
                    aria-live="polite"
                  >
                    {traveller.dateOfBirth ? (
                      <span
                        aria-label={`Traveller ${displayNo} age group: ${derivedGroup}${age !== null ? `, ${age} years old` : ''}`}
                        className={cn(
                          'inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md px-3 text-sm font-semibold',
                          derivedGroup === 'adult'
                            ? 'bg-[#e2eddb] text-[var(--primary)] dark:bg-[#304538] dark:text-[#d0e3c8]'
                            : 'bg-[var(--subtle)] text-[var(--text-sub)]'
                        )}
                      >
                        {derivedGroup === 'adult' ? 'Adult' : 'Child'}
                        {age !== null && <span className="font-normal opacity-75">{age} yrs</span>}
                      </span>
                    ) : (
                      <span className="text-sm text-[var(--text-muted)]">—</span>
                    )}
                  </div>

                  {/* Row notice: error wins over the view-only hint */}
                  {(dobError || ageGroupError || isViewOnly) && (
                    <div className="order-6 col-span-2 sm:col-span-4 sm:col-start-2 lg:col-span-3">
                      {dobError ? (
                        <p id={dobErrorId} role="alert" className="text-xs text-red-600 dark:text-red-400">
                          {dobError}
                        </p>
                      ) : ageGroupError ? (
                        <p id={ageGroupErrorId} role="alert" className="text-xs text-red-600 dark:text-red-400">
                          {ageGroupError}
                        </p>
                      ) : (
                        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--warn-text)]">
                          <Info className="size-3.5 shrink-0" aria-hidden="true" />
                          Some plans may be view only
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="border-t border-[var(--border)] pt-1">
        <button
          type="button"
          onClick={onAdd}
          disabled={!canAdd}
          title={!canAdd ? `Maximum ${MAX_TRAVELLERS} travellers allowed` : undefined}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-[var(--primary)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#d0e3c8]"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Add traveller</span>
        </button>
      </div>
    </section>
  )
}
