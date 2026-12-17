'use client'

import { Fragment, useState, useMemo, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Header } from '@/components/layout/header'
import { useTravelInsuranceStore, idFilesStore } from '@/store/travel-insurance-store'
import { selectCounts, selectTravellerViews } from '@/store/travel-selectors'
import { useTravelCompare } from '@/hooks/use-travel-compare'
import { travelInsuranceSchemaToInitCompareQuote } from '@/utils/mappers/travel-insurance/init-compare-quote'
import { InsurancePlan, UninsurableEntry } from '@/types/plan'
import { COMPANIES } from '@/constants/companies'
import { toPHP } from '@/utils/fx'
import { formatAmount as money } from '@/utils/currency'
import { buildPlanViewModel, getLeftOutTravellerIndices } from '@/utils/travel/plan-view-model'
import { emptyTraveller } from '@/utils/traveller-form'
import { parseLocalIsoDate } from '@/utils/travel/age'
import { sortByDisplayIndex } from '@/utils/travel/travellers'
import { ScrollableModal } from '@/components/ui/scrollable-modal'
import { TravellerPriceList } from '@/components/travel-insurance/traveller-price-list'
import { InsurerLogo } from '@/components/travel-insurance/insurer-logo'
import { PlanBadge } from '@/components/ui/plan-badge'
import { resolveInsurerLogo } from '@/utils/travel/insurer-logo'
import { carrierCodeForInsurer } from '@/utils/insurer-codes'
import { PlanFilterSidebar, PLAN_SORT_OPTIONS, type PlanSortKey } from '@/components/travel-insurance/plan-filter-sidebar'
import { PlanFilterSheet } from '@/components/travel-insurance/plan-filter-sheet'
import { ModifySearchModal } from '@/components/travel-insurance/modify-search-modal'
import {
  Search,
  Filter,
  ArrowUpDown,
  ChevronDown,
  AlertCircle,
  Stethoscope,
  Ambulance,
  Luggage,
  Plane,
  ShieldCheck,
  HeartPulse,
  type LucideIcon,
} from 'lucide-react'
import { KeyConditions } from '@/components/travel-insurance/key-conditions'
import { PlanCardSkeleton } from '@/components/travel-insurance/plan-card-skeleton'
import { TripSummary } from '@/components/travel-insurance/travel-sticky-bar'
import {
  CompareGrid,
  CompareSheet,
  MAX_COMPARE,
  MobileCompareBar,
} from '@/components/travel-insurance/plan-compare'
import {
  formatBenefitLimit,
  getHighlightBenefits,
  groupBenefits,
  getKeyBenefits,
} from '@/utils/travel-benefits'
import { resolveAgentCode } from '@/lib/agent-code'
import { useHidePlanPrices } from '@/hooks/use-hide-plan-prices'

const BENEFIT_ICONS: [RegExp, LucideIcon][] = [
  [/evacuat|repatriat|ambulance/i, Ambulance],
  [/hospital/i, Stethoscope],
  [/medical|illness|emergency/i, HeartPulse],
  [/baggage|luggage/i, Luggage],
  [/delay|cancel|flight|trip|travel/i, Plane],
  [/accident|death|disab/i, ShieldCheck],
]
const benefitIcon = (label: string): LucideIcon =>
  BENEFIT_ICONS.find(([re]) => re.test(label))?.[1] ?? ShieldCheck

function splitLeadSentence(message: string): { headline: string; detail: string | null } {
  const idx = message.indexOf('. ')
  if (idx <= 0) return { headline: message, detail: null }
  const headline = message.slice(0, idx + 1)
  const detail = message.slice(idx + 2).trim()
  return { headline, detail: detail || null }
}

function UninsurableNoticeCard({
  entry,
  affectedLabels,
  variant,
}: {
  entry: UninsurableEntry
  affectedLabels: string[]
  variant: 'partial' | 'refusal'
}) {
  const logo = resolveInsurerLogo(entry.insurer.code, entry.insurer.logo_url)
  const { headline, detail } = splitLeadSentence(entry.message)
  const badgeText =
    affectedLabels.length > 0
      ? variant === 'partial'
        ? `Traveller${affectedLabels.length > 1 ? 's' : ''} ${affectedLabels.join(', ')} not covered by these plans`
        : `Affects Traveller${affectedLabels.length > 1 ? 's' : ''} ${affectedLabels.join(', ')}`
      : null

  return (
    <div
      role={variant === 'partial' ? 'note' : undefined}
      aria-label={variant === 'partial' ? `${entry.insurer.name}: partial coverage notice` : undefined}
      className="rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-3.5 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {logo ? (
          <InsurerLogo variant="notice" logo={logo} alt={entry.insurer.name} />
        ) : (
          <span className="text-sm font-semibold text-[var(--text-main)]">
            {entry.insurer.name}
          </span>
        )}
        {badgeText && (
          <span className="inline-flex items-center rounded-full border border-[var(--warn-border)]/40 bg-white/75 px-2.5 py-0.5 text-xs font-semibold text-[var(--warn-text)] dark:bg-black/25">
            {badgeText}
          </span>
        )}
      </div>
      <div className="mt-2.5">
        <p className="text-sm font-semibold leading-5 text-[var(--warn-text)]">{headline}</p>
        {detail && (
          <p className="mt-1 text-sm leading-5 text-[var(--warn-text)]/85">{detail}</p>
        )}
      </div>
    </div>
  )
}

