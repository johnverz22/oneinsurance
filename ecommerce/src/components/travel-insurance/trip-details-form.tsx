'use client'

import { useState, useRef, useEffect, useMemo, useSyncExternalStore, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { addDays, parseISO } from 'date-fns'
import { ArrowRight, ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react'
import { TripDateRangeField } from '@/components/travel-insurance/trip-date-range-field'
import { TermsAndConditionsModal } from '@/components/travel-insurance/terms-and-conditions-modal'
import { TripSummaryModal } from '@/components/travel-insurance/trip-summary-modal'
import { QuoteCoverPanel } from '@/components/travel-insurance/quote-cover-panel'
import { TravellerTable } from '@/components/travel-insurance/traveller-table'
import { idFilesStore, useFullQuoteResponseStore, useTravelInsuranceStore } from '@/store/travel-insurance-store'
import { TravelCoverageMap } from '@/constants/travel-coverage'
import { getNormalizedTravelCoverages } from '@/utils/travel-coverages-helpers'
import {
  DestinationCombobox,
  DestinationOption,
} from '@/components/travel-insurance/destination-combobox'
import { travelInsuranceSchema } from '@/types/travel-insurance/travel-insurance-request'
import type { AgeGroup, PartyType, TravellerEntry } from '@/types/travel-insurance/travellers'
import { TRAVEL_MULTI_TRAVELLER } from '@/lib/feature-flags'
import { deriveAgeGroup, toLocalIsoDate } from '@/utils/travel/age'
import { validateTravellerAgeGroups } from '@/utils/travel/age-group-check'
import { travelInsuranceSchemaToInitCompareQuote } from '@/utils/mappers/travel-insurance/init-compare-quote'
import {
  createEmptyTraveller,
  ensureLead,
  MAX_TRAVELLERS,
  minTravellers,
  normalizeTravellerOrder,
  reconcilePartyAndCount,
  validateTravellerSet,
} from '@/utils/travel/travellers'
import { cn } from '@/lib/utils'

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

function parseYmd(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return y && m && d ? { y, m: m - 1, d } : null
}

function formatDateRange(dep: string, ret: string) {
  const a = parseYmd(dep)
  const b = parseYmd(ret)
  if (!a || !b) return '—'
  const mon = (x: { m: number }) => MONTHS[x.m]
  if (a.y === b.y && a.m === b.m) {
    return a.d === b.d ? `${mon(a)} ${a.d}, ${a.y}` : `${mon(a)} ${a.d}–${b.d}, ${a.y}`
  }
  if (a.y === b.y) return `${mon(a)} ${a.d} – ${mon(b)} ${b.d}, ${a.y}`
  return `${mon(a)} ${a.d}, ${a.y} – ${mon(b)} ${b.d}, ${b.y}`
}

function tripDaysLabel(dep: string, ret: string) {
  const a = parseYmd(dep)
  const b = parseYmd(ret)
  if (!a || !b) return '—'
  const days = Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 86400000) + 1
  return days < 1 ? '—' : `${days} day${days > 1 ? 's' : ''}`
}

interface TripDetailsFormProps {
  agentCode: string
  onOpenRetrieve?: () => void
  variant?: 'page' | 'modal'
  onSubmitted?: () => void
}

// Error keys → the focusable control for each field (comboboxes carry the id
// on their inner button/input, not the wrapper div).
const ERROR_FIELD_IDS: Record<string, string> = {
  origin: 'trip-from',
  travelDetailList: 'trip-destination',
  returnDestination: 'trip-return-country',
  departureDate: 'trip-date-range',
  returnDate: 'trip-date-range',
  partyType: 'trip-party-type',
  'travellers.count': 'trip-travellers-count',
  'travellers.departure': 'trip-date-range',
  'travellers.adult': 'traveller-dob-0',
  'travellers.lead': 'traveller-dob-0',
  agreedToTerms: 'trip-terms',
}

function focusErrorField(key: string) {
  let targetId = ERROR_FIELD_IDS[key]
  if (!targetId && key.startsWith('travellers.') && key.endsWith('.dateOfBirth')) {
    const idx = Number(key.split('.')[1])
    if (Number.isInteger(idx)) {
      targetId = document.getElementById(`traveller-dob-${idx}`)
        ? `traveller-dob-${idx}`
        : 'trip-birth'
    }
  }
  const el = document.getElementById(targetId ?? '')
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.focus({ preventScroll: true })
}

export function TripDetailsForm(props: TripDetailsFormProps) {
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    if (props.variant === 'modal') return
    const store = useTravelInsuranceStore.getState()
    if (!store.issueQuoteResponse) return
    store.setIssueQuoteResponse(null)
    store.resetForm()
    useFullQuoteResponseStore.getState().resetApiResponse()
    idFilesStore.clear()
    setNonce((n) => n + 1)
  }, [props.variant])
  return <TripDetailsFormInner key={nonce} {...props} />
}

