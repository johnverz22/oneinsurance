'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { AlertCircle, ChevronDown, ChevronRight, Info, Loader2 } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { ModifySearchModal } from '@/components/travel-insurance/modify-search-modal'
import { TripSummary } from '@/components/travel-insurance/travel-sticky-bar'
import { TravellerCard } from '@/components/travel-insurance/traveller-card'
import { PolicyHolderCard } from '@/components/travel-insurance/policy-holder-card'
import { DataSharingDialog, EditTravellersDialog, ReviewDialog } from '@/components/travel-insurance/quote-dialogs'
import {
  holderIdFilesStore,
  idFilesStore,
  useFullQuoteResponseStore,
  useTravelInsuranceStore,
} from '@/store/travel-insurance-store'
import { selectCoveredCounts, selectCoveredTravellerViews, selectTravellerViews } from '@/store/travel-selectors'
import { isChildOnlyTrip, sortByDisplayIndex } from '@/utils/travel/travellers'
import { buildPlanViewModel, getLeftOutTravellerIndices } from '@/utils/travel/plan-view-model'
import { useFullQuoteRequest } from '@/app/data/mutations/full-quote-request'
import { InsurerLogo } from '@/components/travel-insurance/insurer-logo'
import { resolveInsurerLogo } from '@/utils/travel/insurer-logo'
import { COMPANIES, CARRIER_BRAND_COLORS } from '@/constants/companies'
import { FullQuoteResponse, FullQuoteResponseSchema } from '@/types/travel-insurance/policy-types'
import { PersonalInfoFormData, PolicyHolderFormData } from '@/types/travel-insurance/travel-insurance-request'
import { igwFullQuoteToPolicyData, mapToIgwFullQuoteRequest } from '@/utils/mappers/travel-insurance/full-quote'
import { groupPlanBenefits } from '@/utils/travel-benefits-helpers'
import { groupBenefits } from '@/utils/travel-benefits'
import { KeyConditions } from '@/components/travel-insurance/key-conditions'
import { PremiumBreakdownModal, PremiumSummary } from '@/components/travel-insurance/premium-summary'
import {
  emptyPolicyHolder,
  emptyTraveller,
  fieldRulesForCarrier,
  travellerOf,
  validatePolicyHolders,
  validateTravellers,
} from '@/utils/traveller-form'
import { parseLocalIsoDate, toLocalIsoDate } from '@/utils/travel/age'
import { formatPHP } from '@/utils/travel/money'
import { formatDays, formatPartyType, formatTripRange, getTripDays, countryLabel } from '@/utils/trip-summary'
import { resolveAgentCode } from '@/lib/agent-code'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/* ── Critical notice (spec D) ── */
function ProposalNotice() {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--subtle)] px-4 py-3 text-sm"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-[var(--primary)] dark:text-[#d0e3c8]" aria-hidden />
      <p className="leading-5 text-[var(--text-sub)]">
        Generated proposals cannot be edited. Changes require cancellation and a new quote.
      </p>
    </div>
  )
}

export default function Step3GenerateQuotePage() {
  const router = useRouter()
  const params = useParams()
  const agentCode = resolveAgentCode(params['agent-code'] as string)
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )
  const hasPlan = useTravelInsuranceStore((s) => !!s.coverageOption.selectedPlan)
  const hasTrip = useTravelInsuranceStore((s) => !!s.travelDetails.travelDetailList?.[0]?.TravelCountry)
  const [modifyOpen, setModifyOpen] = useState(false)

  useEffect(() => {
    if (!hydrated) return
    if (!hasTrip) router.replace(`/${agentCode}/travel-insurance`)
    else if (!hasPlan && !modifyOpen) router.replace(`/${agentCode}/travel-insurance/plans`)
  }, [hydrated, hasTrip, hasPlan, modifyOpen, router, agentCode])

  const handleModified = () => {
    useTravelInsuranceStore.getState().resetCoverageOption()
    idFilesStore.clear()
    holderIdFilesStore.clear()
    setModifyOpen(false)
    router.push(`/${agentCode}/travel-insurance/plans`)
  }

  return (
    <>
      <Header agentCode={agentCode} currentStep={3} onEditTrip={() => setModifyOpen(true)} />
      {hydrated && hasPlan && hasTrip ? (
        <QuoteContent agentCode={agentCode} onEditTrip={() => setModifyOpen(true)} />
      ) : (
        <div className="w-full mx-auto max-w-7xl px-4 pb-28 pt-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8" aria-busy="true">
          <div className="hidden sm:block mb-8 h-14 w-full animate-pulse rounded-lg bg-[#dfe7df] dark:bg-[#3d4140]" />
          <div className="sm:hidden mt-4 h-11 w-full animate-pulse rounded-lg bg-[var(--border)]" />

          <div className="mt-6 space-y-2">
            <div className="h-8 sm:h-9 w-64 animate-pulse rounded-lg bg-[var(--border)]" />
            <div className="h-4 sm:h-5 w-96 max-w-full animate-pulse rounded bg-[var(--border)]" />
          </div>

          <div className="w-full quote-page-layout mt-6 lg:mt-8">
            <div className="min-w-0 space-y-6">
              <div className="h-44 w-full animate-pulse rounded-lg bg-[var(--border)]" />
              <div className="h-96 w-full animate-pulse rounded-lg bg-[var(--border)]" />
            </div>
            <div className="hidden lg:block h-72 w-full animate-pulse rounded-lg bg-[var(--border)]" />
          </div>
        </div>
      )}
      <ModifySearchModal
        agentCode={agentCode}
        open={modifyOpen}
        onClose={() => setModifyOpen(false)}
        onSubmitted={handleModified}
      />
    </>
  )
}

