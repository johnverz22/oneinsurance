'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, Loader2, Info } from 'lucide-react'
import { format } from 'date-fns'
import { Header } from '@/components/layout/header'
import { TravellerList } from '@/components/travel-insurance/traveller-list'
import { TripSummaryModal } from '@/components/travel-insurance/trip-summary-modal'
import { useFullQuoteResponseStore, useTravelInsuranceStore } from '@/store/travel-insurance-store'
import type { AgeGroup, TravellerEntry } from '@/types/travel-insurance/travellers'
import { ageOn, deriveAgeGroup, toLocalIsoDate } from '@/utils/travel/age'
import {
  createEmptyTraveller,
  ensureDisplayIndices,
  ensureLead,
  isChildOnlyTrip,
  minTravellers,
  nextDisplayIndex,
  normalizeTravellerOrder,
  reconcilePartyAndCount,
  sortByDisplayIndex,
  validateTravellerSet,
} from '@/utils/travel/travellers'
import { validateTravellerAgeGroups } from '@/utils/travel/age-group-check'
import { travelInsuranceSchemaToInitCompareQuote } from '@/utils/mappers/travel-insurance/init-compare-quote'
import { resolveAgentCode } from '@/lib/agent-code'
import { countryLabel, formatDays, formatPartyType, formatTripRange, getTripDays } from '@/utils/trip-summary'

export default function TravellersSetupPage() {
  const router = useRouter()
  const params = useParams()
  const agentCode = resolveAgentCode(params['agent-code'] as string)
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const hasTrip = useTravelInsuranceStore(
    (s) => !!s.travelDetails.travelDetailList?.[0]?.TravelCountry
  )

  useEffect(() => {
    if (hydrated && !hasTrip) {
      router.replace(`/${agentCode}/travel-insurance`)
    }
  }, [hydrated, hasTrip, router, agentCode])

  return (
    <>
      <Header agentCode={agentCode} currentStep={1} stepOneLabel="Traveller(s)" cta={null} />
      {hydrated && hasTrip ? (
        <TravellersSetupContent agentCode={agentCode} />
      ) : (
        <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
          <div className="h-4 w-48 animate-pulse rounded bg-[var(--border)]" />
          <div className="mt-3 h-9 w-56 animate-pulse rounded-lg bg-[var(--border)]" />
          <div className="mt-6 h-72 w-full animate-pulse rounded-xl bg-[var(--border)]" />
        </main>
      )}
    </>
  )
}

