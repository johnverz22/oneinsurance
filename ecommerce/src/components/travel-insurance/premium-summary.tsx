'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { Info } from 'lucide-react'
import { COMPANIES } from '@/constants/companies'
import type { InsurancePlan } from '@/utils/travel/plan-view-model'
import {
  buildPlanViewModel,
  getLeftOutTravellerIndices,
} from '@/utils/travel/plan-view-model'
import { carrierCodeForInsurer } from '@/utils/insurer-codes'
import { resolveInsurerLogo } from '@/utils/travel/insurer-logo'
import { InsurerLogo } from '@/components/travel-insurance/insurer-logo'
import type { PartyType, TravellerView } from '@/types/travel-insurance/travellers'
import { formatPHP, toCents } from '@/utils/travel/money'
import { sortByDisplayIndex } from '@/utils/travel/travellers'
import { formatPartyType } from '@/utils/trip-summary'
import { ScrollableModal } from '@/components/ui/scrollable-modal'

export interface PremiumSummaryGroupMember {
  proposalNo: string
  premium: string
  travellerIndex: number
}

export interface PremiumSummaryProps {
  plan: InsurancePlan
  partyType: PartyType
  travellers: readonly TravellerView[]
  /** Per-traveller selected addon codes, indexed by canonical traveller position */
  travellerAddons?: readonly (readonly string[])[]
  /** Map from addon_code to display name (e.g. covid19 -> COVID-19) */
  addonNameMap?: Readonly<Record<string, string>>
  /** True on Review and Payment pages after full-quote has been generated */
  isPostFullQuote?: boolean
  /** Authoritative total from full-quote response (data.premium.amount / DuePremium) */
  fullQuoteTotal?: string | number | null
  /** Per-member quotes from full-quote response (Malayan Individual x2+) */
  groupMembers?: readonly PremiumSummaryGroupMember[]
  /** Optional link to change plan (shown on Step 3) */
  changePlanHref?: string
  /** Optional notice or footer content rendered below the total */
  footerSlot?: React.ReactNode
  /** Optional heading id for aria-labelledby */
  headingId?: string
  className?: string
}