function QuoteContent({ agentCode, onEditTrip }: { agentCode: string; onEditTrip: () => void }) {
  const router = useRouter()
  const {
    travelDetails,
    coverageOption,
    travelersInfo,
    clientRequest,
    updateTravelersInfo,
    updatePolicyHolders,
    setStep,
    setRefCode,
  } = useTravelInsuranceStore()
  const { setApiResponse } = useFullQuoteResponseStore()
  const { mutateAsync: requestFullQuote, isPending: submitting } = useFullQuoteRequest()

  const plan = coverageOption.selectedPlan!
  const travellerViews = useMemo(
    () => selectTravellerViews({ travelDetails }),
    [travelDetails]
  )
  const leftOutIndices = useMemo(
    () => getLeftOutTravellerIndices(plan),
    [plan]
  )
  const coveredTravellerViews = useMemo(
    () => selectCoveredTravellerViews({ travelDetails, coverageOption }),
    [travelDetails, coverageOption]
  )
  const displayCoveredViews = useMemo(
    () => sortByDisplayIndex(coveredTravellerViews),
    [coveredTravellerViews]
  )
  const coveredLeadView = useMemo(
    () => coveredTravellerViews.find((tv) => tv.isLead) ?? coveredTravellerViews[0],
    [coveredTravellerViews]
  )
  const coveredLeadIdx = coveredLeadView?.index ?? 0
  const counts = useMemo(
    () => selectCoveredCounts({ travelDetails, coverageOption }),
    [travelDetails, coverageOption]
  )
  const total = travellerViews.length
  const coveredTotal = coveredTravellerViews.length
  const canonicalDobs = useMemo(
    () => travellerViews.map((tv) => tv.dateOfBirth),
    [travellerViews]
  )

  const [travellers, setTravellers] = useState<PersonalInfoFormData[]>(() =>
    travellerViews.map((tv, i) => {
      const saved = travelersInfo[i]
      const savedDobIso = toLocalIsoDate(saved?.dateOfBirth)
      const matchesCanonical = Boolean(saved && savedDobIso && savedDobIso === tv.dateOfBirth)
      const base = matchesCanonical ? saved : emptyTraveller()
      return {
        ...base,
        dateOfBirth: parseLocalIsoDate(tv.dateOfBirth) ?? base.dateOfBirth,
        isPrincipalApplicant: i === 0,
        displayIndex: tv.displayIndex,
        selectedAddons: Array.isArray(base.selectedAddons) ? base.selectedAddons : [],
        idFrontUploaded: matchesCanonical && !leftOutIndices.has(i) ? !!idFilesStore.get(i)?.frontId : false,
        idBackUploaded: matchesCanonical && !leftOutIndices.has(i) ? !!idFilesStore.get(i)?.backId : false,
      }
    })
  )
  const [openIdx, setOpenIdx] = useState<Set<number>>(
    () => new Set([displayCoveredViews[0]?.index ?? coveredLeadIdx])
  )
  const [attempted, setAttempted] = useState(false)
  const [agreementOpen, setAgreementOpen] = useState(false)
  const [editTravellersOpen, setEditTravellersOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [submitError, setSubmitError] = useState<{ message: string; details: string[] } | null>(null)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [compareAgainBanner, setCompareAgainBanner] = useState<{
    message: string
    actionLabel: string
    href: string
  } | null>(null)
  // Track which traveller cards have an active ID scan so the submit button
  // can be disabled while any scan is in-flight.
  const [scanningTravellers, setScanningTravellers] = useState<Set<number>>(() => new Set())
  const anyScanning = scanningTravellers.size > 0

  /* Input focus detection for hiding sticky bar on mobile */
  const [inputFocused, setInputFocused] = useState(false)
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') setInputFocused(true)
    }
    const onBlur = () => setInputFocused(false)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    return () => {
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
    }
  }, [])

  useEffect(() => {
    updateTravelersInfo(travellers)
  }, [travellers, updateTravelersInfo])

  const carrierCode = coverageOption.carrierCode
  const departureIso = useMemo(
    () => toLocalIsoDate(travelDetails.departureDate),
    [travelDetails.departureDate]
  )
  const isChildOnly = useMemo(
    () => isChildOnlyTrip(travelDetails.travellers, departureIso),
    [travelDetails.travellers, departureIso]
  )
  // Rule 2: Insured travellers (both adult and child) require valid ID submission.
  const fieldRules = useMemo(() => fieldRulesForCarrier(carrierCode), [carrierCode])
  // Rule 1: Policy holders are not required for valid ID submission.
  // id_type and id_number are always required by the IGW API when a policyholder
  // is sent, regardless of insurer — enforced via policyHolderSchema.
  const holderRules = useMemo(
    () => ({ ...fieldRules, requiresIdFront: false, requiresIdBack: false }),
    [fieldRules]
  )

  // Option A: backend currently accepts one top-level policyholder per quote for all party types.
  const isIndividualMultiPolicy =
    isChildOnly && travelDetails.partyType === 'individual' && coveredTotal > 1

  const [policyHolders, setPolicyHolders] = useState<PolicyHolderFormData[]>(() => {
    const savedList = useTravelInsuranceStore.getState().policyHolders
    const saved = savedList[0]
    if (!saved) return [emptyPolicyHolder()]
    return [{ ...saved }]
  })
  const [openHolderIdx, setOpenHolderIdx] = useState<Set<number>>(() => new Set([0]))

  const activeHolders = useMemo(() => {
    if (!isChildOnly) return []
    return [policyHolders[0] ?? emptyPolicyHolder()]
  }, [isChildOnly, policyHolders])

  useEffect(() => {
    updatePolicyHolders(activeHolders)
  }, [activeHolders, updatePolicyHolders])

  const handleHolderChange = useCallback(
    (idx: number, update: (prev: PolicyHolderFormData) => PolicyHolderFormData) => {
      setServerErrors((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([k]) => !k.startsWith(`holder.${idx}.`))
        )
      )
      setPolicyHolders((prev) => {
        const next = [...prev]
        while (next.length <= idx) next.push(emptyPolicyHolder())
        next[idx] = update(next[idx])
        const wasComplete =
          Object.keys(validatePolicyHolders(prev, holderRules, departureIso)).length === 0
        const isNowComplete =
          Object.keys(validatePolicyHolders(next, holderRules, departureIso)).length === 0
        const firstCoveredIdx = displayCoveredViews[0]?.index
        if (!wasComplete && isNowComplete && firstCoveredIdx !== undefined) {
          setOpenIdx((s) => new Set([...s, firstCoveredIdx]))
        }
        return next
      })
    },
    [displayCoveredViews, holderRules, departureIso]
  )

  /* Auto-expand next traveller when current completes */
  const clientErrors = useMemo(
    () => validateTravellers(travellers, fieldRules, canonicalDobs, departureIso, leftOutIndices, coveredLeadIdx, isChildOnly),
    [travellers, fieldRules, canonicalDobs, departureIso, leftOutIndices, coveredLeadIdx, isChildOnly]
  )
  const holderErrors = useMemo(
    (): Record<string, string> =>
      isChildOnly ? validatePolicyHolders(activeHolders, holderRules, departureIso) : {},
    [isChildOnly, activeHolders, holderRules, departureIso]
  )
  const errors = useMemo(
    (): Record<string, string> => ({ ...serverErrors, ...clientErrors, ...holderErrors }),
    [serverErrors, clientErrors, holderErrors]
  )

  const handleTravellerChange = useCallback(
    (i: number, update: (prev: PersonalInfoFormData) => PersonalInfoFormData) => {
      setServerErrors((prev) => {
        if (!Object.keys(prev).some((k) => k.startsWith(`${i}.`))) return prev
        const next: Record<string, string> = {}
        for (const [k, v] of Object.entries(prev)) {
          if (!k.startsWith(`${i}.`)) next[k] = v
        }
        return next
      })
      setTravellers((prev) => {
        const next = prev.map((p, j) => (j === i ? update(p) : p))
        // Auto-expand next covered traveller if this one just became error-free
        const wasComplete =
          !Object.keys(validateTravellers(prev, fieldRules, canonicalDobs, departureIso, leftOutIndices, coveredLeadIdx, isChildOnly)).some((k) => k.startsWith(`${i}.`))
        const isNowComplete =
          !Object.keys(validateTravellers(next, fieldRules, canonicalDobs, departureIso, leftOutIndices, coveredLeadIdx, isChildOnly)).some((k) => k.startsWith(`${i}.`))
        const displayPos = displayCoveredViews.findIndex((tv) => tv.index === i)
        const nextIdx =
          displayPos >= 0 ? displayCoveredViews[displayPos + 1]?.index : undefined
        if (!wasComplete && isNowComplete && nextIdx !== undefined) {
          setOpenIdx((s) => new Set([...s, nextIdx]))
        }
        return next
      })
    },
    [displayCoveredViews, fieldRules, canonicalDobs, departureIso, leftOutIndices, coveredLeadIdx, isChildOnly]
  )

  const provider = COMPANIES.find((c) => c.carrierCode === carrierCode)
  const insurer = provider?.companyName || plan.CarrierProductName || carrierCode
  const logo = resolveInsurerLogo(carrierCode, plan.LogoUrl)
  const basePremiumStr = String(plan.DuePremium || plan.GrossPremium || plan.BeforeVatPremium || '0')
  const planVm = useMemo(
    () => buildPlanViewModel(plan, travellerViews, travelDetails.partyType),
    [plan, travellerViews, travelDetails.partyType]
  )
  const policyTotalFormatted = formatPHP(plan.DuePremium ?? planVm.total ?? 0)
  const planName = (plan.CarrierPlanDesc || plan.CarrierProductName || '').trim()

  const benefitGroups = useMemo(() => groupBenefits(plan), [plan])
  const addonGroups = useMemo(
    () =>
      Object.entries(groupPlanBenefits(plan).groupedAddonBenefits)
        .filter(([, g]) => g.children.length > 0)
        .map(([code, g]) => ({
          code,
          name: g.parent.CoverageName || g.parent.BenefitDesc,
          benefits: g.children,
        })),
    [plan]
  )
  const addonNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const g of addonGroups) map[g.code] = g.name
    return map
  }, [addonGroups])
  const travellerAddons = useMemo(
    () => travellers.map((t) => t.selectedAddons ?? []),
    [travellers]
  )
  const chosenAddonNames = useMemo(() => {
    const selectedCodes = new Set(travellerAddons.flat())
    return addonGroups.filter((a) => selectedCodes.has(a.code)).map((a) => a.name)
  }, [addonGroups, travellerAddons])

  const handleEditTravellers = useCallback(() => {
    setEditTravellersOpen(true)
  }, [])

  const confirmEditTravellers = useCallback(() => {
    setEditTravellersOpen(false)
    onEditTrip()
  }, [onEditTrip])

  const focusFirstError = useCallback((keys: string[]) => {
    // Wait for the traveller accordions to expand before hunting for the field
    window.setTimeout(() => {
      const els = Array.from(document.querySelectorAll<HTMLElement>('[data-field]')).filter((el) =>
        keys.includes(el.dataset.field ?? '')
      )
      const el = els[0]
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus({ preventScroll: true })
    }, 120)
  }, [])

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    const keys = Object.keys(errors)
    if (keys.length) {
      const bad = new Set(keys.map(travellerOf))
      setOpenIdx((prev) => new Set([...prev, ...bad]))
      const badHolders = keys
        .map((k) => k.match(/^holder\.(\d+)\./)?.[1])
        .filter((v): v is string => v !== undefined)
        .map(Number)
      if (badHolders.length) {
        setOpenHolderIdx((prev) => new Set([...prev, ...badHolders]))
      }
      // Focus + scroll to the first invalid field; the role=alert summary
      // above the form announces the error count on its own.
      focusFirstError(keys)
      return
    }
    setSubmitError(null)
    setReviewOpen(true)
  }

  const handleSubmit = async () => {
    setSubmitError(null)
    setCompareAgainBanner(null)
    setServerErrors({})
    try {
      const holders = isChildOnly ? activeHolders : []
      const request = mapToIgwFullQuoteRequest(
        {
          travelDetails,
          coverageOption,
          travelersInfo: travellers,
          policyHolder: holders[0] ?? null,
        },
        clientRequest.id ?? '',
        agentCode
      )
      const response = await requestFullQuote({
        fullQuoteRequest: request,
        // Insured travellers (both adult and child) submit their ID images.
        idImages: Array.from(idFilesStore.entries())
          .filter(([i]) => !leftOutIndices.has(i) && travellers[i])
          .map(([i, f]) => ({ person: travellers[i], ...f }))
          .filter((f) => f.frontId && f.backId)
          .map(({ person, frontId, backId }) => ({
            fileName: `${person.firstName.toLowerCase()}-${person.lastName.toLowerCase()}`,
            frontId: frontId!,
            backId: backId!,
          })),
      })

      if (!response?.success || !response.data) {
        const rawErrors = (response?.errors ?? {}) as Record<string, string[] | string>
        const mappedErrors: Record<string, string> = {}
        const otherDetails: string[] = []
        let banner: { message: string; actionLabel: string; href: string } | null = null
        let principalLogError = false

        for (const [key, val] of Object.entries(rawErrors)) {
          const msg = Array.isArray(val) ? val[0] : String(val)
          const dobMatch = key.match(/^travellers\.(\d+)\.date_of_birth$/)
          if (dobMatch) {
            const idx = Number(dobMatch[1])
            banner = {
              message: `Birth date for Traveller ${travellerViews[idx]?.displayIndex ?? idx + 1} no longer matches your search.`,
              actionLabel: 'Go back and compare again',
              href: `/${agentCode}/travel-insurance`,
            }
            continue
          }
          const addonMatch = key.match(/^travellers\.(\d+)\.selected_addons(?:\.\d+)?$/)
          if (addonMatch) {
            const idx = Number(addonMatch[1])
            mappedErrors[`${idx}.selectedAddons`] = msg
            continue
          }
          const principalMatch = key.match(/^travellers\.(\d+)\.is_principal_applicant$/)
          if (principalMatch) {
            console.error('[travel] Unexpected is_principal_applicant 422:', key, msg)
            principalLogError = true
            continue
          }
          const holderTravellerMatch = key.match(/^travellers\.(\d+)\.policyholder\.(.+)$/)
          if (holderTravellerMatch) {
            const hIdx = Number(holderTravellerMatch[1])
            const path = holderTravellerMatch[2]
              .replace('address.postal_code', 'address.zipCode')
              .replace(/address\.(city|province)_code/, 'address.$1')
              .replace('date_of_birth', 'dateOfBirth')
              .replace('first_name', 'firstName')
              .replace('middle_name', 'middleName')
              .replace('last_name', 'lastName')
              .replace('id_type', 'idType')
              .replace('id_number', 'idNumber')
              .replace(/^mobile$/, 'mobileNumber')
            mappedErrors[`holder.${hIdx}.${path}`] = msg
            otherDetails.push(msg)
            continue
          }
          if (key.startsWith('policyholder.')) {
            const path = key
              .slice('policyholder.'.length)
              .replace('address.postal_code', 'address.zipCode')
              .replace(/address\.(city|province)_code/, 'address.$1')
              .replace('date_of_birth', 'dateOfBirth')
              .replace('first_name', 'firstName')
              .replace('middle_name', 'middleName')
              .replace('last_name', 'lastName')
              .replace('id_type', 'idType')
              .replace('id_number', 'idNumber')
              .replace(/^mobile$/, 'mobileNumber')
            mappedErrors[`holder.0.${path}`] = msg
            // Also list it in the summary in case the field has no inline slot.
            otherDetails.push(msg)
            continue
          }
          if (key === 'plan_code') {
            banner = {
              message: 'This plan can’t be purchased for your travellers.',
              actionLabel: 'Back to plans',
              href: `/${agentCode}/travel-insurance/plans`,
            }
            continue
          }
          if (msg) otherDetails.push(msg)
        }

        if (Object.keys(mappedErrors).length > 0) {
          setServerErrors(mappedErrors)
          setAttempted(true)
          const bad = new Set(Object.keys(mappedErrors).map(travellerOf))
          setOpenIdx((prev) => new Set([...prev, ...bad]))
          if (Object.keys(mappedErrors).some((k) => k.startsWith('holder.'))) {
            setOpenHolderIdx((prev) => new Set([...prev, 0]))
          }
          setReviewOpen(false)
          focusFirstError(Object.keys(mappedErrors))
          return
        }

        if (banner) {
          setCompareAgainBanner(banner)
          setReviewOpen(false)
          window.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }

        setSubmitError({
          message: principalLogError
            ? 'There was a problem with the traveller configuration. Please try again.'
            : response?.message || 'We could not create your quote.',
          details: otherDetails,
        })
        return
      }

      const policyData = igwFullQuoteToPolicyData(response.data, {
        travelDetails,
        coverageOption,
        travelersInfo: travellers,
        policyHolder: holders[0] ?? null,
      })
      const apiResponse: FullQuoteResponse = { success: true, message: response.message, data: policyData }
      FullQuoteResponseSchema.parse(apiResponse)
      try {
        localStorage.setItem(`proposal_${policyData.ProposalNo}`, JSON.stringify(policyData))
      } catch {
        // storage unavailable — proposal still lives in the session store
      }
      setApiResponse(apiResponse)
      setRefCode(policyData.ProposalNo)
      setStep(4)
      router.push(`/${agentCode}/travel-insurance/review`)
    } catch (err) {
      console.error('Full quote failed:', err)
      setSubmitError({ message: 'Something went wrong while creating your quote. Please try again.', details: [] })
    }
  }

  const detail = travelDetails.travelDetailList[0]
  const departure = new Date(travelDetails.departureDate)
  const returning = new Date(travelDetails.returnDate)
  const days = getTripDays(departure, returning)
  const route = `${countryLabel(detail?.PlaceOfOrgin) || 'Philippines'} → ${travelDetails.travelDetailList.map((d) => countryLabel(d.TravelCountry)).join(', ')}`

  const hasErrors = attempted && Object.keys(errors).length > 0
  const errorCount = Object.keys(errors).length

  return (
    <>
      {/* ── Main page wrapper — extra bottom padding for sticky bar on mobile ── */}
      <div className="w-full mx-auto max-w-7xl px-4 pb-28 pt-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">

        {/* Desktop: show TripSummary inline (it manages its own floating state).
            Mobile: trip summary is shown inline as compact chip row — see below. */}
        <TripSummary onEdit={onEditTrip} premium={formatPHP(basePremiumStr)} coveredOnly />

        {/* ── Mobile compact trip chip (spec E) ── */}
        <div className="sm:hidden mt-4">
          <button
            type="button"
            onClick={onEditTrip}
            className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--subtle)] px-3 py-2.5 text-left text-sm"
          >
            <span className="min-w-0 truncate text-[var(--text-sub)]">
              {countryLabel(detail?.PlaceOfOrgin) || 'PH'} → {travelDetails.travelDetailList.map((d) => countryLabel(d.TravelCountry)).join(', ')} · {formatTripRange(departure, returning)} · {plural(coveredTotal, 'traveller')}
            </span>
            <span className="shrink-0 text-xs font-semibold text-[var(--primary)] dark:text-[#d0e3c8]">Modify</span>
          </button>
        </div>

        {/* ── Page heading (spec E: no eyebrow on mobile, keep title + subtitle) ── */}
        <h1 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl">Quote details</h1>
        <p className="mt-2 text-base leading-6 text-[var(--text-sub)] sm:text-base sm:leading-7">
          {addonGroups.length > 0
            ? 'Review your plan, select add-ons and enter traveller details to generate your quote.'
            : 'Review your plan and enter traveller details to generate your quote.'}
        </p>

        {/* ── 422 compare-again / plan-error banner (T5.6) ── */}
        {compareAgainBanner && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--warn-border)] bg-[var(--warn-surface)] px-4 py-3 text-sm text-[var(--warn-text)]"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p className="min-w-0 leading-6 font-medium">{compareAgainBanner.message}</p>
            </div>
            <Link
              href={compareAgainBanner.href}
              className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-[var(--warn-border)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--warn-text)] hover:bg-[var(--subtle)] dark:bg-[#1c1e1e]"
            >
              {compareAgainBanner.actionLabel}
            </Link>
          </div>
        )}

        {/* ── Error summary (spec A) ── */}
        {hasErrors && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm dark:border-red-800/40 dark:bg-red-900/10"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
            <p className="min-w-0 wrap-anywhere leading-6 text-red-800 dark:text-red-300">
              Please fix {plural(errorCount, 'field')} highlighted below before continuing.
            </p>
          </div>
        )}

        {/* ── Two-column layout (spec C) ── */}
        <div className="w-full quote-page-layout mt-6 lg:mt-8">

          {/* ── Left: form column ── */}
          <div className="flex min-w-0 flex-col gap-6">

            {/* Plan coverage accordion */}
            <details open className="travel-applicant-card travel-coverage">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
                <h2 className="text-base font-semibold">Coverage &amp; benefits</h2>
                <ChevronDown className="size-5 shrink-0 transition-transform [details[open]_&]:rotate-180" aria-hidden />
              </summary>
              <div className="mt-4">
                <div className="travel-coverage__plan">
                  <div className="travel-coverage__logo">
                    {logo && <InsurerLogo variant="bare" logo={logo} alt={insurer} />}
                  </div>
                  <div className="min-w-0 p-5 sm:p-6">
                    <p className="text-sm text-[var(--text-muted)]">{insurer}</p>
                    <h3 className="mt-1 text-base font-semibold sm:text-lg">{planName}</h3>
                  </div>
                </div>
                <div
                  className="travel-coverage__benefits mt-3"
                  role="region"
                  aria-label="Selected plan benefits"
                  tabIndex={0}
                >
                  {benefitGroups.map((group) => (
                    <section key={group.title} className="mb-5">
                      {benefitGroups.length > 1 && (
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--primary)] dark:text-[#d0e3c8]">
                          {group.title}
                        </h4>
                      )}
                      <dl>
                        {group.rows.map((row, i) => (
                          <div key={i} className="travel-coverage__row">
                            <dt>{row.label}</dt>
                            <dd className="font-medium sm:text-right">
                              {row.value}
                              {row.note && <span className="travel-benefit-note">{row.note}</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                  <KeyConditions className="mt-0" />
                </div>
              </div>
            </details>

            {/* ── Mobile / tablet compact plan summary row ── */}
            <div className="order-first lg:hidden">
              <div className="travel-applicant-card p-0 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setBreakdownOpen(true)}
                  aria-haspopup="dialog"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-base font-semibold leading-snug">{planName}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">{insurer}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-[var(--primary)] dark:text-[#d0e3c8]">
                      {formatPHP(basePremiumStr)}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--primary)] underline underline-offset-2 dark:text-[#d0e3c8]">
                      View breakdown
                    </p>
                  </div>
                  <ChevronRight className="ml-1 size-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
                </button>
              </div>
            </div>

            {/* Traveller form */}
            <form noValidate className="space-y-6" onSubmit={handleReview} id="traveller-form">
              {(() => {
                const renderTravellerCard = (
                  tv: (typeof displayCoveredViews)[number],
                  policyMeta?: { label?: string; premium?: string }
                ) => {
                  const i = tv.index
                  const t = travellers[i]
                  if (!t) return null
                  return (
                    <TravellerCard
                      key={tv.id || i}
                      index={i}
                      displayIndex={t.displayIndex ?? tv.displayIndex}
                      isLead={tv.isLead}
                      ageGroup={tv.ageGroup ?? 'adult'}
                      data={t}
                      errors={errors}
                      showErrors={attempted}
                      open={openIdx.has(i)}
                      onToggle={(open) =>
                        setOpenIdx((prev) => {
                          if (prev.has(i) === open) return prev
                          const next = new Set(prev)
                          if (open) next.add(i)
                          else next.delete(i)
                          return next
                        })
                      }
                      onChange={(update) => handleTravellerChange(i, update)}
                      onOpenAgreement={() => setAgreementOpen(true)}
                      principalTraveller={!tv.isLead ? travellers[coveredLeadIdx] : undefined}
                      rules={fieldRules}
                      addonGroups={addonGroups}
                      onEditTravellers={handleEditTravellers}
                      onScanningChange={(scanning) =>
                        setScanningTravellers((prev) => {
                          const next = new Set(prev)
                          if (scanning) next.add(i)
                          else next.delete(i)
                          return next
                        })
                      }
                      isChildOnlyTrip={isChildOnly}
                      policyHolder={isChildOnly ? (activeHolders[0] ?? emptyPolicyHolder()) : undefined}
                      policyLabel={policyMeta?.label}
                      policyPremium={policyMeta?.premium}
                    />
                  )
                }

                const renderHolderCard = (subtitle: string) => (
                  <PolicyHolderCard
                    index={0}
                    subtitle={subtitle}
                    data={activeHolders[0] ?? emptyPolicyHolder()}
                    errors={errors}
                    showErrors={attempted}
                    open={openHolderIdx.has(0)}
                    onToggle={(open) =>
                      setOpenHolderIdx((prev) => {
                        const next = new Set(prev)
                        if (open) next.add(0)
                        else next.delete(0)
                        return next
                      })
                    }
                    onChange={(u) => handleHolderChange(0, u)}
                    onOpenAgreement={() => setAgreementOpen(true)}
                    rules={holderRules}
                    departureIso={departureIso}
                    onScanningChange={(scanning) =>
                      setScanningTravellers((prev) => {
                        const next = new Set(prev)
                        if (scanning) next.add(-1)
                        else next.delete(-1)
                        return next
                      })
                    }
                  />
                )

                if (!isChildOnly) {
                  return (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <h2 className="text-lg font-semibold sm:text-xl">Traveller information</h2>
                          <p className="mt-1.5 text-base leading-6 text-[var(--text-muted)]">
                            Enter details as shown on each traveller&apos;s ID.
                          </p>
                          {coveredTotal > 1 && coveredLeadView && (
                            <p className="mt-1.5 text-base leading-6 text-[var(--text-muted)]">
                              Traveller {coveredLeadView.displayIndex} is the{' '}
                              <strong className="font-semibold text-[var(--text-sub)]">Principal</strong>{' '}
                              and policyholder for payment and policy correspondence.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleEditTravellers}
                          className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--primary)] underline underline-offset-4 hover:no-underline dark:text-[#d0e3c8]"
                        >
                          Edit travellers
                        </button>
                      </div>
                      {displayCoveredViews.map((tv) => renderTravellerCard(tv))}
                    </div>
                  )
                }

                return (
                  <>
                    {/* 1. Policy holder (separate section above Traveller information) */}
                    <section aria-labelledby="policy-holder-heading" className="space-y-4">
                      <div>
                        <h2 id="policy-holder-heading" className="text-lg font-semibold sm:text-xl">
                          Policy holder
                        </h2>
                        <p className="mt-1.5 text-base leading-6 text-[var(--text-muted)]">
                          {isIndividualMultiPolicy
                            ? 'Adult responsible for payment and policy correspondence across all policies on this quote.'
                            : 'Adult responsible for payment and policy correspondence. Contact and address prefill each child.'}
                        </p>
                      </div>
                      {renderHolderCard(
                        isIndividualMultiPolicy
                          ? 'Adult · applies to all policies'
                          : 'Adult · fill this first'
                      )}
                    </section>

                    {/* 2. Child travellers (grouped by policy, no outer box) */}
                    <section aria-labelledby="traveller-info-heading" className="space-y-4 pt-2">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 id="traveller-info-heading" className="text-lg font-semibold sm:text-xl">
                              Traveller information
                            </h2>
                            {!isIndividualMultiPolicy && (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-sub)]">
                                Policy · covers {plural(coveredTotal, 'traveller')} · {policyTotalFormatted}
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-base leading-6 text-[var(--text-muted)]">
                            {isIndividualMultiPolicy
                              ? 'Each child gets their own policy. Enter details as shown on each child’s ID.'
                              : 'Enter details as shown on each child’s ID.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleEditTravellers}
                          className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--primary)] underline underline-offset-4 hover:no-underline dark:text-[#d0e3c8]"
                        >
                          Edit travellers
                        </button>
                      </div>

                      {isIndividualMultiPolicy
                        ? displayCoveredViews.map((tv, idx) => {
                            const rowPremium = planVm.rows.find((r) => r.index === tv.index)?.premium
                            return renderTravellerCard(tv, {
                              label: `Policy ${idx + 1}`,
                              premium:
                                rowPremium !== null && rowPremium !== undefined
                                  ? formatPHP(rowPremium)
                                  : undefined,
                            })
                          })
                        : displayCoveredViews.map((tv) => renderTravellerCard(tv))}
                    </section>
                  </>
                )
              })()}

              {/* ── Desktop: notice above CTA (spec D) ── */}
              <div className="hidden sm:block lg:hidden">
                <ProposalNotice />
              </div>
              <div className="hidden lg:block">
                <ProposalNotice />
              </div>

              {/* ── Desktop action row ── */}
              <div className="hidden sm:flex flex-wrap items-center justify-between gap-4 pt-2">
                <Link
                  href={`/${agentCode}/travel-insurance/plans`}
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)] dark:border-[#707873] dark:text-[var(--text-main)] dark:hover:bg-[var(--subtle)]"
                >
                  <span className="lg:hidden">← Change plan</span>
                  <span className="max-lg:hidden">← Back to plans</span>
                </Link>
                <button
                  type="submit"
                  disabled={submitting || anyScanning}
                  aria-haspopup="dialog"
                  className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3 text-base font-semibold disabled:opacity-50"
                >
                  {submitting ? (
                    <><Loader2 className="size-4 animate-spin" aria-hidden /> Generating…</>
                  ) : anyScanning ? (
                    <><Loader2 className="size-4 animate-spin" aria-hidden /> Scanning ID…</>
                  ) : (
                    'Review application →'
                  )}
                </button>
              </div>

              {/* ── Mobile: Back to plans text link ── */}
              <div className="sm:hidden text-center pt-2">
                <Link
                  href={`/${agentCode}/travel-insurance/plans`}
                  className="inline-flex min-h-11 items-center text-sm text-[var(--primary)] underline underline-offset-4 dark:text-[#d0e3c8]"
                >
                  ← Back to plans
                </Link>
              </div>
            </form>
          </div>

          {/* ── Right: sticky summary rail — desktop only (spec C) ── */}
          <aside
            className="quote-summary-rail travel-applicant-card travel-selected-plan hidden lg:block"
            aria-labelledby="selected-plan-title"
          >
            <PremiumSummary
              plan={plan}
              partyType={travelDetails.partyType}
              travellers={travellerViews}
              travellerAddons={travellerAddons}
              addonNameMap={addonNameMap}
              changePlanHref={`/${agentCode}/travel-insurance/plans`}
              footerSlot={
                <>
                  <ProposalNotice />
                  <p className="mt-4 text-xs leading-5 text-[var(--text-muted)]">
                    Premiums and cover are subject to insurer terms and conditions.
                  </p>
                </>
              }
            />
          </aside>
        </div>
      </div>

      {/* ── Mobile sticky action bar (spec E) ── */}
      <div
        role="region"
        aria-label="Quote action bar"
        className="quote-sticky-bar sm:hidden no-print"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--text-main)]">{formatPHP(basePremiumStr)}</p>
          <button
            type="button"
            onClick={() => setBreakdownOpen(true)}
            className="truncate text-xs font-medium text-[var(--primary)] underline underline-offset-2 dark:text-[#d0e3c8]"
          >
            View breakdown
          </button>
        </div>
        <button
          type="submit"
          form="traveller-form"
          disabled={submitting || anyScanning}
          aria-haspopup="dialog"
          className="btn-primary flex shrink-0 items-center gap-2 px-5 py-3 text-sm font-semibold"
        >
          {submitting ? (
            <><Loader2 className="size-4 animate-spin" aria-hidden /> Generating…</>
          ) : anyScanning ? (
            <><Loader2 className="size-4 animate-spin" aria-hidden /> Scanning ID…</>
          ) : (
            'Review application →'
          )}
        </button>
      </div>

      <PremiumBreakdownModal
        open={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        plan={plan}
        partyType={travelDetails.partyType}
        travellers={travellerViews}
        travellerAddons={travellerAddons}
        addonNameMap={addonNameMap}
        changePlanHref={`/${agentCode}/travel-insurance/plans`}
        footerSlot={<ProposalNotice />}
      />

      <DataSharingDialog open={agreementOpen} onClose={() => setAgreementOpen(false)} />
      <EditTravellersDialog
        open={editTravellersOpen}
        onClose={() => setEditTravellersOpen(false)}
        onConfirm={confirmEditTravellers}
      />
      <ReviewDialog
        open={reviewOpen}
        onClose={() => !submitting && setReviewOpen(false)}
        onSubmit={handleSubmit}
        submitting={submitting}
        error={submitError}
        trip={{
          route,
          dates: formatTripRange(departure, returning),
          duration: formatDays(days),
          travellers: `${plural(counts.adults, 'adult')} · ${plural(counts.children, 'child').replace('childs', 'children')}`,
          tripType: travelDetails.isAnnualMultiTrip ? 'Annual multi-trip' : 'Single trip',
          planType: formatPartyType(travelDetails.partyType),
        }}
        travellers={coveredTravellerViews.map((tv) => travellers[tv.index]).filter((t): t is PersonalInfoFormData => Boolean(t))}
        adults={counts.adults}
        insurer={insurer}
        planName={planName}
        addons={chosenAddonNames}
        travellerViews={coveredTravellerViews}
        policyHolder={isChildOnly ? (activeHolders[0] ?? null) : null}
      />
    </>
  )
}
