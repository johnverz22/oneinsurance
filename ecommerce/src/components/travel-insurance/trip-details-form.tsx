'use client'

import { useState, useRef, useEffect, useMemo, useSyncExternalStore, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { addDays, format, parseISO, subYears } from 'date-fns'
import { ArrowRight, Info, Minus, Plus } from 'lucide-react'
import { TripDateRangeField } from '@/components/travel-insurance/trip-date-range-field'
import { BirthDateField } from '@/components/travel-insurance/birth-date-field'
import { TermsAndConditionsModal } from '@/components/travel-insurance/terms-and-conditions-modal'
import { TripSummaryModal } from '@/components/travel-insurance/trip-summary-modal'
import { ScrollableModal, ModalFooter, outlineBtn, primaryBtn } from '@/components/ui/scrollable-modal'
import { QuoteCoverPanel } from '@/components/travel-insurance/quote-cover-panel'
import { TravellerList } from '@/components/travel-insurance/traveller-list'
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
import { ageOn, deriveAgeGroup, toLocalIsoDate } from '@/utils/travel/age'
import { validateTravellerAgeGroups } from '@/utils/travel/age-group-check'
import { travelInsuranceSchemaToInitCompareQuote } from '@/utils/mappers/travel-insurance/init-compare-quote'
import {
  createEmptyTraveller,
  ensureDisplayIndices,
  ensureLead,
  MAX_TRAVELLERS,
  minTravellers,
  nextDisplayIndex,
  normalizeTravellerOrder,
  reconcilePartyAndCount,
  sortByDisplayIndex,
  validateTravellerSet,
} from '@/utils/travel/travellers'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// AgeWarningPanel — structured display for per-traveller insurable age alerts
// ---------------------------------------------------------------------------

/**
 * Parses a warning string of the form:
 *   "Traveller N is not insurable: <detail>"
 *
 * Returns { label, detail } for structured rendering, or null to fall back
 * to plain text.
 */
function parseAgeWarning(msg: string): { label: string; detail: string } | null {
  // "Traveller N is not insurable: <detail>"
  const notInsurableMatch = msg.match(/^(Traveller\s+\d+\s+is not insurable):\s*(.+)$/i)
  if (notInsurableMatch) {
    return { label: notInsurableMatch[1], detail: notInsurableMatch[2].replace(/\.$/, '') }
  }

  return null
}

function AgeWarningPanel({ warnings }: { warnings: string[] }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-3 tt-mount rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)]"
    >
      <ul className="divide-y divide-[var(--warn-border)]">
        {warnings.map((w) => {
          const parsed = parseAgeWarning(w)
          if (!parsed) {
            return (
              <li key={w} className="px-4 py-3 text-xs text-[var(--warn-text)]">
                {w}
              </li>
            )
          }
          return (
            <li key={w} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--warn-text)]">{parsed.label}</p>
                <p className="mt-0.5 text-xs leading-5 text-[var(--warn-text)] opacity-80">{parsed.detail}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------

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
  /** Modal variant only: drives the ScrollableModal open state. */
  modalOpen?: boolean
  /** Modal variant only: closes the ScrollableModal (Cancel / X / Esc). */
  onModalClose?: () => void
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
  modalOpen = false,
  onModalClose,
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
      return sortByDisplayIndex(ensureDisplayIndices(normalizedTravelDetails.travellers))
    }
    if (
      hasSavedTrip &&
      Array.isArray(normalizedTravelDetails.travellers) &&
      normalizedTravelDetails.travellers[0]
    ) {
      return [
        {
          ...normalizedTravelDetails.travellers[0],
          isLead: true,
          displayIndex: normalizedTravelDetails.travellers[0].displayIndex ?? 1,
        },
      ]
    }
    return [{ id: 'lead-1', dateOfBirth: '', isLead: true, displayIndex: 1 }]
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

  // Reconcile principal whenever departure date changes
  const handleDepartureChange = (nextDep: string) => {
    setDeparture(nextDep)
    if (nextDep && singleReturnDate && singleReturnDate < nextDep) {
      setReturnDate('')
    }
    const { travellers: nextTravellers, reassignedToIndex } = ensureLead(travellers, nextDep)
    setTravellers(nextTravellers)
    if (reassignedToIndex !== null) {
      setPartyNotice(`Principal changed to Traveller ${reassignedToIndex + 1}.`)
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
        const startIdx = nextDisplayIndex(prev)
        const added = Array.from({ length: rec.count - prev.length }, (_, i) =>
          createEmptyTraveller(false, startIdx + i)
        )
        return [...prev, ...added]
      }
      const sliced = prev.slice(0, rec.count)
      const { travellers: ensured, reassignedToIndex } = ensureLead(sliced, departure)
      if (reassignedToIndex !== null) {
        setPartyNotice(
          `Principal changed to Traveller ${ensured[reassignedToIndex]?.displayIndex ?? reassignedToIndex + 1}.`
        )
      }
      return ensured
    })
  }

  const handlePartyTypeChange = (nextParty: PartyType) => {
    setPartyNotice('')
    const rec = reconcilePartyAndCount(nextParty, travellers.length, 'party')
    setPartyType(rec.partyType)
    if (rec.count > travellers.length) {
      const startIdx = nextDisplayIndex(travellers)
      const added = Array.from({ length: rec.count - travellers.length }, (_, i) =>
        createEmptyTraveller(false, startIdx + i)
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
        setPartyNotice(`Principal changed to Traveller ${reassignedToIndex + 1}.`)
      }
      return ensured
    })
  }

  const [ageWarnings, setAgeWarnings] = useState<string[]>([])
  // Backend age check result. null = not checked (yet), so the client age band is used meanwhile.
  const [viewOnlyRows, setViewOnlyRows] = useState<number[] | null>(null)

  // Step 7: debounced age-group check for all travellers (landing page and modify-search modal)
  useEffect(() => {
    // Stale results must not label the wrong row while the next check is pending
    setViewOnlyRows(null)
    // Wait until every traveller has a DOB and the core trip fields are set
    const allDobsFilled = travellers.every((t) => Boolean(t.dateOfBirth))
    if (!allDobsFilled || !departure || !returnDate || countryCodes.length === 0) {
      setAgeWarnings([])
      return
    }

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
          setViewOnlyRows(outcome.checked ? (outcome.viewOnlyRows ?? []) : null)
          if (!outcome.canProceed) {
            setFieldErrors((prev) => ({ ...prev, ...outcome.rowErrors }))
          } else {
            // Re-check passed — clear any stale age-group errors from a previous failed check
            setFieldErrors((prev) => {
              const next = { ...prev }
              for (const k of Object.keys(next)) {
                if (k.endsWith('.ageGroup')) delete next[k]
              }
              return next
            })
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

  // Backend rows follow the request order (principal first); map them back to the on-screen rows.
  const viewOnlyIds = useMemo(() => {
    if (viewOnlyRows === null) {
      // Not checked yet (or the check was skipped): fall back to the insured age band
      return new Set(
        travellers
          .filter((t) => {
            const age = ageOn(t.dateOfBirth, departure)
            return age !== null && (age < 1 || age > 75)
          })
          .map((t) => t.id)
      )
    }
    const requestOrder = normalizeTravellerOrder(travellers)
    return new Set(
      viewOnlyRows.map((i) => requestOrder[i]?.id).filter((id): id is string => Boolean(id))
    )
  }, [viewOnlyRows, travellers, departure])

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
        setPartyNotice(
          `Principal changed to Traveller ${ensured[reassignedToIndex]?.displayIndex ?? reassignedToIndex + 1}.`
        )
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

    const errors: Record<string, string> = {}
    if (!originCode) {
      errors.origin = 'Please select where you are traveling from'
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

    // Always validate traveller set — DOBs are now entered inline for all variants.
    const travellerErrors = validateTravellerSet(travellers, partyType, departure, todayStr)
    Object.assign(errors, travellerErrors)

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
    setViewOnlyRows(ageOutcome.checked ? (ageOutcome.viewOnlyRows ?? []) : null)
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
          : 'min-w-0 flex flex-col rounded-b-xl bg-white p-5 sm:p-8 dark:bg-[#262828] lg:rounded-r-xl lg:rounded-bl-none'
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-[var(--text-main)] dark:text-[var(--text-main)]">
                Your trip details
              </h3>
              <p className="mt-1 text-base leading-normal text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                Compare plans and rates with a few trip details.
              </p>
            </div>

            {/* Trip type toggle — compact pill, inline with the heading */}
            <div
              role="radiogroup"
              aria-label="Trip type"
              className="ml-auto inline-flex shrink-0 rounded-lg bg-[#f1f2f0] p-0.5 dark:bg-[#171919]"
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
                  { value: 'annual', label: 'Annual trip', ariaLabel: 'Annual multi-trip' },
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
                    'min-h-7 rounded-md px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap',
                    tripType === opt.value
                      ? 'bg-[#006838] text-white shadow-xs'
                      : 'text-[var(--text-sub)] hover:text-[#006838] dark:text-[var(--text-sub)] dark:hover:text-white'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            id={variant === 'modal' ? 'trip-details-modal-form' : undefined}
            className="mt-4 flex flex-1 flex-col sm:mt-5"
            aria-label="Travel insurance trip details"
            noValidate
          >
            {/*
              ── Row 1: Travelling from · Destination · [Return destination] ──
              flex-wrap so it stacks on mobile.
              "Travelling from" is fixed-width; Destination stretches; Return
              destination appends inline only when returnsToPH is unchecked.
              All three use a min-h label row so the combobox inputs align.
            */}
            <div className="mt-0 flex flex-wrap items-start gap-4 sm:mt-5 sm:gap-5">

              {/* Travelling from — fixed width */}
              <div className="w-full min-w-0 sm:w-52 sm:flex-none" id="travelling-from">
                {/* min-h matches destination's legend+radio row so inputs line up */}
                <div className="flex min-h-[1.625rem] items-center">
                  <label
                    htmlFor="trip-from"
                    className="text-sm font-medium text-[var(--text-main)]"
                  >
                    Traveling from <span aria-hidden className="text-red-600">*</span>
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
                    label="Traveling from"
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
              ── Row 2: Date range · Travellers · [Traveller DOB | Party type] ──
              Date range: wider fixed width. Travellers: plain number on lg+, stepper on mobile.
              Third slot: DOB when 1 traveller, party type when >1.
            */}
            <div className="mt-5 flex flex-wrap items-start gap-4 sm:gap-5">

              {/* Date range — sized to fit both dates + badge */}
              <div className="w-full min-w-0 lg:w-96 lg:flex-none">
                <TripDateRangeField
                  id="trip-date-range"
                  label={
                    <>
                      {tripType === 'annual' ? 'First departure & return' : 'Departure & return'}{' '}
                      <span aria-hidden className="text-red-600">*</span>
                    </>
                  }
                  value={{ departure, returnDate: singleReturnDate }}
                  onChange={handleDateRangeChange}
                  minDate={todayStr}
                  annual={tripType === 'annual'}
                  departureError={fieldErrors.departureDate}
                  returnError={fieldErrors.returnDate}
                />
              </div>

              {/* Travellers — unified slim stepper across all breakpoints */}
              <div className="flex-none">
                <label
                  htmlFor="trip-travellers-count"
                  className="block text-sm font-medium text-[var(--text-main)]"
                >
                  Travellers
                </label>
                <div className="mt-2 flex items-center rounded-md border border-[var(--field-border)] bg-[var(--card)] overflow-hidden h-11">
                  <button
                    type="button"
                    onClick={() => updateCount(travellers.length - 1)}
                    disabled={travellers.length <= 1}
                    aria-label="Decrease travellers"
                    className="flex h-full w-8 shrink-0 items-center justify-center border-r border-[var(--field-border)] text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40 transition"
                  >
                    <Minus className="size-3.5" aria-hidden="true" />
                  </button>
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
                    aria-label="Number of travellers"
                    className="ui-form-field ui-number-field h-full w-10 border-0 rounded-none bg-transparent text-center text-sm font-medium focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    onClick={() => updateCount(travellers.length + 1)}
                    disabled={travellers.length >= MAX_TRAVELLERS}
                    aria-label="Increase travellers"
                    className="flex h-full w-8 shrink-0 items-center justify-center border-l border-[var(--field-border)] text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40 transition"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                {fieldErrors['travellers.count'] && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {fieldErrors['travellers.count']}
                  </p>
                )}
              </div>

              {/* Third slot: traveller DOB (1 traveller) OR party type (>1) */}
              {travellers.length === 1 ? (
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="trip-birth"
                    className="block text-sm font-medium text-[var(--text-main)]"
                  >
                    Birth date <span aria-hidden className="text-red-600">*</span>
                  </label>
                  <BirthDateField
                    id="trip-birth"
                    value={travellers[0]?.dateOfBirth ?? ''}
                    onChange={(iso) => handleTravellerDobChange(0, iso)}
                    error={Boolean(fieldErrors['travellers.0.dateOfBirth'])}
                    describedBy={fieldErrors['travellers.0.dateOfBirth'] ? 'trip-birth-error' : undefined}
                    required
                    maxDate={
                      departure
                        ? format(subYears(parseISO(departure), 1), 'yyyy-MM-dd')
                        : format(subYears(new Date(), 1), 'yyyy-MM-dd')
                    }
                  />
                  {fieldErrors['travellers.0.dateOfBirth'] ? (
                    <p id="trip-birth-error" className="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">
                      {fieldErrors['travellers.0.dateOfBirth']}
                    </p>
                  ) : travellers[0] && viewOnlyIds.has(travellers[0].id) ? (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--warn-text)]">
                      <Info className="size-3.5 shrink-0" aria-hidden="true" />
                      Some plans may be view only
                    </p>
                  ) : null}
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

            {/* Traveller birth dates — continues the trip fields above (landing page and modal) */}
            {travellers.length > 1 && (
              <TravellerList
                travellers={travellers}
                partyType={partyType}
                departureIso={departure}
                fieldErrors={fieldErrors}
                viewOnlyIds={viewOnlyIds}
                onChangeDob={handleTravellerDobChange}
                onChangeLead={handleLeadChange}
                onAdd={handleAddTraveller}
                onRemove={handleRemoveTraveller}
              />
            )}

            {/* Age warnings — rendered below the traveller list */}
            {ageWarnings.length > 0 && (
              <AgeWarningPanel warnings={ageWarnings} />
            )}



            {/* Checkbox & Submit — pinned to bottom of card */}
            <div className="mt-auto pt-10">
              {/* Error banner */}
              {formError && formError !== fieldErrors.agreedToTerms && (
                <p
                  role="alert"
                  tabIndex={-1}
                  className="mb-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-col gap-4">
                {/* Row 1: I agree checkbox */}
                <div>
                  <label
                    className={cn(
                      'flex items-start gap-2.5 text-sm leading-snug cursor-pointer sm:items-center',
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
                      className="mt-0.5 size-4 shrink-0 rounded border-[#c7d4c9] accent-[#006838] focus:ring-[#006838] sm:mt-0"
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
                    <p id="trip-terms-error" className="pl-6 text-xs text-red-600 dark:text-red-400 mt-1" role="alert">
                      {fieldErrors.agreedToTerms}
                    </p>
                  )}
                </div>

                {/* Row 2: Already started? + Find plans button */}
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  {variant !== 'modal' && (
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
                  )}
                  {/* Modal variant submits via the static modal footer button
                      (form="trip-details-modal-form"), not this inline one. */}
                  {variant !== 'modal' && (
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn-primary shrink-0 w-full sm:w-auto px-8 py-2.5 text-base font-semibold disabled:opacity-50"
                    >
                      <span>
                        {isSubmitting ? 'Searching plans...' : 'Find plans'}
                      </span>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        </>
      )}
    </div>
  )

  if (variant === 'modal') return (
    <>
      <ScrollableModal
        open={modalOpen}
        onClose={onModalClose ?? (() => {})}
        title="Modify your search"
        titleId="modify-search-title"
        maxWidth="max-w-3xl"
        variant="compact"
        closeLabel="Close modify search"
        footer={
          <ModalFooter>
            <button type="button" onClick={onModalClose} className={outlineBtn}>
              Cancel
            </button>
            <button
              type="submit"
              form="trip-details-modal-form"
              disabled={isSubmitting}
              className={`${primaryBtn} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {isSubmitting ? 'Searching plans…' : 'Update search'}
            </button>
          </ModalFooter>
        }
      >
        {formBody}
      </ScrollableModal>
      <TermsAndConditionsModal open={tcOpen} onClose={closeTc} />
    </>
  )

  return (
    <>
      <section
        id="trip-search"
        aria-label="Get a travel insurance quote"
        className="scroll-mt-20 bg-[#006838] px-5 py-8 sm:px-8 sm:py-12 lg:py-16 min-h-[calc(100dvh-5rem)] flex items-center"
      >
        <div className="mx-auto w-full flex max-w-7xl flex-col overflow-clip rounded-xl bg-[var(--card)] shadow-xl lg:flex-row">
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
          { kind: 'Traveling from', name: destinationLabelOf(originCode) },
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
