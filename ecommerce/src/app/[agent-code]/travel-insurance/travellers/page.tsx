'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react'
import { format, subDays } from 'date-fns'
import { Header } from '@/components/layout/header'
import { TravellerTable } from '@/components/travel-insurance/traveller-table'
import { useFullQuoteResponseStore, useTravelInsuranceStore } from '@/store/travel-insurance-store'
import type { AgeGroup, TravellerEntry } from '@/types/travel-insurance/travellers'
import { deriveAgeGroup, toLocalIsoDate } from '@/utils/travel/age'
import {
  createEmptyTraveller,
  ensureLead,
  minTravellers,
  normalizeTravellerOrder,
  reconcilePartyAndCount,
  validateTravellerSet,
} from '@/utils/travel/travellers'
import { validateTravellerAgeGroups } from '@/utils/travel/age-group-check'
import { travelInsuranceSchemaToInitCompareQuote } from '@/utils/mappers/travel-insurance/init-compare-quote'
import { resolveAgentCode } from '@/lib/agent-code'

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
      <Header agentCode={agentCode} currentStep={1} stepOneLabel="Traveler(s)" cta={null} />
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
  const yesterdayStr = useMemo(() => format(subDays(new Date(), 1), 'yyyy-MM-dd'), [])

  const [partyType, setPartyType] = useState(travelDetails.partyType ?? 'individual')
  const [travellers, setTravellers] = useState<TravellerEntry[]>(() => {
    const existing = travelDetails.travellers ?? []
    if (existing.length >= 2) return existing
    const min = Math.max(2, existing.length)
    return Array.from({ length: min }, (_, i) => existing[i] ?? createEmptyTraveller(i === 0))
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [partyNotice, setPartyNotice] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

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
        setPartyNotice(`Lead changed to Traveller ${reassignedToIndex + 1}.`)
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
    setTravellers((prev) => [...prev, createEmptyTraveller(false)])
  }

  const handleRemove = (index: number) => {
    setPartyNotice('')
    const min = minTravellers(partyType)
    if (travellers.length <= min) return
    setTravellers((prev) => {
      const next = prev.filter((_, i) => i !== index)
      const { travellers: ensured, reassignedToIndex } = ensureLead(next, departureIso)
      if (reassignedToIndex !== null) {
        setPartyNotice(`Lead changed to Traveller ${reassignedToIndex + 1}.`)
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
      setFieldErrors(localErrors)
      setFormError(Object.values(localErrors)[0])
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
    setSubmitting(false)
    router.push(`/${agentCode}/travel-insurance/plans`)
  }

  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)] dark:text-[#d0e3c8]">
        Travel insurance · Step 1 of 5
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text-main)] sm:text-3xl">
        Travellers
      </h1>
      <p className="mt-2 text-base text-[var(--text-sub)]">
        Review each traveller&apos;s birth date and age group, then confirm who will be the lead traveller.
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

        <TravellerTable
          travellers={travellers}
          partyType={partyType}
          departureIso={departureIso}
          yesterdayIso={yesterdayStr}
          fieldErrors={fieldErrors}
          onChangeDob={handleChangeDob}
          onChangeLead={handleChangeLead}
          onAdd={handleAdd}
          onRemove={handleRemove}
        />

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
                Continue to plans
                <ArrowRight className="size-4" aria-hidden />
              </>
            )}
          </button>
        </div>
      </form>
    </main>
  )
}