function TravellersSetupContent({ agentCode }: { agentCode: string }) {
  const router = useRouter()
  const {
    travelDetails,
    updateTravelDetails,
    resetAvailForm,
    setInsurancePlans,
    resetQuoteRefetchCount,
    setFormModified,
    setClientRequest,
    setStep,
  } = useTravelInsuranceStore()
  const resetApiResponse = useFullQuoteResponseStore((s) => s.resetApiResponse)

  const departureIso = useMemo(
    () => toLocalIsoDate(travelDetails.departureDate) ?? '',
    [travelDetails.departureDate]
  )
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), [])

  const [partyType, setPartyType] = useState(travelDetails.partyType ?? 'individual')
  const [travellers, setTravellers] = useState<TravellerEntry[]>(() => {
    const existing = sortByDisplayIndex(ensureDisplayIndices(travelDetails.travellers ?? []))
    if (existing.length >= 2) return existing
    const min = Math.max(2, existing.length)
    return Array.from({ length: min }, (_, i) =>
      existing[i] ?? createEmptyTraveller(i === 0, i + 1)
    )
  })

  const viewOnlyIds = useMemo(
    () =>
      new Set(
        travellers
          .filter((t) => {
            const age = ageOn(t.dateOfBirth, departureIso)
            return age !== null && (age < 1 || age > 75)
          })
          .map((t) => t.id)
      ),
    [travellers, departureIso]
  )
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [partyNotice, setPartyNotice] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  // Validated travellers waiting for the person to confirm in the trip summary modal
  const [pendingTravellers, setPendingTravellers] = useState<TravellerEntry[] | null>(null)

  // Reactively clear stale field errors and the banner whenever the user
  // fixes a DOB, changes the principal, adds or removes a traveller.
  // We re-run validateTravellerSet with the current state and drop any error
  // key that is no longer present in the fresh result, then also clear
  // formError when no errors remain.
  useEffect(() => {
    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev
      const fresh = validateTravellerSet(travellers, partyType, departureIso, todayStr)

      // Build the expanded fresh set the same way handleContinue does so the
      // per-row ageGroup keys are included in the "still valid" check.
      const freshExpanded: Record<string, string> = { ...fresh }
      if (fresh['travellers.adult']) {
        travellers.forEach((t, idx) => {
          if (deriveAgeGroup(t.dateOfBirth, departureIso) === 'child') {
            freshExpanded[`travellers.${idx}.ageGroup`] = 'Must be 18 or older on the departure date.'
          }
        })
      }
      if (fresh['travellers.lead']) {
        const leadIdx = travellers.findIndex((t) => t.isLead)
        if (leadIdx >= 0) {
          freshExpanded[`travellers.${leadIdx}.ageGroup`] = 'Principal traveller must be 18 or older.'
        }
      }

      // Keep only errors that still exist in the fresh set.
      const next: Record<string, string> = {}
      for (const [k, v] of Object.entries(prev)) {
        if (k in freshExpanded) next[k] = v
      }
      return next
    })

    setFormError((prev) => {
      if (!prev) return prev
      const fresh = validateTravellerSet(travellers, partyType, departureIso, todayStr)
      if (Object.keys(fresh).length === 0) return ''
      // If the specific error that produced the banner is gone, clear it.
      if (
        !fresh['travellers.adult'] &&
        !fresh['travellers.lead'] &&
        !fresh['travellers.count'] &&
        !fresh['travellers.departure']
      ) return ''
      return prev
    })
  }, [travellers, partyType, departureIso, todayStr])

  // Step 7: debounced age-group check whenever DOBs or age groups change
  useEffect(() => {
    if (!departureIso || travellers.some((t) => !t.dateOfBirth)) {
      setWarnings([])
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const tempDetails = {
          ...travelDetails,
          partyType,
          travellers,
        }
        const compareReq = travelInsuranceSchemaToInitCompareQuote(tempDetails, agentCode)
        const outcome = await validateTravellerAgeGroups(compareReq, controller.signal)
        if (controller.signal.aborted) return
        setWarnings(outcome.warnings)
        if (!outcome.canProceed) {
          setFieldErrors((prev) => ({ ...prev, ...outcome.rowErrors }))
        } else {
          // Clear stale ageGroup errors when valid
          setFieldErrors((prev) => {
            const next = { ...prev }
            for (const k of Object.keys(next)) {
              if (k.endsWith('.ageGroup')) delete next[k]
            }
            return next
          })
        }
      } catch {
        // AbortError or network — ignored per Step 7
      }
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [travellers, partyType, travelDetails, departureIso, agentCode])

  const handleChangeDob = (index: number, dob: string) => {
    setPartyNotice('')
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[`travellers.${index}.dateOfBirth`]
      delete next[`travellers.${index}.ageGroup`]
      return next
    })
    setTravellers((prev) => {
      const updated = prev.map((t, i) =>
        i === index
          ? {
              ...t,
              dateOfBirth: dob,
              ageGroup: deriveAgeGroup(dob, departureIso) ?? t.ageGroup,
            }
          : t
      )
      const { travellers: ensured, reassignedToIndex } = ensureLead(updated, departureIso)
      if (reassignedToIndex !== null) {
        setPartyNotice(
          `Principal changed to Traveller ${ensured[reassignedToIndex]?.displayIndex ?? reassignedToIndex + 1}.`
        )
      }
      return ensured
    })
  }

  const handleChangeLead = (index: number) => {
    setPartyNotice('')
    setTravellers((prev) => prev.map((t, i) => ({ ...t, isLead: i === index })))
  }

  const handleAdd = () => {
    setPartyNotice('')
    const rec = reconcilePartyAndCount(partyType, travellers.length + 1, 'count')
    setPartyType(rec.partyType)
    setTravellers((prev) => [...prev, createEmptyTraveller(false, nextDisplayIndex(prev))])
  }

  const handleRemove = (index: number) => {
    setPartyNotice('')
    const min = minTravellers(partyType)
    if (travellers.length <= min) return
    setTravellers((prev) => {
      const next = prev.filter((_, i) => i !== index)
      const { travellers: ensured, reassignedToIndex } = ensureLead(next, departureIso)
      if (reassignedToIndex !== null) {
        setPartyNotice(
          `Principal changed to Traveller ${ensured[reassignedToIndex]?.displayIndex ?? reassignedToIndex + 1}.`
        )
      }
      return ensured
    })
  }

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    setFieldErrors({})

    const localErrors = validateTravellerSet(travellers, partyType, departureIso, todayStr)
    if (Object.keys(localErrors).length > 0) {
      // Expand global errors into per-row ageGroup highlights so the table rows
      // are visibly marked, not just the banner.
      const expanded: Record<string, string> = { ...localErrors }

      if (localErrors['travellers.adult']) {
        // Every child row contributes to the all-children block — flag each one.
        travellers.forEach((t, idx) => {
          if (deriveAgeGroup(t.dateOfBirth, departureIso) === 'child') {
            const key = `travellers.${idx}.ageGroup`
            if (!expanded[key]) {
              expanded[key] = 'Must be 18 or older on the departure date.'
            }
          }
        })
      }

      if (localErrors['travellers.lead']) {
        // Flag the offending principal row (child principal).
        const leadIdx = travellers.findIndex((t) => t.isLead)
        if (leadIdx >= 0) {
          const key = `travellers.${leadIdx}.ageGroup`
          if (!expanded[key]) {
            expanded[key] = 'Principal traveller must be 18 or older.'
          }
        }
      }

      setFieldErrors(expanded)
      // Prefer the most actionable top-level message.
      const bannerMessage =
        localErrors['travellers.adult'] ??
        localErrors['travellers.lead'] ??
        Object.values(localErrors)[0]
      setFormError(bannerMessage)
      return
    }

    const canonicalTravellers = normalizeTravellerOrder(travellers)
    const nextDetails = {
      ...travelDetails,
      partyType,
      travellers: canonicalTravellers,
    }

    setSubmitting(true)
    const compareReq = travelInsuranceSchemaToInitCompareQuote(nextDetails, agentCode)
    const ageOutcome = await validateTravellerAgeGroups(compareReq)
    setWarnings(ageOutcome.warnings)

    if (!ageOutcome.canProceed) {
      setSubmitting(false)
      setFieldErrors(ageOutcome.rowErrors)
      setFormError(
        Object.values(ageOutcome.rowErrors)[0] ||
          ageOutcome.blockingMessage ||
          'Please check the highlighted traveller details.'
      )
      return
    }

    // Same confirmation step as the single-traveller search: review the trip, then continue
    setSubmitting(false)
    setPendingTravellers(canonicalTravellers)
  }

  const commitAndContinue = (canonicalTravellers: TravellerEntry[]) => {
    const nextDetails = {
      ...travelDetails,
      partyType,
      travellers: canonicalTravellers,
    }
    const prevTravellers = travelDetails.travellers ?? []
    const changed =
      travelDetails.partyType !== partyType ||
      prevTravellers.length !== canonicalTravellers.length ||
      prevTravellers.some(
        (t, idx) =>
          t.dateOfBirth !== canonicalTravellers[idx]?.dateOfBirth ||
          t.isLead !== canonicalTravellers[idx]?.isLead
      )
    if (changed) {
      resetAvailForm()
      resetApiResponse()
    }

    updateTravelDetails(nextDetails)
    setInsurancePlans(null)
    resetQuoteRefetchCount()
    setFormModified(false)
    setClientRequest({
      id: 'pending',
      status: 'fetching',
      errorMessage: undefined,
    })
    setStep(2)
    setPendingTravellers(null)
    router.push(`/${agentCode}/travel-insurance/plans`)
  }

  const legs = travelDetails.travelDetailList ?? []
  const hasReturnLeg = Boolean(travelDetails.returnDestination) && legs.length > 1
  const destinationLegs = hasReturnLeg ? legs.slice(0, -1) : legs
  const summaryStops = [
    { kind: 'Traveling from', name: countryLabel(legs[0]?.PlaceOfOrgin) || 'Philippines' },
    ...destinationLegs.map((d, i) => ({
      kind: destinationLegs.length > 1 ? `Destination ${i + 1}` : 'Destination',
      name: countryLabel(d.TravelCountry),
    })),
    {
      kind: 'Return to',
      name: hasReturnLeg ? countryLabel(legs[legs.length - 1].TravelCountry) : 'Philippines',
    },
  ]
  const summaryDeparture = travelDetails.departureDate ? new Date(travelDetails.departureDate) : null
  const summaryReturn = travelDetails.returnDate ? new Date(travelDetails.returnDate) : null

  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)] dark:text-[#d0e3c8]">
        Travel insurance · Step 1 of 5
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-main)] sm:text-3xl">
        Travellers
      </h1>
      <p className="mt-2 text-base text-[var(--text-sub)]">
        Review each traveller&apos;s birth date and age group, then confirm who will be the principal traveller.
      </p>

      <form noValidate onSubmit={handleContinue} className="mt-6 space-y-5">
        {partyNotice && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-md border border-[var(--border)] bg-[var(--subtle)] px-3 py-2 text-xs font-medium text-[var(--text-main)]"
          >
            {partyNotice}
          </p>
        )}

        <TravellerList
          travellers={travellers}
          partyType={partyType}
          departureIso={departureIso}
          fieldErrors={fieldErrors}
          viewOnlyIds={viewOnlyIds}
          onChangeDob={handleChangeDob}
          onChangeLead={handleChangeLead}
          onAdd={handleAdd}
          onRemove={handleRemove}
        />

        {isChildOnlyTrip(travellers, departureIso) && (
          <div
            role="note"
            className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--subtle)] px-4 py-3 text-sm"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)] dark:text-[#d0e3c8]" aria-hidden />
            <p className="leading-5 text-[var(--text-sub)]">
              All travellers are children. You&apos;ll be asked for a policy holder&apos;s details on the
              quote step.
            </p>
          </div>
        )}

        {warnings.length > 0 && (
          <div
            role="status"
            className="rounded-lg border border-[var(--warn-border)] bg-[var(--warn-surface)] px-4 py-3 text-sm text-[var(--warn-text)]"
          >
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-end">
          <Link
            href={`/${agentCode}/travel-insurance#trip-search`}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--subtle)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] dark:border-[#707873] dark:text-[var(--text-main)]"
          >
            Back to trip details
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Checking…
              </>
            ) : (
              <>
                Find plans
                <ArrowRight className="size-4" aria-hidden />
              </>
            )}
          </button>
        </div>
      </form>

      <TripSummaryModal
        open={pendingTravellers !== null}
        onClose={() => setPendingTravellers(null)}
        onContinue={() => pendingTravellers && commitAndContinue(pendingTravellers)}
        stops={summaryStops}
        dates={summaryDeparture ? formatTripRange(summaryDeparture, summaryReturn) : '—'}
        days={summaryDeparture ? formatDays(getTripDays(summaryDeparture, summaryReturn)) : '—'}
        rows={[
          { label: 'Travellers', value: String(pendingTravellers?.length ?? travellers.length) },
          { label: 'Party type', value: formatPartyType(partyType) },
          { label: 'Trip type', value: travelDetails.isAnnualMultiTrip ? 'Annual multi-trip' : 'Single trip' },
        ]}
      />
    </main>
  )
}