export default function Step2ChoosePlanPage() {
  const router = useRouter()
  const params = useParams()
  const agentCode = resolveAgentCode(params['agent-code'] as string)

  const {
    travelDetails,
    travelersInfo,
    insurancePlans,
    setInsurancePlans,
    setClientRequest,
    updateCoverageOption,
    updateTravelersInfo,
    setStep,
  } = useTravelInsuranceStore()

  const { compare, status, cards, clientRequestId, error: compareError } = useTravelCompare()
  const started = useRef(false)

  // Hydration guard + session guard
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const landingPath = `/${agentCode}/travel-insurance`

  const [modifyOpen, setModifyOpen] = useState(false)
  const [pendingPartialPlan, setPendingPartialPlan] = useState<(typeof availablePlans)[0] | null>(null)

  const runCompare = useCallback(() => {
    try {
      const details = useTravelInsuranceStore.getState().travelDetails
      compare(travelInsuranceSchemaToInitCompareQuote(details, agentCode))
    } catch (err) {
      console.error('Failed to initialize compare quote:', err)
    }
  }, [agentCode, compare])

  useEffect(() => {
    if (!hydrated || started.current) return
    started.current = true

    if (!useTravelInsuranceStore.getState().travelDetails.travelDetailList?.[0]?.TravelCountry) {
      router.replace(landingPath)
      return
    }
    window.scrollTo(0, 0)
    runCompare()

    return () => {
      // Reset so a remount (Strict Mode double-invoke, or navigating away and back)
      // always fires a fresh compare rather than silently skipping it.
      started.current = false
    }
  }, [hydrated, router, landingPath, runCompare])

  const handleModified = () => {
    setModifyOpen(false)
    clearFilters()
    setExpandedPlanId(null)
    setCompareIds([])
    window.scrollTo(0, 0)
    runCompare()
  }

  // Sync API response into store
  useEffect(() => {
    if (status === 'ready' && cards) {
      setInsurancePlans(cards)
      setClientRequest({
        id: clientRequestId ?? 'ready',
        status: 'success',
      })
    } else if (status === 'error') {
      setClientRequest({
        id: clientRequestId ?? 'error',
        status: 'error',
        errorMessage: compareError?.message || 'Unable to load travel insurance plans.',
      })
    }
  }, [status, cards, clientRequestId, compareError, setInsurancePlans, setClientRequest])

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedProviders, setSelectedProviders] = useState<string[]>([])
  const [selectedCoverages, setSelectedCoverages] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<PlanSortKey>('match')
  const [showFilters, setShowFilters] = useState(true)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const closeFilterSheet = useCallback(() => setFilterSheetOpen(false), [setFilterSheetOpen])
  const toggleIn = (setter: React.Dispatch<React.SetStateAction<string[]>>) => (v: string) =>
    setter((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]))
  const clearFilters = () => {
    setSelectedProviders([])
    setSelectedCoverages([])
    setSearchQuery('')
    setSortBy('match')
  }
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareSheetOpen, setCompareSheetOpen] = useState(false)
  const closeCompareSheet = useCallback(() => setCompareSheetOpen(false), [])
  const toggleCompare = (id: string) =>
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= MAX_COMPARE
          ? prev
          : [...prev, id]
    )

  const hidePlanPrices = useHidePlanPrices()

  const resolvedSortOptions = hidePlanPrices
    ? PLAN_SORT_OPTIONS.filter((o) => o.value !== 'lowest')
    : PLAN_SORT_OPTIONS

  // Reset to 'match' if the active sort is 'lowest' and prices are now hidden
  useEffect(() => {
    if (hidePlanPrices && sortBy === 'lowest') setSortBy('match')
  }, [sortBy, hidePlanPrices])

  const isLoading = status === 'idle' || status === 'loading'

  const travellerViews = useMemo(
    () => selectTravellerViews({ travelDetails }),
    [travelDetails]
  )

  const availablePlans = useMemo(() => {
    if (status !== 'ready') return []
    const sources = (insurancePlans?.data ?? []).flatMap((group) =>
      (group.Plans || []).map((plan) => ({
        carrierCode: group.CarrierCode || plan.InsurerCode || plan.CarrierProductCode || 'INSURER',
        plan,
      }))
    )
    return sources.map(({ carrierCode, plan }, index) => {
      const keyBenefits = getKeyBenefits(plan)
      const provider = COMPANIES.find((c) => c.carrierCode === carrierCode)
      const logo = resolveInsurerLogo(carrierCode, plan.LogoUrl)
      const currency = plan.Currency || 'PHP'
      const premium = Number(plan.DuePremium || plan.GrossPremium || plan.BeforeVatPremium) || 0
      return {
        id: `${carrierCode}-${plan.CarrierPlanCode ?? index}-${index}`,
        carrierCode,
        carrierName: provider?.companyName || plan.CarrierProductName || carrierCode,
        planCode: plan.CarrierPlanCode,
        planName: plan.CarrierPlanDesc.trim(),
        sumInsured: toPHP(Number(plan.SumInsured) || 0, currency),
        medicalLimit: formatBenefitLimit(keyBenefits.medical),
        duePremium: toPHP(premium, currency),
        currency: 'PHP',
        logoUrl: logo?.src,
        logoSize: { width: logo?.width ?? 400, height: logo?.height ?? 128 },
        highlights: getHighlightBenefits(plan, 6),
        groups: groupBenefits(plan),
        benefitCount: plan.MainBenefits?.length ?? 0,
        viewModel: buildPlanViewModel(plan, travellerViews, travelDetails.partyType),
        rawPlan: plan,
      }
    })
  }, [status, insurancePlans, travellerViews, travelDetails.partyType])

  // Insurers that produced zero plans — present once compare is done.
  // Treat a missing field as [] per Step 11 contract.
  const uninsurableEntries = useMemo<UninsurableEntry[]>(
    () => (status === 'ready' ? (insurancePlans?.uninsurable ?? []) : []),
    [status, insurancePlans]
  )

  const providers = useMemo(() => {
    const seen = new Set<string>()
    return availablePlans
      .filter((p) => !seen.has(p.carrierCode) && seen.add(p.carrierCode))
      .map((p) => ({ code: p.carrierCode, name: p.carrierName }))
  }, [availablePlans])

  const planCoverageNames = (plan: InsurancePlan) =>
    [...(plan.MainBenefits || []), ...(plan.AddonBenefits || [])]
      .map((b) => b.CoverageName || b.SubCoverageName)
      .filter((n): n is string => Boolean(n))

  const coverages = useMemo(
    () => Array.from(new Set(availablePlans.flatMap((p) => planCoverageNames(p.rawPlan)))).sort(),
    [availablePlans]
  )

  const addonGroups = (plan: InsurancePlan) =>
    (plan.AddonBenefits || []).filter((b) => b.ParentBenefit == null).length

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return availablePlans
      .filter((plan) => {
        if (selectedProviders.length && !selectedProviders.includes(plan.carrierCode)) return false
        if (selectedCoverages.length) {
          const names = planCoverageNames(plan.rawPlan)
          if (!selectedCoverages.some((c) => names.includes(c))) return false
        }
        if (sortBy === 'addons' && !plan.rawPlan.AddonBenefits?.length) return false
        if (sortBy === 'discounts' && !(Number(plan.rawPlan.DiscountAmount || 0) > 0)) return false
        return !q || plan.planName.toLowerCase().includes(q) || plan.carrierName.toLowerCase().includes(q)
      })
      .sort((a, b) => {
        if (sortBy === 'lowest') return a.duePremium - b.duePremium
        if (sortBy === 'highest') return b.sumInsured - a.sumInsured
        if (sortBy === 'addons') return addonGroups(b.rawPlan) - addonGroups(a.rawPlan)
        if (sortBy === 'discounts')
          return Number(b.rawPlan.DiscountAmount || 0) - Number(a.rawPlan.DiscountAmount || 0)
        return 0
      })
  }, [availablePlans, selectedProviders, selectedCoverages, searchQuery, sortBy])

  const comparedPlans = useMemo(
    () =>
      compareIds
        .map((id) => availablePlans.find((p) => p.id === id))
        .filter((p): p is (typeof availablePlans)[number] => Boolean(p)),
    [compareIds, availablePlans]
  )

  // Split uninsurable entries: partial ones sit beside the insurer's cards;
  // full-refusal ones (is_partial falsy) go in the empty state.
  // Key by normalized carrier code (`MALAYAN`, `OONAPH`, ...) so lookups match
  // `plan.carrierCode` (compare-quote maps `MIC` -> `MALAYAN`).
  const partialEntriesByInsurer = useMemo<Map<string, UninsurableEntry[]>>(() => {
    const map = new Map<string, UninsurableEntry[]>()
    for (const entry of uninsurableEntries) {
      if (entry.is_partial) {
        const key = carrierCodeForInsurer(entry.insurer) || entry.insurer.code
        const list = map.get(key) ?? []
        list.push(entry)
        map.set(key, list)
      }
    }
    return map
  }, [uninsurableEntries])

  const lastPlanIndexByInsurer = useMemo(() => {
    const map = new Map<string, number>()
    filteredPlans.forEach((plan, idx) => {
      map.set(plan.carrierCode, idx)
    })
    return map
  }, [filteredPlans])

  const fullRefusalEntries = useMemo(
    () => uninsurableEntries.filter((e) => !e.is_partial),
    [uninsurableEntries]
  )

  const activeFilterCount =
    selectedProviders.length + selectedCoverages.length + (sortBy !== 'match' ? 1 : 0)

  const confirmSelectPlan = (plan: (typeof availablePlans)[0]) => {
    const leftOutIndices = getLeftOutTravellerIndices(plan.rawPlan)
    // Clean up any ID uploads or form state for excluded travellers so from
    // /quote onward only insurable travellers are worked on.
    for (const idx of leftOutIndices) {
      idFilesStore.delete(idx)
    }

    setPendingPartialPlan(null)
    setCompareSheetOpen(false)
    updateCoverageOption({
      carrierCode: plan.carrierCode,
      selectedPlan: plan.rawPlan,
    })

    // Ensure travelersInfo matches the compared party slots (clearing
    // excluded travellers and resetting per-traveller add-ons).
    const nextTravelersInfo = travellerViews.map((tv, i) => {
      if (leftOutIndices.has(i)) {
        return {
          ...emptyTraveller(),
          dateOfBirth: parseLocalIsoDate(tv.dateOfBirth) ?? new Date(),
          isPrincipalApplicant: i === 0,
          displayIndex: tv.displayIndex,
        }
      }
      const existing = travelersInfo[i] ?? emptyTraveller()
      return {
        ...existing,
        selectedAddons: [],
      }
    })
    updateTravelersInfo(nextTravelersInfo)
    setStep(3)
    router.push(`/${agentCode}/travel-insurance/quote`)
  }

  const handleSelectPlan = (plan: (typeof availablePlans)[0]) => {
    const leftOutIndices = getLeftOutTravellerIndices(plan.rawPlan)
    if (leftOutIndices.size > 0) {
      setCompareSheetOpen(false)
      setPendingPartialPlan(plan)
      return
    }
    confirmSelectPlan(plan)
  }

  const chooseById = (id: string) => {
    const plan = availablePlans.find((p) => p.id === id)
    if (plan) handleSelectPlan(plan)
  }

  if (!hydrated) {
    return (
      <>
        <Header agentCode={agentCode} currentStep={2} />
        <div className="w-full mx-auto max-w-7xl px-4 py-4 pb-32 sm:px-6 sm:py-8 lg:px-8">
          <div className="hidden sm:block mb-8 h-14 w-full animate-pulse rounded-lg bg-[#dfe7df] dark:bg-[#3d4140]" />
          <div className="w-full grid grid-cols-1 gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
            <div className="hidden lg:block h-80 animate-pulse rounded-lg bg-[#dfe7df] dark:bg-[#3d4140]" />
            <div className="w-full space-y-3 sm:space-y-4">
              <div className="flex items-center gap-2 sm:hidden">
                <div className="h-11 w-24 shrink-0 animate-pulse rounded-md bg-[#dfe7df] dark:bg-[#3d4140]" />
                <div className="h-11 flex-1 animate-pulse rounded-md bg-[#dfe7df] dark:bg-[#3d4140]" />
              </div>
              <div className="h-11 sm:h-12 w-full animate-pulse rounded-lg bg-[#dfe7df] dark:bg-[#3d4140]" />
              <div className="travel-plan-list w-full">
                {[...Array(3)].map((_, i) => (
                  <PlanCardSkeleton key={i} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </>
    )
  }

  const hasError = status === 'error'
  const hasPlans = filteredPlans.length > 0

  return (
    <>
      <Header agentCode={agentCode} currentStep={2} onEditTrip={() => setModifyOpen(true)} />

      <div className="w-full mx-auto max-w-7xl px-4 py-4 pb-32 sm:px-6 sm:py-8 lg:px-8">
        {/* Page Heading */}
        <div className="max-sm:sr-only">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#006838] dark:text-[#d0e3c8]">
            Travel insurance · Step 2 of 5
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Find the cover for your journey.
          </h1>
          <p className="mt-3 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Compare the details that matter, then choose a plan for your trip.
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)] dark:text-[var(--text-muted)]" role="status">
            {isLoading
              ? 'Fetching real-time plans from partner insurers…'
              : `${filteredPlans.length} ${filteredPlans.length === 1 ? 'plan matches' : 'plans match'} your trip`}
          </p>
        </div>

        <TripSummary onEdit={() => setModifyOpen(true)} hideFloatingBelowLg={compareIds.length > 0} />

        <div
          className={`w-full grid grid-cols-1 gap-8 ${showFilters ? 'lg:grid-cols-[260px_minmax(0,1fr)]' : ''}`}
        >
          {showFilters && (
            <div className="contents max-sm:hidden">
            <PlanFilterSidebar
              sortBy={sortBy}
              onSortChange={setSortBy}
              sortOptions={resolvedSortOptions}
              providers={providers}
              selectedProviders={selectedProviders}
              onToggleProvider={toggleIn(setSelectedProviders)}
              coverages={coverages}
              selectedCoverages={selectedCoverages}
              onToggleCoverage={toggleIn(setSelectedCoverages)}
              onClear={clearFilters}
              onCollapse={() => setShowFilters(false)}
            />
            </div>
          )}

          {/* Results Column */}
          <div className="w-full min-w-0 space-y-4">
            <div className="flex items-center gap-2 sm:hidden">
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                aria-haspopup="dialog"
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-[#c7d4c9] px-3 text-sm font-semibold text-[#006838] hover:bg-[#f1f2f0] focus-visible:outline-2 focus-visible:outline-[#006838] dark:border-[#565c58] dark:text-[#d0e3c8] dark:hover:bg-[#303232]"
              >
                <Filter className="size-4" aria-hidden />
                Filters
                {activeFilterCount > 0 && (
                  <span
                    aria-label={`${activeFilterCount} active`}
                    className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#006838] px-1.5 text-xs font-bold leading-5 text-white"
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <label className="relative min-w-0 flex-1">
                <ArrowUpDown
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#006838] dark:text-[#d0e3c8]"
                  aria-hidden
                />
                <select
                  aria-label="Sort plans"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PlanSortKey)}
                  className="min-h-11 w-full appearance-none truncate rounded-md border border-[#c7d4c9] bg-white pl-9 pr-9 text-sm font-semibold text-[var(--text-main)] focus-visible:outline-2 focus-visible:outline-[#006838] dark:border-[#565c58] dark:bg-[#262828] dark:text-[var(--text-main)]"
                >
                  {resolvedSortOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)] dark:text-[var(--text-muted)]"
                  aria-hidden
                />
              </label>
              <span className="shrink-0 text-sm font-medium text-[var(--text-sub)] dark:text-[var(--text-sub)]" aria-hidden>
                {isLoading ? '…' : `${filteredPlans.length} ${filteredPlans.length === 1 ? 'plan' : 'plans'}`}
              </span>
            </div>
            {!showFilters && (
              <button
                type="button"
                onClick={() => setShowFilters(true)}
                className="inline-flex max-sm:hidden min-h-11 items-center gap-2 rounded-md border border-[#c7d4c9] px-3 text-sm font-semibold text-[#006838] hover:bg-[#f1f2f0] dark:border-[#565c58] dark:text-[#d0e3c8] dark:hover:bg-[#303232]"
              >
                <Filter className="size-4" aria-hidden />
                Show filters
              </button>
            )}
            {/* Search Input Bar */}
            <div className="flex items-center gap-3">
              <div className="relative min-w-0 flex-1">
                <input
                  type="search"
                  placeholder="Search plans by name or feature…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="ui-form-field pl-10"
                />
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
              </div>
            </div>

            {compareIds.length > 0 && !isLoading && !hasError && (
              <div className="hidden lg:block">
                <CompareGrid
                  plans={comparedPlans}
                  onRemove={toggleCompare}
                  onChoose={chooseById}
                />
              </div>
            )}

            {/* Skeleton Loading */}
            {isLoading && (
              <div className="travel-plan-list w-full">
                {[...Array(3)].map((_, i) => (
                  <PlanCardSkeleton key={i} />
                ))}
              </div>
            )}

            {/* Error State */}
            {hasError && !isLoading && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-8 text-center dark:border-red-900 dark:bg-red-950">
                <AlertCircle className="mx-auto size-8 text-red-600" />
                <h3 className="mt-3 text-base font-semibold text-red-800 dark:text-red-200">
                  Unable to load plans
                </h3>
                <p className="mt-1 text-xs text-red-700 dark:text-red-300">
                  {compareError?.message || 'Please try again or modify your search.'}
                </p>
                <button
                  type="button"
                  onClick={runCompare}
                  className="btn-primary mt-4"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Empty State */}
            {!isLoading && !hasError && !hasPlans && (
              fullRefusalEntries.length > 0 ? (
                // Insurers returned no plans — show why instead of generic message
                <div className="space-y-3">
                  <p className="text-sm text-[var(--text-sub)]">
                    No plans are available for your trip. Here&apos;s what each insurer reported:
                  </p>
                  {fullRefusalEntries.map((entry, i) => {
                    const affectedLabels = (entry.travellers ?? []).map(
                      (t) => String(travellerViews[t.index]?.displayIndex ?? t.index + 1)
                    )
                    return (
                      <UninsurableNoticeCard
                        key={i}
                        entry={entry}
                        affectedLabels={affectedLabels}
                        variant="refusal"
                      />
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setModifyOpen(true)}
                    className="btn-primary mt-2 inline-flex"
                  >
                    Modify Search
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-[#dfe7df] bg-white p-12 text-center dark:border-[#3d4140] dark:bg-[#262828]">
                  <AlertCircle className="mx-auto size-8 text-[var(--text-muted)]" />
                  <h3 className="mt-3 text-base font-semibold text-[var(--text-main)] dark:text-[var(--text-main)]">
                    No matching plans found
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)]">
                    Try adjusting your filters or modify your trip details.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModifyOpen(true)}
                    className="btn-primary mt-4 inline-flex"
                  >
                    Modify Search
                  </button>
                </div>
              )
            )}

            {/* Full-refusal insurer notices — shown alongside purchasable plans */}
            {!isLoading && !hasError && hasPlans && fullRefusalEntries.length > 0 && (
              <div className="space-y-2" aria-label="Insurers with no plans for this trip">
                {fullRefusalEntries.map((entry, i) => {
                  const affectedLabels = (entry.travellers ?? []).map(
                    (t) => String(travellerViews[t.index]?.displayIndex ?? t.index + 1)
                  )
                  return (
                    <UninsurableNoticeCard
                      key={i}
                      entry={entry}
                      affectedLabels={affectedLabels}
                      variant="refusal"
                    />
                  )
                })}
              </div>
            )}

            {/* Plan Cards List */}
            {!isLoading && !hasError && hasPlans && (
              <div className="travel-plan-list w-full">
                {filteredPlans.map((plan, planIdx) => {
                  const isExpanded = expandedPlanId === plan.id
                  const vm = plan.viewModel

                  // After the last card of an insurer, inject any partial notices for it.
                  const isLastForInsurer =
                    lastPlanIndexByInsurer.get(plan.carrierCode) === planIdx
                  const partialNotices = isLastForInsurer
                    ? (partialEntriesByInsurer.get(plan.carrierCode) ?? [])
                    : []

                  return (
                    <Fragment key={plan.id}>
                    <article
                      aria-label={plan.planName}
                      className={`travel-plan-card${isExpanded ? ' is-expanded' : ''}`}
                      onKeyDown={(e) => {
                        if (isExpanded && e.key === 'Escape') {
                          setExpandedPlanId(null)
                        }
                      }}
                    >
                      <div className="travel-plan-card__summary">
                        <div className="travel-plan-card__info">
                          <div className="travel-plan-card__badges">
                            <p className={`travel-provider-name${plan.logoUrl ? ' max-sm:sr-only' : ''}`}>{plan.carrierName}</p>
                            {vm.policyPill && <PlanBadge tone="success">{vm.policyPill}</PlanBadge>}
                          </div>
                          <label className="travel-compare-choice">
                            <input
                            type="checkbox"
                            aria-label={`Compare ${plan.planName}`}
                            checked={compareIds.includes(plan.id)}
                            disabled={compareIds.length >= MAX_COMPARE && !compareIds.includes(plan.id)}
                            onChange={() => toggleCompare(plan.id)}
                            />
                            <span>Compare</span>
                          </label>
                          <h2 className="travel-plan-title">{plan.planName}</h2>
                          <div className="travel-plan-benefits">
                            {plan.highlights.map((b, i) => {
                              const Icon = benefitIcon(b.label)
                              return (
                                <div key={i} className="travel-plan-benefit">
                                  <Icon aria-hidden />
                                  <div>
                                    <p className="font-semibold">{b.value}</p>
                                    <p className="travel-plan-benefit__label">{b.label}</p>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                          {vm.addonHint && (
                            <p className="mt-2 text-xs font-medium text-[#006838] dark:text-[#d0e3c8]">
                              {vm.addonHint}
                            </p>
                          )}
                        </div>
                        <div className="travel-plan-price">
                          {plan.logoUrl && (
                            <InsurerLogo
                              variant="plan-card"
                              logo={{ src: plan.logoUrl, ...plan.logoSize }}
                              alt={plan.carrierName}
                            />
                          )}
                          {vm.showBreakdown && !hidePlanPrices && (
                            <TravellerPriceList
                              rows={vm.rows}
                              currency={plan.currency}
                              hasMoreThanFour={vm.hasMoreThanFour}
                            />
                          )}
                          {!hidePlanPrices && (
                            <p className="self-start">
                              <span className="travel-plan-price__currency">{plan.currency}</span>{' '}
                              <strong>{money(plan.duePremium)}</strong>
                            </p>
                          )}
                          {!hidePlanPrices && (
                            <span className="travel-plan-total self-start">{vm.totalCaption}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSelectPlan(plan)}
                            className="travel-apply"
                          >
                            Choose this plan <span aria-hidden>→</span>
                          </button>
                        </div>
                      </div>
                      <div className="travel-plan-collapse" aria-hidden={!isExpanded}>
                       <div>
                        <div id={`benefits-${plan.id}`} className="travel-plan-details">
                          <div className="hidden sm:flex items-center justify-between gap-4 border-b border-[var(--plan-border)] pt-4 pb-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)] dark:text-[#d0e3c8]">
                              Full benefit schedule
                            </p>
                            <button
                              type="button"
                              tabIndex={isExpanded ? 0 : -1}
                              onClick={() => setExpandedPlanId(null)}
                              aria-expanded={isExpanded}
                              aria-controls={`benefits-${plan.id}`}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[var(--plan-border)] bg-[var(--plan-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--plan-border)]/40 focus-visible:outline-2 focus-visible:outline-[var(--primary)] dark:text-[#d0e3c8]"
                            >
                              <span>Hide details</span>
                              <ChevronDown className="size-3.5 rotate-180" aria-hidden />
                            </button>
                          </div>
                          <div className="travel-plan-details__columns">
                            {[0, 1].map((col) => (
                              <div key={col}>
                                {plan.groups
                                  .filter((_, gi) => gi % 2 === col)
                                  .map((group) => (
                                    <section key={group.title} className="travel-benefit-group">
                                      <h3>{group.title}</h3>
                                      <dl>
                                        {group.rows.map((row, ri) => (
                                          <div key={ri} className="travel-benefit-row">
                                            <dt>{row.label}</dt>
                                            <dd
                                              className={
                                                ['Included', 'Unlimited'].includes(row.value)
                                                  ? 'travel-benefit-included'
                                                  : undefined
                                              }
                                            >
                                              {row.value}
                                              {row.note && <span className="travel-benefit-note">{row.note}</span>}
                                            </dd>
                                          </div>
                                        ))}
                                      </dl>
                                    </section>
                                  ))}
                              </div>
                            ))}
                          </div>
                          <KeyConditions />
                          <p className="mt-4 text-xs leading-5 text-[var(--text-sub)] dark:text-[var(--text-muted)]">
                            Refer to the policy wording for full benefits, limits and exclusions.
                          </p>
                        </div>
                       </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                        aria-expanded={isExpanded}
                        aria-controls={`benefits-${plan.id}`}
                        className="travel-benefits-toggle"
                      >
                        <span>
                          {isExpanded ? (
                            'View less'
                          ) : (
                            <>
                              View <span className="sm:hidden">all </span>
                              {plan.benefitCount} benefits
                            </>
                          )}
                        </span>
                        <ChevronDown
                          className={`size-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          aria-hidden
                        />
                      </button>
                    </article>

                    {/* Partial notices: shown beside the insurer's last plan card */}
                    {partialNotices.map((entry, ni) => {
                      const affectedLabels = (entry.travellers ?? []).map(
                        (t) => String(travellerViews[t.index]?.displayIndex ?? t.index + 1)
                      )
                      return (
                        <UninsurableNoticeCard
                          key={`partial-${plan.carrierCode}-${ni}`}
                          entry={entry}
                          affectedLabels={affectedLabels}
                          variant="partial"
                        />
                      )
                    })}
                    </Fragment>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <MobileCompareBar
        count={compareIds.length}
        onCompare={() => setCompareSheetOpen(true)}
        onClear={() => setCompareIds([])}
      />
      <CompareSheet
        open={compareSheetOpen}
        plans={comparedPlans}
        onClose={closeCompareSheet}
        onClear={() => setCompareIds([])}
        onChoose={chooseById}
      />

      <PlanFilterSheet
        open={filterSheetOpen}
        onClose={closeFilterSheet}
        resultCount={filteredPlans.length}
        sortBy={sortBy}
        onSortChange={setSortBy}
        sortOptions={resolvedSortOptions}
        providers={providers}
        selectedProviders={selectedProviders}
        onToggleProvider={toggleIn(setSelectedProviders)}
        coverages={coverages}
        selectedCoverages={selectedCoverages}
        onToggleCoverage={toggleIn(setSelectedCoverages)}
        onClear={clearFilters}
      />

      <ModifySearchModal
        agentCode={agentCode}
        open={modifyOpen}
        onClose={() => setModifyOpen(false)}
        onSubmitted={handleModified}
      />

      {(() => {
        if (!pendingPartialPlan) return null
        const leftOutIndices = getLeftOutTravellerIndices(pendingPartialPlan.rawPlan)
        const orderedViews = sortByDisplayIndex(travellerViews)
        const excluded = orderedViews.filter((tv) => leftOutIndices.has(tv.index))
        const covered = orderedViews.filter((tv) => !leftOutIndices.has(tv.index))
        const leadExcluded = leftOutIndices.has(0)
        const nextLead = leadExcluded ? covered[0] : undefined
        const formatRow = (tv: (typeof orderedViews)[number]) =>
          `Traveller ${tv.displayIndex} · ${tv.ageGroup === 'child' ? 'Child' : 'Adult'}${tv.age !== null ? ` · ${tv.age} yrs` : ''}`
        return (
          <ScrollableModal
            open
            onClose={() => setPendingPartialPlan(null)}
            title="Some travellers aren’t covered by this plan"
            eyebrow={`${pendingPartialPlan.carrierName} · ${pendingPartialPlan.planName}`}
            titleId="partial-plan-confirm-title"
            descriptionId="partial-plan-confirm-desc"
            maxWidth="max-w-lg"
            closeLabel="Close partial coverage confirmation"
          >
            <div id="partial-plan-confirm-desc" className="space-y-4 text-sm leading-6 text-[var(--text-sub)]">
              <p>
                Only the covered {covered.length === 1 ? 'traveller' : 'travellers'} below will be included in this quote and policy. Uncovered travellers will be removed from the rest of the application.
              </p>

              <div className="rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--warn-text)]">
                  Not covered (excluded)
                </p>
                <ul className="mt-1.5 space-y-1 font-medium text-[var(--warn-text)]">
                  {excluded.map((tv) => (
                    <li key={tv.id || tv.index}>{formatRow(tv)}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#dfe7df] bg-[var(--subtle)] p-3.5 dark:border-[#3d4140]">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)] dark:text-[#d0e3c8]">
                  Proceeding to quote ({covered.length} covered)
                </p>
                <ul className="mt-1.5 space-y-1 font-medium text-[var(--text-main)]">
                  {covered.map((tv, idx) => (
                    <li key={tv.id || tv.index}>
                      {formatRow(tv)}
                      {((!leadExcluded && tv.isLead) || (leadExcluded && idx === 0)) && ' · Lead'}
                    </li>
                  ))}
                </ul>
                {nextLead && (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    Because the original lead isn’t covered, Traveller {nextLead.displayIndex} will become the lead contact for this quote.
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPendingPartialPlan(null)}
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#006838] px-4 py-2 text-sm font-semibold text-[#006838] hover:bg-[#f1f2f0] dark:border-[#707873] dark:text-[var(--text-main)] dark:hover:bg-[#303232]"
                >
                  Choose another plan
                </button>
                <button
                  type="button"
                  onClick={() => confirmSelectPlan(pendingPartialPlan)}
                  className="btn-primary inline-flex min-h-11 items-center justify-center px-5 py-2.5 text-sm font-semibold"
                >
                  Continue with covered {covered.length === 1 ? 'traveller' : 'travellers'} →
                </button>
              </div>
            </div>
          </ScrollableModal>
        )
      })()}
    </>
  )
}