export function PremiumSummary({
  plan,
  partyType,
  travellers,
  travellerAddons = [],
  addonNameMap = {},
  isPostFullQuote = false,
  fullQuoteTotal,
  groupMembers,
  changePlanHref,
  footerSlot,
  headingId = 'selected-plan-title',
  className = '',
}: PremiumSummaryProps) {
  const vm = useMemo(
    () => buildPlanViewModel(plan, travellers, partyType),
    [plan, travellers, partyType]
  )

  const leftOutIndices = useMemo(() => getLeftOutTravellerIndices(plan), [plan])

  const displayTravellers = useMemo(() => {
    if (leftOutIndices.size === 0) return travellers
    const covered = travellers.filter((t) => !leftOutIndices.has(t.index))
    if (covered.length === 0) return travellers
    const hasCoveredLead = covered.some((t) => t.isLead)
    return hasCoveredLead ? covered : covered.map((t, idx) => ({ ...t, isLead: idx === 0 }))
  }, [leftOutIndices, travellers])

  const displayRows = useMemo(
    () => vm.rows.filter((r) => r.isInsurable),
    [vm.rows]
  )

  const carrierCode = carrierCodeForInsurer({ code: plan.InsurerCode || '' })
  const provider = COMPANIES.find((c) => c.carrierCode === carrierCode)
  const insurer = provider?.companyName || plan.CarrierProductName || carrierCode
  const logo = resolveInsurerLogo(carrierCode, provider?.image || plan.LogoUrl)
  const planName = (plan.CarrierPlanDesc || plan.CarrierProductName || '').trim()
  const coveredCount = useMemo(() => {
    if (vm.showBreakdown) {
      const insurableCount = vm.rows.filter((r) => r.isInsurable).length
      if (insurableCount > 0) return insurableCount
    }
    return displayTravellers.length
  }, [vm.showBreakdown, vm.rows, displayTravellers.length])
  const isOona = plan.InsurerCode === 'OONA'
  const isMalayanIndividualGroup =
    partyType === 'individual' && coveredCount >= 2 && !isOona && vm.showBreakdown

  const cardTotal = String(plan.DuePremium ?? vm.total ?? '0')
  const authoritativeTotal =
    isPostFullQuote && fullQuoteTotal !== undefined && fullQuoteTotal !== null
      ? String(fullQuoteTotal)
      : cardTotal

  const priceUpdated = useMemo(() => {
    if (!isPostFullQuote || fullQuoteTotal === undefined || fullQuoteTotal === null) {
      return false
    }
    try {
      return toCents(String(fullQuoteTotal)) !== toCents(cardTotal)
    } catch {
      return false
    }
  }, [isPostFullQuote, fullQuoteTotal, cardTotal])

  const policyPill =
    coveredCount === 1
      ? '1 policy'
      : vm.policyPill ??
        (isOona && coveredCount >= 2
          ? '1 shared policy'
          : coveredCount >= 2
            ? `One policy for ${coveredCount} travellers`
            : '1 policy')

  const totalLabel = isPostFullQuote
    ? 'Total'
    : isOona
      ? 'Base premium'
      : 'Estimated total'

  const coveredLeadIndex = useMemo(
    () => displayTravellers.find((t) => t.isLead)?.index,
    [displayTravellers]
  )

  return (
    <div className={className}>
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)] dark:text-[#d0e3c8]">
        Your plan · {formatPartyType(partyType)} × {coveredCount}
      </p>

      {logo && <InsurerLogo logo={logo} alt={insurer} className="my-4" />}

      <p className="text-sm text-[var(--text-muted)]">{insurer}</p>
      <h2 id={headingId} className="mt-1 text-base font-semibold text-[var(--text-main)]">
        {planName}
      </h2>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-[var(--subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-sub)]">
          {policyPill}
        </span>
        {changePlanHref && (
          <Link
            href={changePlanHref}
            className="text-sm font-medium text-[var(--primary)] underline underline-offset-4 dark:text-[#d0e3c8]"
          >
            Change plan
          </Link>
        )}
      </div>

      {/* Traveller rows */}
      <ul
        className="mt-5 space-y-3.5 border-t border-[var(--border)] pt-4 text-sm"
        aria-label="Traveller premium breakdown"
      >
        {isMalayanIndividualGroup
          ? displayRows.map((row) => {
              const member = groupMembers?.find((m) => m.travellerIndex === row.index)
              const rowAmount =
                isPostFullQuote && member?.premium ? member.premium : row.premium
              const isRowLead =
                coveredLeadIndex !== undefined ? row.index === coveredLeadIndex : row.isLead
              const codes = travellerAddons[row.index] ?? []
              return (
                <li key={row.index} className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <TravellerRowHeading
                      displayIndex={row.displayIndex}
                      isLead={isRowLead}
                      ageGroupLabel={row.ageGroupLabel}
                    />
                    {row.isInsurable && rowAmount !== null ? (
                      <span className="shrink-0 font-semibold tabular-nums text-[var(--text-main)]">
                        {formatPHP(rowAmount)}
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs font-semibold text-[var(--warn-text)]">
                        Not covered
                      </span>
                    )}
                  </div>
                  {member?.proposalNo && (
                    <p className="text-xs text-[var(--text-muted)] [overflow-wrap:anywhere]">
                      Proposal{' '}
                      <span className="font-medium tabular-nums text-[var(--text-sub)]">
                        {member.proposalNo}
                      </span>
                    </p>
                  )}
                  {codes.length > 0 && (
                    <TravellerAddonChips codes={codes} addonNameMap={addonNameMap} />
                  )}
                </li>
              )
            })
          : sortByDisplayIndex(displayTravellers).map((t) => {
              const codes = travellerAddons[t.index] ?? []
              const ageGroupText =
                t.ageGroup === 'child' ? 'Child' : t.ageGroup === 'adult' ? 'Adult' : ''
              return (
                <li key={t.id || t.index} className="space-y-1.5">
                  <TravellerRowHeading
                    displayIndex={t.displayIndex}
                    isLead={t.isLead}
                    ageGroupLabel={ageGroupText}
                  />
                  {codes.length > 0 ? (
                    <TravellerAddonChips codes={codes} addonNameMap={addonNameMap} />
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">No add-ons</p>
                  )}
                </li>
              )
            })}
      </ul>

      {/* Total row with heavy top rule */}
      <div
        className="mt-5 border-t-2 border-[var(--border)] pt-4"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-[var(--text-sub)]">{totalLabel}</p>
          {priceUpdated && (
            <span className="rounded-full bg-[var(--warn-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warn-text)]">
              Price updated
            </span>
          )}
        </div>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-[var(--text-main)]">
          {formatPHP(authoritativeTotal)}
        </p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {coveredCount === 1 ? 'For 1 traveller' : `For ${coveredCount} travellers`}
        </p>
        {isOona && !isPostFullQuote && (
          <p className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-[var(--text-muted)]">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Total includes add-ons, priced when the quote is created.
          </p>
        )}
      </div>

      {footerSlot && <div className="mt-5">{footerSlot}</div>}
    </div>
  )
}

function TravellerRowHeading({
  displayIndex,
  isLead,
  ageGroupLabel,
}: {
  displayIndex: number
  isLead: boolean
  ageGroupLabel: string
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="font-medium text-[var(--text-main)]">
        Traveller {displayIndex}
      </span>
      {ageGroupLabel && (
        <span className="text-xs text-[var(--text-muted)]">
          · {ageGroupLabel}
        </span>
      )}
      {isLead && (
        <span className="rounded-full bg-[#e2eddb] px-2 py-0.5 text-[11px] leading-4 font-semibold text-[#006838] dark:bg-[#1c3020] dark:text-[#d0e3c8]">
          Lead
        </span>
      )}
    </div>
  )
}

function TravellerAddonChips({
  codes,
  addonNameMap,
}: {
  codes: readonly string[]
  addonNameMap: Readonly<Record<string, string>>
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {codes.map((code) => (
        <span
          key={code}
          className="inline-flex items-center rounded-md bg-[var(--subtle)] px-2 py-0.5 text-xs font-medium text-[var(--text-sub)]"
        >
          {addonNameMap[code] || code}
        </span>
      ))}
    </div>
  )
}

export function PremiumBreakdownModal({
  open,
  onClose,
  ...summaryProps
}: PremiumSummaryProps & { open: boolean; onClose: () => void }) {
  return (
    <ScrollableModal
      open={open}
      onClose={onClose}
      title="Price breakdown"
      titleId="premium-breakdown-title"
      maxWidth="max-w-lg"
      closeLabel="Close price breakdown"
    >
      <PremiumSummary {...summaryProps} headingId="premium-breakdown-sheet-plan" />
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--subtle)] dark:border-[#707873] dark:text-[var(--text-main)]"
        >
          Close
        </button>
      </div>
    </ScrollableModal>
  )
}
