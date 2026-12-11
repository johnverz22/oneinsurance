'use client'

import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AgeGroup, PartyType, TravellerEntry } from '@/types/travel-insurance/travellers'
import { ageOn, deriveAgeGroup } from '@/utils/travel/age'
import { MAX_TRAVELLERS, minTravellers } from '@/utils/travel/travellers'

interface TravellerTableProps {
  travellers: TravellerEntry[]
  partyType: PartyType
  departureIso: string
  yesterdayIso: string
  fieldErrors: Record<string, string>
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

export function TravellerTable({
  travellers,
  partyType,
  departureIso,
  yesterdayIso,
  fieldErrors,
  onChangeDob,
  onChangeLead,
  onAdd,
  onRemove,
}: TravellerTableProps) {
  const minCount = minTravellers(partyType)
  const canRemove = travellers.length > minCount
  const canAdd = travellers.length < MAX_TRAVELLERS

  return (
    <div className="rounded-xl border border-[#dfe7df] bg-white dark:border-[#3d4140] dark:bg-[#262828]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfe7df] px-4 py-3 dark:border-[#3d4140]">
        <h3 className="text-sm font-semibold text-[var(--text-main)]">
          Travellers ({travellers.length})
        </h3>
        <p className="text-xs text-[var(--text-sub)]">
          Party type{' '}
          <span className="ml-1 font-semibold text-[var(--text-main)]">
            {PARTY_LABELS[partyType]}
          </span>
        </p>
      </div>

      {/* Desktop/Tablet Column Header */}
      <div
        aria-hidden="true"
        className="hidden border-b border-[#dfe7df] bg-[var(--subtle)] px-4 py-2 text-xs font-medium text-[var(--text-sub)] dark:border-[#3d4140] sm:grid sm:grid-cols-[40px_52px_minmax(0,1fr)_minmax(140px,180px)_44px] sm:items-center sm:gap-3"
      >
        <span>No.</span>
        <span>Lead</span>
        <span>Birth date</span>
        <span>Age group</span>
        <span />
      </div>

      {/* Rows */}
      <div
        role="radiogroup"
        aria-label="Lead traveller"
        className="divide-y divide-[#dfe7df] dark:divide-[#3d4140]"
      >
        {travellers.map((traveller, idx) => {
          const age = ageOn(traveller.dateOfBirth, departureIso)
          const derivedGroup: AgeGroup = deriveAgeGroup(traveller.dateOfBirth, departureIso) ?? 'adult'
          const canBeLead = derivedGroup === 'adult'
          const outsideInsuredBand = age !== null && (age < 1 || age > 75)
          const dobError = fieldErrors[`travellers.${idx}.dateOfBirth`]
          const ageGroupError = fieldErrors[`travellers.${idx}.ageGroup`]
          const dobInputId = `traveller-dob-${idx}`
          const dobErrorId = `traveller-dob-error-${idx}`
          const ageGroupErrorId = `traveller-age-group-error-${idx}`

          return (
            <div
              key={traveller.id}
              className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-[40px_52px_minmax(0,1fr)_minmax(140px,180px)_44px] sm:items-start sm:gap-3 sm:py-3"
            >
              {/* Mobile top bar: Traveller N + Lead radio + Remove */}
              <div className="flex items-center justify-between gap-3 sm:contents">
                {/* No. */}
                <div className="flex items-center gap-2 sm:min-h-11 sm:justify-start">
                  <span className="text-sm font-semibold text-[var(--text-main)] sm:hidden">
                    Traveller {idx + 1}
                  </span>
                  <span className="hidden text-sm font-medium text-[var(--text-main)] sm:inline">
                    {idx + 1}
                  </span>
                </div>

                {/* Lead radio */}
                <div className="flex items-center gap-2 sm:min-h-11">
                  <label
                    title={!canBeLead ? 'A lead must be 18 or older' : undefined}
                    className={cn(
                      'inline-flex items-center gap-1.5',
                      canBeLead ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                    )}
                  >
                    <input
                      type="radio"
                      name="lead-traveller"
                      checked={traveller.isLead}
                      disabled={!canBeLead}
                      onChange={() => onChangeLead(idx)}
                      aria-label={`Set Traveller ${idx + 1} as lead`}
                      className="size-4 accent-[#006838] focus-visible:outline-2 focus-visible:outline-[#006838]"
                    />
                    <span className="text-xs font-medium text-[var(--text-sub)] sm:hidden">
                      Lead
                    </span>
                  </label>

                  {/* Remove button on mobile */}
                  <button
                    type="button"
                    onClick={() => onRemove(idx)}
                    disabled={!canRemove}
                    aria-label={`Remove traveller ${idx + 1}`}
                    title={
                      !canRemove
                        ? `${PARTY_LABELS[partyType]} trips require at least ${minCount} traveller${minCount > 1 ? 's' : ''}`
                        : `Remove traveller ${idx + 1}`
                    }
                    className="ml-2 inline-flex size-11 items-center justify-center rounded-md text-[#006838] hover:bg-[#f1f2f0] focus-visible:outline-2 focus-visible:outline-[#006838] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#d0e3c8] dark:hover:bg-[#303232] sm:hidden"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Birth date */}
              <div className="min-w-0">
                <label
                  htmlFor={dobInputId}
                  className="mb-1 block text-xs font-medium text-[var(--text-sub)] sm:sr-only"
                >
                  Traveller {idx + 1} birth date
                </label>
                <input
                  id={dobInputId}
                  type="date"
                  value={traveller.dateOfBirth}
                  max={yesterdayIso}
                  aria-label={`Traveller ${idx + 1} birth date`}
                  aria-invalid={Boolean(dobError)}
                  aria-describedby={dobError ? dobErrorId : undefined}
                  onChange={(e) => onChangeDob(idx, e.target.value)}
                  className={cn(
                    'ui-form-field block min-h-11 w-full rounded-md border border-[#c7d4c9] bg-white px-3 py-2 text-sm text-[var(--text-main)] dark:border-[#565c58] dark:bg-[#1c1e1e]',
                    dobError && 'border-red-600 outline-red-600'
                  )}
                />
                {dobError && (
                  <p id={dobErrorId} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {dobError}
                  </p>
                )}
              </div>

              {/* Age group — auto-computed, read-only */}
              <div className="flex min-h-11 min-w-0 items-center" aria-live="polite">
                {traveller.dateOfBirth ? (
                  <div>
                    <span
                      aria-label={`Traveller ${idx + 1} age group: ${derivedGroup}${age !== null ? `, ${age} years old` : ''}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold',
                        derivedGroup === 'adult'
                          ? 'bg-[#e2eddb] text-[#006838] dark:bg-[#304538] dark:text-[#d0e3c8]'
                          : 'bg-[#f1f2f0] text-[var(--text-sub)] dark:bg-[#303232] dark:text-[var(--text-sub)]'
                      )}
                    >
                      {derivedGroup === 'adult' ? 'Adult' : 'Child'}
                      {age !== null && (
                        <span className="font-normal opacity-75">{age} yrs</span>
                      )}
                    </span>
                    {ageGroupError && (
                      <p id={ageGroupErrorId} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {ageGroupError}
                      </p>
                    )}
                    {!ageGroupError && outsideInsuredBand && (
                      <p className="mt-1 text-xs text-[var(--text-sub)]">Some plans may be view only</p>
                    )}
                  </div>
                ) : (
                  <span className="text-sm text-[var(--text-muted)]">—</span>
                )}
              </div>

              {/* Remove button on SM+ */}
              <div className="hidden sm:flex sm:min-h-11 sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  disabled={!canRemove}
                  aria-label={`Remove traveller ${idx + 1}`}
                  title={
                    !canRemove
                      ? `${PARTY_LABELS[partyType]} trips require at least ${minCount} traveller${minCount > 1 ? 's' : ''}`
                      : `Remove traveller ${idx + 1}`
                  }
                  className="inline-flex size-11 items-center justify-center rounded-md text-[#006838] hover:bg-[#f1f2f0] focus-visible:outline-2 focus-visible:outline-[#006838] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#d0e3c8] dark:hover:bg-[#303232]"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer: + Add traveller */}
      <div className="flex items-center justify-end border-t border-[#dfe7df] px-4 py-3 dark:border-[#3d4140]">
        <button
          type="button"
          onClick={onAdd}
          disabled={!canAdd}
          title={!canAdd ? `Maximum ${MAX_TRAVELLERS} travellers allowed` : undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#c7d4c9] bg-[var(--subtle)] px-4 py-2 text-sm font-semibold text-[#006838] hover:bg-[#e2eddb] focus-visible:outline-2 focus-visible:outline-[#006838] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#565c58] dark:text-[#d0e3c8] dark:hover:bg-[#303232]"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Add traveller</span>
        </button>
      </div>
    </div>
  )
}