function TripDetailsFormInner({
  agentCode,
  onOpenRetrieve,
  variant = 'page',
  onSubmitted,
}: TripDetailsFormProps) {
  const router = useRouter()
  const {
    travelDetails,
    updateTravelDetails,
    resetAvailForm,
    setInsurancePlans,
    setClientRequest,
    setFormModified,
    resetQuoteRefetchCount,
    setStep,
    highestVisitedStep,
  } = useTravelInsuranceStore()
  const hasSavedTrip = highestVisitedStep > 1 || variant === 'modal'

  // Hydration guard — avoid SSR mismatch for date inputs / persisted state
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const normalizedTravelDetails = useMemo(() => {
    const details = { ...travelDetails }
    if (!hasSavedTrip) {
      details.departureDate = undefined as unknown as Date
      details.returnDate = undefined as unknown as Date
    }
    if (details.departureDate && typeof details.departureDate === 'string') {
      details.departureDate = new Date(details.departureDate)
    }
    if (details.returnDate && typeof details.returnDate === 'string') {
      details.returnDate = new Date(details.returnDate)
    }
    return details
  }, [travelDetails, hasSavedTrip])

  const storedArea = normalizedTravelDetails.travelDetailList?.[0]?.TravelCoverageArea
  const isStoredDomestic = storedArea === 'DOMESTIC'

  // Form states matching mockup
  const [tripType, setTripType] = useState<'single' | 'annual'>(
    normalizedTravelDetails.isAnnualMultiTrip ? 'annual' : 'single'
  )
  const [partyType, setPartyType] = useState<PartyType>(
    TRAVEL_MULTI_TRAVELLER ? normalizedTravelDetails.partyType ?? 'individual' : 'individual'
  )
  const [travellers, setTravellers] = useState<TravellerEntry[]>(() => {
    if (
      TRAVEL_MULTI_TRAVELLER &&
      hasSavedTrip &&
      Array.isArray(normalizedTravelDetails.travellers) &&
      normalizedTravelDetails.travellers.length > 0
    ) {
      return normalizedTravelDetails.travellers
    }
    if (
      hasSavedTrip &&
      Array.isArray(normalizedTravelDetails.travellers) &&
      normalizedTravelDetails.travellers[0]
    ) {
      return [{ ...normalizedTravelDetails.travellers[0], isLead: true }]
    }
    return [{ id: 'lead-1', dateOfBirth: '', isLead: true }]
  })
  const [partyNotice, setPartyNotice] = useState<string>('')
  const [destinationType, setDestinationType] = useState<'international' | 'domestic'>(
    isStoredDomestic ? 'domestic' : 'international'
  )
  const storedReturn = hasSavedTrip && !isStoredDomestic ? normalizedTravelDetails.returnDestination : undefined
  const [countryCodes, setCountryCodes] = useState<string[]>(() => {
    const codes = (normalizedTravelDetails.travelDetailList ?? [])
      .map((d) => d?.TravelCountry)
      .filter((c): c is string => Boolean(c && c.trim()))
    return storedReturn && codes.length > 1 && codes[codes.length - 1] === storedReturn
      ? codes.slice(0, -1)
      : codes
  })
  const [returnsToPH, setReturnsToPH] = useState<boolean>(!storedReturn)
  const [returnCode, setReturnCode] = useState<string>(storedReturn ?? '')
  const [originCode, setOriginCode] = useState<string>(
    normalizedTravelDetails.travelDetailList?.[0]?.PlaceOfOrgin || 'PHILIPPINES'
  )

  const todayStr = useMemo(() => toLocalIsoDate(new Date()), [])
  const yesterdayStr = useMemo(() => toLocalIsoDate(addDays(new Date(), -1)), [])

  const defaultDepartureStr = useMemo(() => {
    if (
      normalizedTravelDetails.departureDate instanceof Date &&
      !isNaN(normalizedTravelDetails.departureDate.getTime())
    ) {
      const dep = toLocalIsoDate(normalizedTravelDetails.departureDate)
      if (dep >= todayStr) return dep
    }
    if (hasSavedTrip) return ''
    return toLocalIsoDate(addDays(new Date(), 7))
  }, [normalizedTravelDetails.departureDate, todayStr, hasSavedTrip])

  const defaultReturnStr = useMemo(() => {
    if (
      defaultDepartureStr &&
      normalizedTravelDetails.returnDate instanceof Date &&
      !isNaN(normalizedTravelDetails.returnDate.getTime())
    ) {
      const ret = toLocalIsoDate(normalizedTravelDetails.returnDate)
      if (ret >= defaultDepartureStr) return ret
    }
    if (!hasSavedTrip && defaultDepartureStr) {
      return toLocalIsoDate(addDays(parseISO(defaultDepartureStr), 7))
    }
    return ''
  }, [normalizedTravelDetails.returnDate, defaultDepartureStr, hasSavedTrip])

  const [departure, setDeparture] = useState<string>(defaultDepartureStr)
  const [singleReturnDate, setReturnDate] = useState<string>(defaultReturnStr)

  // Derive returnDate: for annual trips the TripDateRangeField component handles
  // the auto-set internally, but we also keep a local derived value for validation
  // and payload building.
  const annualReturn = departure
    ? toLocalIsoDate(new Date(new Date(departure).setFullYear(new Date(departure).getFullYear() + 1)))
    : ''
  const returnDate = tripType === 'annual' ? annualReturn : singleReturnDate

  // Unified handler called by TripDateRangeField
  const handleDateRangeChange = ({ departure: dep, returnDate: ret }: { departure: string; returnDate: string }) => {
    if (dep !== departure) handleDepartureChange(dep)
    if (tripType !== 'annual') setReturnDate(ret)
  }

  // Unchecked by default
  const [reviewed, setReviewed] = useState<boolean>(false)
  const [formError, setFormError] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [previewPayload, setPreviewPayload] = useState<Parameters<typeof updateTravelDetails>[0] | null>(null)
  const [tcOpen, setTcOpen] = useState(false)
  const closeTc = useCallback(() => setTcOpen(false), [])

  const destTypeGroupRef = useRef<HTMLDivElement>(null)

  // Build destination options from the same TravelCoverageMap used by ecommerce
  const allDestinationOptions = useMemo<DestinationOption[]>(() => {
    const normalized = getNormalizedTravelCoverages(TravelCoverageMap)
    return normalized.map((opt) => {
      const area =
        Object.keys(TravelCoverageMap).find((a) =>
          TravelCoverageMap[a as keyof typeof TravelCoverageMap].some(
            (c) => c.code === opt.value
          )
        ) || 'WORLD'
      return {
        value: opt.value,
        label: opt.label,
        area,
        flag: opt.flag,
      }
    })
  }, [])

  const fromOptions = useMemo(
    () =>
      allDestinationOptions
        .filter((opt) => opt.area === 'DOMESTIC' || opt.value === 'PHILIPPINES')
        .map((opt) => ({ ...opt, area: 'DOMESTIC' })),
    [allDestinationOptions]
  )

  const destinationOptions = useMemo(() => {
    if (destinationType === 'domestic') {
      return allDestinationOptions.filter((opt) => opt.area === 'DOMESTIC')
    }
    return allDestinationOptions.filter(
      (opt) => opt.area !== 'DOMESTIC' && opt.value !== 'PHILIPPINES'
    )
  }, [allDestinationOptions, destinationType])

  const hasReturnLeg = destinationType === 'international' && !returnsToPH
  const lastDestination = countryCodes[countryCodes.length - 1]
  const returnOptions = useMemo(
    () =>
      allDestinationOptions.filter(
        (opt) => opt.area !== 'DOMESTIC' && opt.value !== 'PHILIPPINES' && opt.value !== lastDestination
      ),
    [allDestinationOptions, lastDestination]
  )
  const destinationLabelOf = (code: string) =>
    allDestinationOptions.find((o) => o.value === code)?.label || code

  // Reconcile lead whenever departure date changes
  const handleDepartureChange = (nextDep: string) => {
    setDeparture(nextDep)
    if (nextDep && singleReturnDate && singleReturnDate < nextDep) {
      setReturnDate('')
    }
    const { travellers: nextTravellers, reassignedToIndex } = ensureLead(travellers, nextDep)
    setTravellers(nextTravellers)
    if (reassignedToIndex !== null) {
      setPartyNotice(`Lead changed to Traveller ${reassignedToIndex + 1}.`)
    }
  }

  const updateCount = (nextCount: number) => {
    setPartyNotice('')
    const rec = reconcilePartyAndCount(partyType, nextCount, 'count')
    setPartyType(rec.partyType)
    if (rec.partyResetToIndividual) {
      setPartyNotice('Party type reset to Individual for 1 traveller.')
    }
    setTravellers((prev) => {
      if (rec.count === prev.length) return prev
      if (rec.count > prev.length) {
        const added = Array.from({ length: rec.count - prev.length }, () =>
          createEmptyTraveller(false)
        )
        return [...prev, ...added]
      }
      const sliced = prev.slice(0, rec.count)
      const { travellers: ensured, reassignedToIndex } = ensureLead(sliced, departure)
      if (reassignedToIndex !== null) {
        setPartyNotice(`Lead changed to Traveller ${reassignedToIndex + 1}.`)
      }
      return ensured
    })
  }

  const handlePartyTypeChange = (nextParty: PartyType) => {
    setPartyNotice('')
    const rec = reconcilePartyAndCount(nextParty, travellers.length, 'party')
    setPartyType(rec.partyType)
    if (rec.count > travellers.length) {
      const added = Array.from({ length: rec.count - travellers.length }, () =>
        createEmptyTraveller(false)
      )
      setTravellers((prev) => [...prev, ...added])
    }
  }

  const handleTravellerDobChange = (index: number, dob: string) => {
    setPartyNotice('')
    setTravellers((prev) => {
      const updated = prev.map((t, i) =>
        i === index
          ? {
              ...t,
              dateOfBirth: dob,
              ageGroup: deriveAgeGroup(dob, departure) ?? t.ageGroup,
            }
          : t
      )
      const { travellers: ensured, reassignedToIndex } = ensureLead(updated, departure)
      if (reassignedToIndex !== null) {
        setPartyNotice(`Lead changed to Traveller ${reassignedToIndex + 1}.`)
      }
      return ensured
    })
  }

  const [ageWarnings, setAgeWarnings] = useState<string[]>([])

  // Step 7: debounced age-group check for single traveller on landing page
  useEffect(() => {
    if (variant === 'modal' || travellers.length !== 1) {
      setAgeWarnings([])
      return
    }
    const dob = travellers[0]?.dateOfBirth
    if (!dob || !departure || !returnDate || countryCodes.length === 0) return

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const allCodes = hasReturnLeg ? [...countryCodes, returnCode] : countryCodes
        const tempPayload = {
          partyType,
          travellers,
          isAnnualMultiTrip: tripType === 'annual',
          departureDate: parseISO(departure),
          returnDate: parseISO(returnDate),
          returnDestination: hasReturnLeg ? returnCode : undefined,
          travelDetailList: allCodes.map((code, idx, arr) => ({
            TravelCoverageArea: resolveCoverageArea(code),
            PlaceOfOrgin: idx === 0 ? originCode : arr[idx - 1],
            TravelCountry: code,
            DisplaySequence: idx + 1,
          })),
          agreedToTerms: reviewed,
        }
        const compareReq = travelInsuranceSchemaToInitCompareQuote(tempPayload, agentCode)
        const outcome = await validateTravellerAgeGroups(compareReq, controller.signal)
        if (!controller.signal.aborted) {
          setAgeWarnings(outcome.warnings)
          if (!outcome.canProceed) {
            setFieldErrors((prev) => ({ ...prev, ...outcome.rowErrors }))
          }
        }
      } catch {
        // AbortError or network — ignored per Step 7
      }
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [
    variant,
    travellers,
    partyType,
    tripType,
    departure,
    returnDate,
    originCode,
    countryCodes,
    hasReturnLeg,
    returnCode,
    reviewed,
    agentCode,
  ])

  const handleLeadChange = (index: number) => {
    setPartyNotice('')
    setTravellers((prev) => prev.map((t, i) => ({ ...t, isLead: i === index })))
  }

  const handleRemoveTraveller = (index: number) => {
    setPartyNotice('')
    const min = minTravellers(partyType)
    if (travellers.length <= min) return
    setTravellers((prev) => {
      const next = prev.filter((_, i) => i !== index)
      const { travellers: ensured, reassignedToIndex } = ensureLead(next, departure)
      if (reassignedToIndex !== null) {
        setPartyNotice(`Lead changed to Traveller ${reassignedToIndex + 1}.`)
      }
      return ensured
    })
  }

  const handleAddTraveller = () => {
    updateCount(travellers.length + 1)
  }

  // Resolve the coverage area from the selected country code
  const resolveCoverageArea = (code: string): string => {
    if (destinationType === 'domestic') return 'DOMESTIC'
    for (const area of ['APAC', 'SCHENGEN', 'WORLD']) {
      const match = TravelCoverageMap[area as keyof typeof TravelCoverageMap]?.find(
        (c) => c.code === code
      )
      if (match) return area
    }
    return 'WORLD'
  }

  const handleTripTypeChange = (type: 'single' | 'annual') => {
    setTripType(type)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    setFieldErrors({})

    const isMultiLanding = variant !== 'modal' && travellers.length >= 2

    const errors: Record<string, string> = {}
    if (!originCode) {
      errors.origin = 'Please select where you are travelling from'
    }
    if (countryCodes.length === 0) {
      errors.travelDetailList = 'Please select at least one destination'
    }
    if (hasReturnLeg && !returnCode) {
      errors.returnDestination = 'Please select a return destination'
    }
    if (!departure) {
      errors.departureDate = 'Please select a departure date'
    } else if (departure < todayStr) {
      errors.departureDate = 'Departure date cannot be in the past'
    }
    if (!returnDate) {
      errors.returnDate = 'Please select a return date'
    } else if (departure && returnDate < departure) {
      errors.returnDate = 'Return date must be on or after departure date'
    }

    if (!isMultiLanding) {
      const travellerErrors = validateTravellerSet(travellers, partyType, departure, todayStr)
      Object.assign(errors, travellerErrors)
    }

    if (!reviewed) {
      errors.agreedToTerms = 'Please confirm your trip details and accept the Terms & Conditions to proceed'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      const firstKey = Object.keys(errors)[0]
      setFormError(errors[firstKey])
      focusErrorField(firstKey)
      return
    }

    const allCountryCodes = hasReturnLeg ? [...countryCodes, returnCode] : countryCodes

    // Multi-traveller on landing page: save trip + partyType + count and go to Step 1 /travellers setup page
    if (isMultiLanding) {
      const tripOnlyPayload: Parameters<typeof updateTravelDetails>[0] = {
        partyType,
        travellers,
        isAnnualMultiTrip: tripType === 'annual',
        departureDate: parseISO(departure),
        returnDate: parseISO(returnDate),
        returnDestination: hasReturnLeg ? returnCode : undefined,
        travelDetailList: allCountryCodes.map((code, idx, arr) => ({
          TravelCoverageArea: resolveCoverageArea(code),
          PlaceOfOrgin: idx === 0 ? originCode : arr[idx - 1],
          TravelCountry: code,
          DisplaySequence: idx + 1,
        })),
        agreedToTerms: reviewed,
      }
      updateTravelDetails(tripOnlyPayload)
      setStep(1)
      router.push(`/${agentCode}/travel-insurance/travellers`)
      return
    }

    const canonicalTravellers = normalizeTravellerOrder(travellers)
    const payload: Parameters<typeof updateTravelDetails>[0] = {
      partyType,
      travellers: canonicalTravellers,
      isAnnualMultiTrip: tripType === 'annual',
      departureDate: parseISO(departure),
      returnDate: parseISO(returnDate),
      returnDestination: hasReturnLeg ? returnCode : undefined,
      travelDetailList: allCountryCodes.map((code, idx, arr) => ({
        TravelCoverageArea: resolveCoverageArea(code),
        PlaceOfOrgin: idx === 0 ? originCode : arr[idx - 1],
        TravelCountry: code,
        DisplaySequence: idx + 1,
      })),
      agreedToTerms: reviewed,
    }

    const result = travelInsuranceSchema.safeParse(payload)
    if (!result.success) {
      const zodErrors: Record<string, string> = {}
      for (const issue of result.error.issues) {
        const key = issue.path.join('.')
        if (!zodErrors[key]) zodErrors[key] = issue.message
      }
      setFieldErrors(zodErrors)
      const firstIssue = result.error.issues[0]
      setFormError(firstIssue?.message || 'Please check the form for errors.')
      setIsSubmitting(false)
      focusErrorField(firstIssue?.path.join('.') ?? '')
      return
    }

    // Step 7: age-group validation before compare
    setIsSubmitting(true)
    const compareReq = travelInsuranceSchemaToInitCompareQuote(result.data, agentCode)
    const ageOutcome = await validateTravellerAgeGroups(compareReq)
    setAgeWarnings(ageOutcome.warnings)
    if (!ageOutcome.canProceed) {
      setIsSubmitting(false)
      setFieldErrors(ageOutcome.rowErrors)
      const firstErr = Object.values(ageOutcome.rowErrors)[0] || ageOutcome.blockingMessage || 'Please check your traveller details.'
      setFormError(firstErr)
      return
    }
    setIsSubmitting(false)

    if (variant === 'modal') {
      commitSearch(payload)
      return
    }
    setPreviewPayload(payload)
  }

  const commitSearch = (payload: Parameters<typeof updateTravelDetails>[0]) => {
    setIsSubmitting(true)
    const prevTravellers = travelDetails.travellers ?? []
    const nextTravellers = payload.travellers ?? []
    const travellersChanged =
      travelDetails.partyType !== payload.partyType ||
      prevTravellers.length !== nextTravellers.length ||
      prevTravellers.some(
        (t, idx) =>
          t.dateOfBirth !== nextTravellers[idx]?.dateOfBirth ||
          t.isLead !== nextTravellers[idx]?.isLead
      )
    if (travellersChanged) {
      resetAvailForm()
    }
    updateTravelDetails(payload)
    setInsurancePlans(null)
    resetQuoteRefetchCount()
    setFormModified(false)
    setClientRequest({
      id: 'pending',
      status: 'fetching',
      errorMessage: undefined,
    })

    setStep(2)
    if (onSubmitted) {
      setIsSubmitting(false)
      onSubmitted()
      return
    }
    router.push(`/${agentCode}/travel-insurance/plans`)
  }

  const formBody = (
    <div
      className={
        variant === 'modal'
          ? 'min-w-0'
          : 'min-w-0 rounded-b-xl bg-white p-5 sm:p-8 dark:bg-[#262828] lg:rounded-r-xl lg:rounded-bl-none'
      }
    >
      {!hydrated ? (
        <div className="space-y-6" aria-busy="true" aria-label="Loading trip details form">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="w-full space-y-2">
              <div className="h-7 w-48 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
              <div className="h-5 w-3/4 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
            </div>
            <div className="h-10 w-40 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="h-20 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
            <div className="h-20 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
            <div className="h-20 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
            <div className="h-20 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
          </div>
          <div className="h-24 animate-pulse rounded bg-[#dfe7df] dark:bg-[#3d4140]" />
        </div>
      ) : (
        <>
          <div>
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-[var(--text-main)] dark:text-[var(--text-main)]">
              Your trip details
            </h3>
            <p className="mt-1 text-base leading-normal text-[var(--text-sub)] dark:text-[var(--text-sub)]">
              Compare plans and rates with a few trip details.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5" aria-label="Travel insurance trip details" noValidate>
            {/* Row 0: Trip type */}
            <div className="max-w-sm">
              {/* Trip Type */}
              <fieldset>
                <legend className="text-sm font-medium text-[var(--text-main)] dark:text-[var(--text-main)]">
                  Trip type
                </legend>
                <div
                  role="radiogroup"
                  aria-label="Trip type"
                  className="mt-1.5 grid grid-cols-2 rounded-lg bg-[#f1f2f0] p-1 dark:bg-[#171919]"
                  onKeyDown={(e) => {
                    const radios = ['single', 'annual'] as const
                    const idx = radios.indexOf(tripType)
                    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                      e.preventDefault()
                      handleTripTypeChange(radios[(idx + 1) % radios.length])
                    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                      e.preventDefault()
                      handleTripTypeChange(radios[(idx + radios.length - 1) % radios.length])
                    }
                  }}
                >
                  {(
                    [
                      { value: 'single', label: 'Single trip', ariaLabel: 'Single trip' },
                      { value: 'annual', label: 'Annual', ariaLabel: 'Annual multi-trip' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={tripType === opt.value}
                      aria-label={opt.ariaLabel}
                      tabIndex={tripType === opt.value ? 0 : -1}
                      onClick={() => handleTripTypeChange(opt.value)}
                      className={cn(
                        'min-h-11 rounded-md px-2 py-2 text-sm font-semibold transition whitespace-nowrap text-center',
                        tripType === opt.value
                          ? 'bg-[#006838] text-white shadow-xs'
                          : 'text-[var(--text-sub)] hover:text-[#006838] dark:text-[var(--text-sub)] dark:hover:text-white'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            {/*
              ── Row 1: Travelling from · Destination · [Return destination] ──
              flex-wrap so it stacks on mobile.
              "Travelling from" is fixed-width; Destination stretches; Return
              destination appends inline only when returnsToPH is unchecked.
              All three use a min-h label row so the combobox inputs align.
            */}
            <div className="mt-5 flex flex-wrap items-start gap-4 sm:gap-5">

              {/* Travelling from — fixed width */}
              <div className="w-full min-w-0 sm:w-52 sm:flex-none" id="travelling-from">
                {/* min-h matches destination's legend+radio row so inputs line up */}
                <div className="flex min-h-[1.625rem] items-center">
                  <label
                    htmlFor="trip-from"
                    className="text-sm font-medium text-[var(--text-main)]"
                  >
                    Travelling from <span aria-hidden className="text-red-600">*</span>
                  </label>
                </div>
                <div className="mt-2">
                  <DestinationCombobox
                    id="trip-from"
                    mode="domestic"
                    options={fromOptions}
                    value={originCode}
                    onValueChange={setOriginCode}
                    placeholder="Select origin"
                    label="Travelling from"
                    required
                    error={Boolean(fieldErrors.origin)}
                    describedBy={fieldErrors.origin ? 'travelling-from-error' : undefined}
                    allowClear={false}
                  />
                </div>
                {fieldErrors.origin && (
                  <p id="travelling-from-error" className="mt-1.5 text-xs text-red-600 dark:text-red-400" role="alert">
                    {fieldErrors.origin}
                  </p>
                )}
              </div>

              {/* Destination — flexible, stretches to fill remaining space */}
              <fieldset className="min-w-0 flex-1 basis-48" id="destination-field">
                <div className="flex min-h-[1.625rem] flex-wrap items-center justify-between gap-2 text-sm">
                  <legend className="font-medium text-[var(--text-main)]">
                    Destination <span aria-hidden className="text-red-600">*</span>
                  </legend>

                  {/* SM: compact pill toggle */}
                  <div
                    ref={destTypeGroupRef}
                    role="radiogroup"
                    aria-label="Destination region"
                    className="inline-flex rounded-lg bg-[#f1f2f0] p-0.5 dark:bg-[#171919] md:hidden"
                    onKeyDown={(e) => {
                      const opts = ['international', 'domestic'] as const
                      const idx = opts.indexOf(destinationType)
                      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setDestinationType(opts[(idx + 1) % opts.length]); setCountryCodes([]) }
                      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setDestinationType(opts[(idx + opts.length - 1) % opts.length]); setCountryCodes([]) }
                    }}
                  >
                    {(['international', 'domestic'] as const).map((opt) => (
                      <button key={opt} type="button" role="radio" aria-checked={destinationType === opt} tabIndex={destinationType === opt ? 0 : -1}
                        onClick={() => { setDestinationType(opt); setCountryCodes([]) }}
                        className={cn('min-h-7 rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition',
                          destinationType === opt ? 'bg-[#006838] text-white shadow-xs' : 'text-[var(--text-sub)] hover:text-[#006838] dark:text-[var(--text-sub)] dark:hover:text-white'
                        )}
                      >
                        {opt === 'international' ? 'International' : 'Domestic'}
                      </button>
                    ))}
                  </div>

                  {/* MD+: radio inputs inline */}
                  <div
                    role="radiogroup"
                    aria-label="Destination region"
                    className="hidden items-center gap-4 md:flex"
                    onKeyDown={(e) => {
                      const opts = ['international', 'domestic'] as const
                      const idx = opts.indexOf(destinationType)
                      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setDestinationType(opts[(idx + 1) % opts.length]); setCountryCodes([]) }
                      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setDestinationType(opts[(idx + opts.length - 1) % opts.length]); setCountryCodes([]) }
                    }}
                  >
                    {(['international', 'domestic'] as const).map((opt) => {
                      const isChecked = destinationType === opt
                      return (
                        <label key={opt} className="flex cursor-pointer items-center gap-1.5 text-sm">
                          <input type="radio" name="destination_type_lg" value={opt} checked={isChecked} tabIndex={isChecked ? 0 : -1}
                            onChange={() => { setDestinationType(opt); setCountryCodes([]) }}
                            className="relative size-4 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-[#c7d4c9] bg-white transition checked:border-[#006838] checked:bg-[#006838] checked:[background-image:radial-gradient(circle,#fff_30%,transparent_31%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] dark:border-[#565c58] dark:bg-[#1c1e1e] dark:checked:border-[#559e45] dark:checked:bg-[#559e45]"
                          />
                          <span className={cn('font-medium capitalize', isChecked ? 'text-[#006838] dark:text-[#d0e3c8]' : 'text-[var(--text-sub)]')}>
                            {opt === 'international' ? 'International' : 'Domestic'}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-2">
                  <DestinationCombobox
                    id="trip-destination"
                    mode={destinationType}
                    options={destinationOptions}
                    multiple
                    values={countryCodes}
                    onValuesChange={setCountryCodes}
                    placeholder={destinationType === 'domestic' ? 'Select destination in Philippines' : 'Select countries'}
                    label="Destination"
                    required
                    error={Boolean(fieldErrors.travelDetailList)}
                    describedBy={fieldErrors.travelDetailList ? 'destination-error' : undefined}
                    showChips={true}
                    returnToPH={destinationType === 'international' ? returnsToPH : undefined}
                    onReturnToPHChange={destinationType === 'international' ? (checked) => { setReturnsToPH(checked); if (checked) setReturnCode('') } : undefined}
                  />
                </div>
                {fieldErrors.travelDetailList && (
                  <p id="destination-error" className="mt-1.5 text-xs text-red-600 dark:text-red-400" role="alert">
                    {fieldErrors.travelDetailList}
                  </p>
                )}
              </fieldset>

              {/* Return destination — appended inline when returnsToPH is off */}
              {hasReturnLeg && (
                <div className="w-full min-w-0 sm:w-52 sm:flex-none">
                  {/* Same min-h as the other label rows so the input aligns */}
                  <div className="flex min-h-[1.625rem] items-center">
                    <label
                      htmlFor="trip-return-country"
                      className="text-sm font-medium text-[var(--text-main)]"
                    >
                      Return to <span aria-hidden className="text-red-600">*</span>
                    </label>
                  </div>
                  <div className="mt-2">
                    <DestinationCombobox
                      id="trip-return-country"
                      mode="international"
                      options={returnOptions}
                      value={returnCode === lastDestination ? '' : returnCode}
                      onValueChange={setReturnCode}
                      placeholder="Select country"
                      label="Return destination"
                      required
                      error={Boolean(fieldErrors.returnDestination)}
                      describedBy={fieldErrors.returnDestination ? 'return-destination-error' : undefined}
                      allowClear={false}
                    />
                  </div>
                  {fieldErrors.returnDestination && (
                    <p id="return-destination-error" className="mt-1.5 text-xs text-red-600 dark:text-red-400" role="alert">
                      {fieldErrors.returnDestination}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/*
              ── Row 2: Date range · Travelers · [Traveler DOB | Party type] ──
              Date range: wider fixed width. Travelers: plain number on lg+, stepper on mobile.
              Third slot: DOB when 1 traveler, party type when >1.
            */}
            <div className="mt-5 flex flex-wrap items-start gap-4 sm:gap-5">

              {/* Date range — wider fixed width */}
              <div className="w-full min-w-0 sm:w-96 sm:flex-none">
                <label className="block text-sm font-medium text-[var(--text-main)]">
                  {tripType === 'annual' ? 'First departure & return' : 'Departure & return'}{' '}
                  <span aria-hidden className="text-red-600">*</span>
                </label>
                <TripDateRangeField
                  id="trip-date-range"
                  value={{ departure, returnDate: singleReturnDate }}
                  onChange={handleDateRangeChange}
                  minDate={todayStr}
                  annual={tripType === 'annual'}
                  departureError={fieldErrors.departureDate}
                  returnError={fieldErrors.returnDate}
                />
              </div>

              {/* Travelers — stepper on mobile/tablet, plain number input on lg+ */}
              <div className="flex-none">
                <label
                  htmlFor="trip-travellers-count"
                  className="block text-sm font-medium text-[var(--text-main)]"
                >
                  Travelers
                </label>
                {/* Mobile/tablet: stepper with − + buttons */}
                <div className="mt-2 flex items-center gap-2 lg:hidden">
                  <button
                    type="button"
                    onClick={() => updateCount(travellers.length - 1)}
                    disabled={travellers.length <= 1}
                    aria-label="Decrease travelers"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-[var(--field-border)] bg-[var(--card)] text-[var(--text-main)] hover:bg-[var(--subtle)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="size-4" aria-hidden="true" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={MAX_TRAVELLERS}
                    value={travellers.length}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      if (Number.isFinite(val) && val >= 1) updateCount(val)
                    }}
                    aria-label="Number of travelers"
                    aria-hidden="true"
                    tabIndex={-1}
                    className="ui-form-field ui-number-field block h-11 w-16 text-center text-base font-medium sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => updateCount(travellers.length + 1)}
                    disabled={travellers.length >= MAX_TRAVELLERS}
                    aria-label="Increase travelers"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-[var(--field-border)] bg-[var(--card)] text-[var(--text-main)] hover:bg-[var(--subtle)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {/* Desktop: number input with custom chevron stepper */}
                <div className="relative mt-2 hidden lg:block">
                  <input
                    id="trip-travellers-count"
                    type="number"
                    min={1}
                    max={MAX_TRAVELLERS}
                    value={travellers.length}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      if (Number.isFinite(val) && val >= 1) updateCount(val)
                    }}
                    aria-label="Number of travelers"
                    className="ui-form-field ui-number-field block h-11 w-28 pr-10 text-center text-base font-medium sm:text-sm"
                  />
                  <div className="absolute inset-y-0 right-0 flex w-8 flex-col overflow-hidden rounded-r-md border border-[var(--field-border)] bg-[var(--card)]">
                    <button
                      type="button"
                      onClick={() => updateCount(travellers.length + 1)}
                      disabled={travellers.length >= MAX_TRAVELLERS}
                      aria-label="Increase travelers"
                      className="flex flex-1 items-center justify-center text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronUp className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCount(travellers.length - 1)}
                      disabled={travellers.length <= 1}
                      aria-label="Decrease travelers"
                      className="flex flex-1 items-center justify-center border-t border-[var(--field-border)] text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronDown className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {fieldErrors['travellers.count'] && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {fieldErrors['travellers.count']}
                  </p>
                )}
              </div>

              {/* Third slot: traveler DOB (1 traveler) OR party type (>1) */}
              {travellers.length === 1 ? (
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="trip-birth"
                    className="block text-sm font-medium text-[var(--text-main)]"
                  >
                    Birth date <span aria-hidden className="text-red-600">*</span>
                  </label>
                  <input
                    id="trip-birth"
                    name="date_of_birth"
                    type="date"
                    value={travellers[0]?.dateOfBirth ?? ''}
                    max={yesterdayStr}
                    required
                    aria-invalid={Boolean(fieldErrors['travellers.0.dateOfBirth'])}
                    aria-describedby={fieldErrors['travellers.0.dateOfBirth'] ? 'trip-birth-error' : undefined}
                    onChange={(e) => handleTravellerDobChange(0, e.target.value)}
                    className={cn(
                      'ui-form-field mt-2 block h-11 w-full text-base sm:text-sm',
                      fieldErrors['travellers.0.dateOfBirth'] && 'border-red-600 outline-red-600'
                    )}
                  />
                  <div className="mt-1 min-h-[1.25rem]">
                    {fieldErrors['travellers.0.dateOfBirth'] && (
                      <p id="trip-birth-error" className="text-xs text-red-600 dark:text-red-400" role="alert">
                        {fieldErrors['travellers.0.dateOfBirth']}
                      </p>
                    )}
                  </div>
                  {ageWarnings.length > 0 && (
                    <div role="status" className="mt-2 rounded-md border border-[var(--warn-border)] bg-[var(--warn-surface)] px-3 py-2 text-xs text-[var(--warn-text)]">
                      {ageWarnings.map((w) => <p key={w}>{w}</p>)}
                    </div>
                  )}
                </div>
              ) : TRAVEL_MULTI_TRAVELLER ? (
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="trip-party-type"
                    className="block text-sm font-medium text-[var(--text-main)]"
                  >
                    Party type
                  </label>
                  <select
                    id="trip-party-type"
                    value={partyType}
                    onChange={(e) => handlePartyTypeChange(e.target.value as PartyType)}
                    className="ui-form-field mt-2 block h-11 w-full text-base sm:text-sm"
                  >
                    <option value="individual">Individual</option>
                    <option value="family">Family</option>
                    <option value="group">Group</option>
                  </select>
                </div>
              ) : null}
            </div>

            {partyNotice && (
              <p role="status" aria-live="polite" className="mt-3 rounded-md border border-[#dfe7df] bg-[var(--subtle)] px-3 py-2 text-xs font-medium text-[var(--text-main)] dark:border-[#3d4140]">
                {partyNotice}
              </p>
            )}

            {/* Multi-traveler table (modal variant only) */}
            {travellers.length > 1 && variant === 'modal' && (
              <div className="mt-4">
                <TravellerTable
                  travellers={travellers}
                  partyType={partyType}
                  departureIso={departure}
                  yesterdayIso={yesterdayStr}
                  fieldErrors={fieldErrors}
                  onChangeDob={handleTravellerDobChange}
                  onChangeLead={handleLeadChange}
                  onAdd={handleAddTraveller}
                  onRemove={handleRemoveTraveller}
                />
              </div>
            )}



            {/* Checkbox & Submit */}
            <div className="mt-6 border-t border-[#dfe7df] pt-5 dark:border-[#3d4140]">
              <label
                className={cn(
                  'flex items-start gap-3 text-sm leading-snug cursor-pointer',
                  fieldErrors.agreedToTerms && 'text-red-600'
                )}
              >
                <input
                  id="trip-terms"
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                  required
                  aria-invalid={Boolean(fieldErrors.agreedToTerms)}
                  aria-describedby={fieldErrors.agreedToTerms ? 'trip-terms-error' : undefined}
                  className="mt-0.5 size-5 shrink-0 rounded border-[#c7d4c9] accent-[#006838] focus:ring-[#006838]"
                />
                <span className="text-[var(--text-main)] dark:text-[var(--text-main)]">
                  I agree to the{' '}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setTcOpen(true) }}
                    className="font-semibold underline underline-offset-2 text-[#006838] hover:text-[#00552e] dark:text-[#d0e3c8] dark:hover:text-white"
                  >
                    Terms &amp; Conditions
                  </button>{' '}
                  and confirm the trip details are correct.{' '}
                  <span aria-hidden className="text-red-600">*</span>
                </span>
              </label>
              {fieldErrors.agreedToTerms && (
                <p id="trip-terms-error" className="mt-1.5 text-xs text-red-600 dark:text-red-400" role="alert">
                  {fieldErrors.agreedToTerms}
                </p>
              )}

              {/* Form Error Banner — hidden when the error is already shown inline (e.g. agreedToTerms) */}
              {formError && formError !== fieldErrors.agreedToTerms && (
                <p
                  role="alert"
                  tabIndex={-1}
                  className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {formError}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                {variant !== 'modal' ? (
                  <p className="text-sm text-[var(--text-sub)]">
                    Already started?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenRetrieve) onOpenRetrieve()
                        else {
                          const m = document.getElementById('retrieve-modal') as HTMLDialogElement | null
                          m?.showModal()
                        }
                      }}
                      className="font-semibold text-[#006838] underline underline-offset-4 hover:text-[#00552e] dark:text-[#d0e3c8] dark:hover:text-white"
                    >
                      Retrieve a proposal or policy
                    </button>
                  </p>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary w-full sm:w-auto px-8 py-2.5 text-base font-semibold disabled:opacity-50"
                >
                  <span>
                    {isSubmitting
                      ? 'Searching plans...'
                      : variant === 'modal'
                      ? 'Update search'
                      : travellers.length >= 2
                      ? 'Set up travellers'
                      : 'Find plans'}
                  </span>
                  {variant !== 'modal' && <ArrowRight className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
          </form>
        </>
      )}
    </div>
  )

  if (variant === 'modal') return (
    <>
      {formBody}
      <TermsAndConditionsModal open={tcOpen} onClose={closeTc} />
    </>
  )

  return (
    <>
      <section
        id="trip-search"
        aria-label="Get a travel insurance quote"
        className="scroll-mt-20 bg-[#006838] px-5 py-8 sm:px-8 sm:py-12 lg:py-16"
      >
        <div className="mx-auto flex max-w-7xl flex-col overflow-hidden rounded-xl bg-[var(--card)] shadow-xl lg:flex-row">
          <QuoteCoverPanel />
          <div className="min-w-0 flex-1">{formBody}</div>
        </div>
      </section>
      <TermsAndConditionsModal open={tcOpen} onClose={closeTc} />
      <TripSummaryModal
        open={previewPayload !== null}
        onClose={() => setPreviewPayload(null)}
        onContinue={() => previewPayload && commitSearch(previewPayload)}
        isSubmitting={isSubmitting}
        stops={[
          { kind: 'Travelling from', name: destinationLabelOf(originCode) },
          ...countryCodes.map((c, i) => ({
            kind: countryCodes.length > 1 ? `Destination ${i + 1}` : 'Destination',
            name: destinationLabelOf(c),
          })),
          { kind: 'Return to', name: hasReturnLeg ? destinationLabelOf(returnCode) : 'Philippines' },
        ]}
        dates={formatDateRange(departure, returnDate)}
        days={tripDaysLabel(departure, returnDate)}
        rows={[
          { label: 'Travellers', value: String(travellers.length) },
          {
            label: 'Party type',
            value:
              partyType === 'individual'
                ? 'Individual'
                : partyType === 'family'
                ? 'Family'
                : 'Group',
          },
          { label: 'Trip type', value: tripType === 'annual' ? 'Annual multi-trip' : 'Single trip' },
        ]}
      />
    </>
  )
}
