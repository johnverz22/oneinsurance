'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowUpRight, ChevronDown, CircleHelp, Clock, Download, FileCheck2, FileX, Mail, Receipt } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { idFilesStore, useFullQuoteResponseStore, useTravelInsuranceStore } from '@/store/travel-insurance-store'
import { hydrateCompletedFromResume } from '@/utils/proposal-loader'
import { selectCoveredCounts } from '@/store/travel-selectors'
import { COMPANIES, CARRIER_BRAND_COLORS } from '@/constants/companies'
import { COUNTRIES } from '@/constants/countries'
import { groupPlanBenefits } from '@/utils/travel-benefits-helpers'
import { groupBenefits } from '@/utils/travel-benefits'
import { getPrincipal } from '@/utils/traveller-form'
import { benefitNote, formatBenefitLimit } from '@/utils/travel-benefits'
import { KeyConditions } from '@/components/travel-insurance/key-conditions'
import { calculateAge } from '@/utils/calculate-age'
import { formatDays, formatTravelers, formatTripRange, getTripDays, countryLabel } from '@/utils/trip-summary'
import { formatAmount as money } from '@/utils/currency'
import type { PolicyDocData, PolicyTravellerDoc } from '@/utils/generate-policy-pdfs'
import { coveragesToGroups, type BenefitGroup } from '@/utils/travel/coverages'
import type { IssueCoverage } from '@/types/travel-insurance/policy-types'
import { resolveAgentCode } from '@/lib/agent-code'
import { cn } from '@/lib/utils'

const fmtPaidAt = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null
  if (!d || isNaN(d.getTime())) return '—'
  return `${d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
  })} PHT`
}

/**
 * One issued policy. Individual party type with N travellers issues N policies
 * (one quote / proposal / policy number / eCOC each) under ONE shared payment.
 */
type IssuedPolicy = {
  key: string
  policyNo: string
  coverNoteNo: string | null
  proposalNo: string
  travellerName: string
  ageGroup: string
  isLead: boolean
  certificateNumber: string | null
  certificateUrl: string | null
  premium: number
  /** Add-on codes chosen for this traveller; null = unknown (use every chosen add-on). */
  addonCodes: string[] | null
  /** Plan coverages for this policy from the issue/resume answer (step-22). */
  coverages: IssueCoverage[] | null
}

export default function PolicyIssuedPage() {
  const params = useParams()
  const agentCode = resolveAgentCode(params['agent-code'] as string)
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  return (
    <>
      <Header agentCode={agentCode} cta={null} />
      {hydrated ? (
        <PolicyContent agentCode={agentCode} />
      ) : (
        <main id="main" className="travel-results w-full" aria-busy="true">
          <div className="w-full mx-auto h-96 max-w-7xl animate-pulse rounded-lg bg-[var(--border)]" />
        </main>
      )}
    </>
  )
}

// ── Insurer-hosted document card ─────────────────────────────────────────────

type DocStatus = 'available' | 'pending' | 'unavailable'

function docStatus(url: string | null | undefined): DocStatus {
  if (url) return 'available'
  // null = explicitly absent; undefined = not yet known (treat as pending)
  if (url === null) return 'unavailable'
  return 'pending'
}

function InsurerDocuments({
  certUrl,
  invoiceUrl,
  insurer,
  policyNo,
  email,
  hideCert = false,
}: {
  certUrl: string | null
  invoiceUrl: string | null
  insurer: string
  policyNo: string
  email: string
  /** Multi-policy issuance: each policy carries its own eCOC link, so the principal-only card is hidden. */
  hideCert?: boolean
}) {
  const certStatus = docStatus(certUrl)
  const invoiceStatus = docStatus(invoiceUrl)

  // If both are explicitly unavailable we can skip the entire block.
  if (hideCert ? invoiceStatus === 'unavailable' : certStatus === 'unavailable' && invoiceStatus === 'unavailable') return null

  return (
    <section className="issued-insurer-docs" aria-labelledby="insurer-docs-title">
      <div className="issued-insurer-docs__header">
        <div>
          <h2 id="insurer-docs-title" className="text-base font-semibold">
            {insurer} documents
          </h2>
          <p className="issued-muted mt-1 text-xs leading-5">
            Official documents issued by the insurer. Your eCOC is also sent to{email ? ` ${email}` : ' your email'}.
          </p>
        </div>
      </div>

      <div className={cn('issued-insurer-docs__grid', hideCert && 'issued-insurer-docs__grid--single')}>
        {!hideCert && (
          <DocCard
            status={certStatus}
            url={certUrl}
            icon={FileCheck2}
            label="Electronic Certificate of Cover"
            hint="eCOC · PDF"
            accessibleLabel={`Open electronic Certificate of Cover for policy ${policyNo}, opens in new tab`}
            pendingNote="The eCOC will appear here once the insurer finalises the policy. It will also be emailed to you."
            unavailableNote="The eCOC is not available via link. Check your email or contact the insurer."
          />
        )}
        <DocCard
          status={invoiceStatus}
          url={invoiceUrl}
          icon={Receipt}
          label="Insurer invoice"
          hint="Invoice · PDF"
          accessibleLabel={`Open insurer invoice for policy ${policyNo}, opens in new tab`}
          pendingNote="The insurer invoice will appear here once it has been generated."
          unavailableNote="An invoice is not available via link for this policy."
        />
      </div>
    </section>
  )
}

function DocCard({
  status,
  url,
  icon: Icon,
  label,
  hint,
  accessibleLabel,
  pendingNote,
  unavailableNote,
}: {
  status: DocStatus
  url: string | null
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
  label: string
  hint: string
  accessibleLabel: string
  pendingNote: string
  unavailableNote: string
}) {
  if (status === 'available') {
    return (
      <a
        href={url!}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={accessibleLabel}
        className="issued-doc-card issued-doc-card--available group"
      >
        <span className="issued-doc-card__icon">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="issued-doc-card__body">
          <span className="issued-doc-card__label">{label}</span>
          <span className="issued-doc-card__hint">{hint}</span>
        </span>
        <ArrowUpRight className="issued-doc-card__arrow size-4 shrink-0" aria-hidden />
      </a>
    )
  }

  if (status === 'pending') {
    return (
      <div className="issued-doc-card issued-doc-card--pending" aria-label={`${label} — pending`}>
        <span className="issued-doc-card__icon">
          <Clock className="size-5" aria-hidden />
        </span>
        <span className="issued-doc-card__body">
          <span className="issued-doc-card__label">{label}</span>
          <span className="issued-doc-card__hint">{pendingNote}</span>
        </span>
        <span className="issued-doc-card__badge">Pending</span>
      </div>
    )
  }

  // unavailable
  return (
    <div className="issued-doc-card issued-doc-card--unavailable" aria-label={`${label} — not available`}>
      <span className="issued-doc-card__icon">
        <FileX className="size-5" aria-hidden />
      </span>
      <span className="issued-doc-card__body">
        <span className="issued-doc-card__label">{label}</span>
        <span className="issued-doc-card__hint">{unavailableNote}</span>
      </span>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PolicyContent({ agentCode }: { agentCode: string }) {
  const router = useRouter()
  const base = `/${agentCode}/travel-insurance`
  const apiData = useFullQuoteResponseStore((s) => s.apiResponse.data)
  const { travelDetails, coverageOption, travelersInfo, issueQuoteResponse, paymentSubmitResponse, paymentBillingDetails, selectedPaymentBrand, qrphPayment } =
    useTravelInsuranceStore()
  const plan = coverageOption.selectedPlan
  const issued = issueQuoteResponse?.data
  const proposalNo = apiData?.ProposalNo

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  // 'receipt' | 'all' | `coverage-${index}`
  const [busy, setBusy] = useState<string | null>(null)
  const [pdfError, setPdfError] = useState('')

  // One entry per issued policy. N travellers (individual party type) = N
  // policies, each with its own proposal number, policy number, eCOC and PDF.
  const policies = useMemo<IssuedPolicy[]>(() => {
    if (!issued) return []
    const fullName = (t?: { first_name?: string; last_name?: string }) =>
      t ? [t.first_name, t.last_name].filter(Boolean).join(' ') : ''

    if (issued.quotes && issued.quotes.length > 0) {
      const leadProposal = issued.lead_proposal_number ?? issued.proposal_number
      return issued.quotes.map((q, i) => {
        const t = q.travellers?.[0]
        const name = fullName(t)
        const info = travelersInfo.find(
          (x) => `${x.firstName} ${x.lastName}`.trim().toLowerCase() === name.toLowerCase()
        )
        return {
          key: q.proposal_number || q.cover_note_no || q.policy_no || `policy-${i}`,
          policyNo: q.policy_no || 'Pending',
          coverNoteNo: q.cover_note_no ?? null,
          proposalNo: q.proposal_number || '—',
          travellerName: name || `Traveller ${i + 1}`,
          ageGroup: t?.age_group ?? '—',
          isLead: leadProposal ? q.proposal_number === leadProposal : !!t?.is_principal_applicant || i === 0,
          certificateNumber: t?.certificate_number ?? null,
          certificateUrl: q.certificate_url ?? null,
          premium: Number(q.premium?.amount ?? 0),
          addonCodes: t?.selected_addons ?? info?.selectedAddons ?? null,
          coverages: q.coverages ?? null,
        }
      })
    }

    const t = issued.travellers?.find((x) => x.is_principal_applicant) || issued.travellers?.[0]
    return [
      {
        key: 'policy-0',
        policyNo: issued.policy_no || 'Pending',
        coverNoteNo: issued.cover_note_no ?? null,
        proposalNo:
          proposalNo || issued.proposal_number || issued.lead_proposal_number || '',
        travellerName: fullName(t),
        ageGroup: t?.age_group ?? '—',
        isLead: true,
        certificateNumber: t?.certificate_number ?? null,
        certificateUrl: issued.certificate_url ?? null,
        premium: Number(issued.premium?.amount) || Number(apiData?.DuePremium) || 0,
        addonCodes: issued.travellers?.some((x) => x.selected_addons?.length)
          ? Array.from(new Set(issued.travellers!.flatMap((x) => x.selected_addons ?? [])))
          : null,
        coverages: issued.coverages ?? null,
      },
    ]
  }, [issued, travelersInfo, proposalNo, apiData?.DuePremium])

  const isMulti = policies.length > 1

  // Benefits can differ per traveller (add-ons), so build the groups per policy.
  // Preferred source: the coverages on the issue/resume answer itself (step-22),
  // so screen and PDFs render the plan the policy actually issued — identical
  // after a reload. The compare-step plan from the store stays as a fallback for
  // older answers that carry no `coverages` array.
  const groupsByPolicy = useMemo<BenefitGroup[][]>(() => {
    const allCodes = new Set(travelersInfo.flatMap((t) => t.selectedAddons ?? []))
    const build = (chosenCodes: Set<string>, coverages: IssueCoverage[] | null): BenefitGroup[] => {
      // ── 1. Coverages from the issued-policy answer (preferred) ─────────────
      if (coverages && coverages.length > 0) return coveragesToGroups(coverages, chosenCodes)

      // ── 2. Cached compare plan (fallback) ──────────────────────────────────
      if (plan) {
        const g = groupBenefits(plan)
        const addons = Object.entries(groupPlanBenefits(plan).groupedAddonBenefits)
          .filter(([code, a]) => a.children.length > 0 && chosenCodes.has(code))
          .flatMap(([, a]) => a.children)
          .map((b) => ({ label: b.BenefitDesc, value: formatBenefitLimit(b), note: benefitNote(b) }))
        if (g.length > 0 || addons.length > 0) {
          return addons.length ? [...g, { title: 'Selected add-ons', rows: addons }] : g
        }
      }
      return []
    }

    const list = policies.length ? policies : [null]
    return list.map((p) => build(new Set(p?.addonCodes ?? allCodes), p?.coverages ?? null))
  }, [plan, travelersInfo, policies])

  // The issue-quote response is the source of truth — a policy exists once
  // the IGW returns a policy_no. We deliberately do NOT cross-check against
  // apiData.ProposalNo: the quote store can hold a stale/absent proposal in
  // recovered sessions while the issued payload is always authoritative.
  const hasPolicy = !!(
    issued &&
    (issued.policy_no ||
      issued.cover_note_no ||
      issued.quotes?.some((q) => q.policy_no || q.cover_note_no))
  )
  const [recovering, setRecovering] = useState(false)
  const recoveryAttempted = useRef(false)

  useEffect(() => {
    if (hasPolicy || !proposalNo || recoveryAttempted.current) return
    recoveryAttempted.current = true
    let cancelled = false
    setRecovering(true)
    fetch(`/api/travel-insurance/full-quote/${encodeURIComponent(proposalNo)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then((res) => res.json().catch(() => null))
      .then((body) => {
        if (cancelled) return
        if (body?.data?.state === 'completed') {
          hydrateCompletedFromResume(body, proposalNo)
        }
      })
      .catch(() => {
        /* ignore — falls through to empty-policy message */
      })
      .finally(() => {
        if (!cancelled) setRecovering(false)
      })
    return () => {
      cancelled = true
    }
  }, [hasPolicy, proposalNo])

  if (recovering && !hasPolicy) {
    return (
      <main id="main" className="travel-results" aria-busy="true">
        <div className="travel-applicant-card mx-auto h-80 max-w-2xl animate-pulse" />
      </main>
    )
  }

  if (!issued || !hasPolicy) {
    return (
      <main id="main" className="travel-results">
        <section className="travel-applicant-card mx-auto max-w-xl text-center" aria-labelledby="no-policy">
          <h1 id="no-policy" className="text-2xl font-semibold text-[#006838] dark:text-[#d0e3c8]">
            We couldn’t find an issued policy
          </h1>
          <p className="mt-3 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Your session may have ended, or your policy hasn’t been issued yet. If you’ve already paid, check your email
            for the eCOC, or retrieve your proposal with its number.
          </p>
          <Link
            href={`${base}/review`}
            className="btn-primary mt-6 inline-flex min-h-11 items-center justify-center px-5 py-3 text-sm font-semibold"
          >
            Retrieve my proposal
          </Link>
        </section>
      </main>
    )
  }

  // Prefer the issued payload — it's authoritative even when the quote store
  // wasn't hydrated (e.g. recovered session). Store data is the fallback.
  const issuedTrip = issued.trip
  const issuedLead = issued.travellers?.find((t) => t.is_principal_applicant) || issued.travellers?.[0]
  const counts = selectCoveredCounts({ travelDetails, coverageOption })
  const adults = counts.adults
  const children = counts.children
  const departure = new Date(issuedTrip?.departure_date || travelDetails.departureDate)
  const returning = new Date(issuedTrip?.return_date || travelDetails.returnDate)
  const days = getTripDays(departure, returning)
  const first = travelDetails.travelDetailList[0]
  const origin = countryLabel(first?.PlaceOfOrgin) || 'Philippines'
  // The store keeps the return leg as the last entry when a return destination
  // is set — same convention as travel-sticky-bar and the compare-quote mapper.
  const legs = travelDetails.travelDetailList ?? []
  const hasReturnLeg = Boolean(travelDetails.returnDestination) && legs.length > 1
  const returnTo = hasReturnLeg ? countryLabel(legs[legs.length - 1].TravelCountry) : 'Philippines'
  // issued.trip.destination_countries is ISO2 and can include the return
  // country — resolve to display names, then drop anything matching the
  // origin so "PH" never shows up as a visited destination.
  const countryName = (code: string) =>
    COUNTRIES.find((x) => x.code === code.toUpperCase())?.name || countryLabel(code)
  const issuedDests = (issuedTrip?.destination_countries ?? []).map(countryName).filter(Boolean)
  const storeDests = (hasReturnLeg ? legs.slice(0, -1) : legs)
    .map((d) => countryLabel(d.TravelCountry))
    .filter(Boolean)
  const dests = [...new Set(issuedDests.length ? issuedDests : storeDests)]
  const routeDests = dests.filter((d) => d !== origin)
  const stops = [
    { kind: 'Traveling from', name: origin },
    ...(routeDests.length ? routeDests : dests).map((name, i, arr) => ({
      kind: arr.length > 1 ? `Destination ${i + 1}` : 'Destination',
      name,
    })),
    { kind: 'Return to', name: returnTo },
  ]
  const carrierCode = apiData?.CarrierCode || coverageOption.carrierCode
  const provider = COMPANIES.find((c) => c.carrierCode === carrierCode)
  const brand = CARRIER_BRAND_COLORS[carrierCode]
  const insurer =
    provider?.companyName ||
    issued.insurer?.name ||
    apiData?.CarrierCode ||
    coverageOption.carrierCode ||
    '—'
  const planName = plan?.CarrierPlanDesc?.trim() || issued.plan?.name || apiData?.ProductName || 'Travel insurance'
  const customer = apiData?.PolicyCustomerList?.[0]
  const lead = getPrincipal(travelersInfo)
  const recipient =
    [paymentBillingDetails?.first_name, paymentBillingDetails?.last_name].filter(Boolean).join(' ') ||
    [customer?.FirstName, customer?.LastName].filter(Boolean).join(' ') ||
    [lead?.firstName, lead?.lastName].filter(Boolean).join(' ') ||
    [issuedLead?.first_name, issuedLead?.last_name].filter(Boolean).join(' ')
  const email = paymentBillingDetails?.email || customer?.Email || lead?.email || ''
  const leadIdx = policies.findIndex((p) => p.isLead)
  const defaultIdx = leadIdx >= 0 ? leadIdx : 0
  const activeIdx = Math.min(selectedIdx ?? defaultIdx, Math.max(0, policies.length - 1))
  const active = policies[activeIdx]
  const activeGroups = groupsByPolicy[activeIdx] ?? []
  const policyNo = active.policyNo
  const coverNoteNo = active.coverNoteNo
  const proposalNumber = active.proposalNo
  const primaryRefLabel = policyNo === 'Pending' && coverNoteNo ? 'Cover note number' : 'Policy number'
  const primaryRefValue = policyNo === 'Pending' && coverNoteNo ? coverNoteNo : policyNo
  // Shared across every policy in this purchase.
  const isQrphPurchase = !!qrphPayment && qrphPayment.proposalNo === (proposalNo || issued.proposal_number || issued.lead_proposal_number)
  const paymentRef =
    issued.payment?.reference ||
    paymentSubmitResponse?.data?.merchant_transaction_id ||
    issued.external_reference ||
    (isQrphPurchase ? qrphPayment?.paymentId : '') ||
    ''
  const quotesTotal = policies.reduce((sum, p) => sum + p.premium, 0)
  const total = isMulti
    ? quotesTotal || Number(issued.premium?.amount) || Number(apiData?.DuePremium) || 0
    : active.premium || Number(apiData?.DuePremium) || 0
  const method = selectedPaymentBrand?.value || (isQrphPurchase ? 'QR Ph' : '—')
  const paidAt = fmtPaidAt(issued.payment?.paid_at || issued.issued_at || paymentSubmitResponse?.data?.timestamp)
  const dates = formatTripRange(departure, returning)

  // Single policy keeps the structured list from issued.travellers[]
  // (family / group / one traveller); multi-policy PDFs name just their own traveller.
  const singleTravellers: PolicyTravellerDoc[] | null =
    !isMulti && issued.travellers && issued.travellers.length > 0
      ? issued.travellers.map((t) => ({
          name: [t.first_name, t.last_name].filter(Boolean).join(' '),
          ageGroup: t.age_group ?? '—',
          certificateNumber: t.certificate_number ?? null,
          isLead: !!t.is_principal_applicant,
        }))
      : null

  // travellers: used in on-screen labels (always a string)
  const travellers = issuedTrip?.traveler_count
    ? formatTravelers(issuedTrip.traveler_count, 0)
    : formatTravelers(adults, children)
  const travellersLabel = isMulti ? formatTravelers(policies.length, 0) : travellers

  // Single policy: policy / cover note / proposal / payment.
  // Multi-policy: policy count is evident from traveller tabs and payment ref lives in the sidebar.
  const refs = isMulti
    ? []
    : [
        ...(policyNo !== 'Pending'
          ? [{ label: 'Policy number', value: policyNo, copyable: true }]
          : []),
        ...(coverNoteNo
          ? [{ label: 'Cover note number', value: coverNoteNo, copyable: true }]
          : []),
        ...(policyNo === 'Pending' && !coverNoteNo
          ? [{ label: 'Policy number', value: policyNo, copyable: false }]
          : []),
        { label: 'Proposal number', value: proposalNumber, copyable: true },
        ...(paymentRef ? [{ label: 'Payment reference', value: paymentRef, copyable: true }] : []),
      ]

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopyStatus(`${label} copied.`)
    } catch {
      setCopyStatus(`Could not copy the ${label.toLowerCase()}. Select it and copy manually.`)
    }
    window.setTimeout(() => setCopyStatus(''), 3000)
  }

  const payment = { reference: paymentRef || '—', total, paidAt, method }
  const baseDoc = {
    paymentRef: paymentRef || '—',
    planName,
    insurer,
    insurerLogoUrl: brand?.planCardLogo || brand?.cardLogoTight || provider?.image || plan?.LogoUrl || null,
    route: stops.map((s) => s.name).join(' - '),
    dates,
    duration: formatDays(days),
    payment,
  }

  // One cover-notes PDF per policy (= per traveller).
  const coverageDocFor = (i: number): PolicyDocData => {
    const p = policies[i]
    const partyRaw = (issued.party_type || travelDetails.partyType || 'individual').toLowerCase()
    const partyTypeLabel =
      partyRaw === 'family' ? 'Family' : partyRaw === 'group' ? 'Group' : 'Individual'
    const issuedDateStr = (() => {
      const d = issued.issued_at || issued.created_at ? new Date(issued.issued_at || issued.created_at!) : null
      if (!d || isNaN(d.getTime())) return '—'
      return d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Manila',
      })
    })()
    const rawTravs = isMulti
      ? issued.quotes?.[i]?.travellers ?? []
      : issued.travellers ?? []
    const detailedTravellers = rawTravs.map((t) => {
      const dob = t.date_of_birth ? new Date(t.date_of_birth) : null
      const dobStr =
        dob && !isNaN(dob.getTime())
          ? dob.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' })
          : '—'
      let ageStr = '—'
      if (dob && !isNaN(dob.getTime())) {
        if (!isNaN(departure.getTime())) {
          let age = departure.getFullYear() - dob.getFullYear()
          const m = departure.getMonth() - dob.getMonth()
          if (m < 0 || (m === 0 && departure.getDate() < dob.getDate())) age--
          ageStr = String(Math.max(0, age))
        } else {
          try {
            ageStr = String(calculateAge(dob))
          } catch {
            ageStr = '—'
          }
        }
      }
      const benName = t.beneficiary
        ? [t.beneficiary.first_name, t.beneficiary.last_name].filter(Boolean).join(' ')
        : ''
      const benText = benName
        ? t.beneficiary?.relationship
          ? `${benName} (${t.beneficiary.relationship})`
          : benName
        : '—'
      return {
        name: [t.first_name, t.middle_name, t.last_name].filter(Boolean).join(' ') || '—',
        role: t.age_group || 'Adult',
        isPrincipal: !!t.is_principal_applicant,
        dateOfBirth: dobStr,
        ageAtTripStart: ageStr,
        beneficiary: benText,
      }
    })
    const holderName = isMulti ? p.travellerName : recipient
    const leadT = rawTravs.find((t) => t.is_principal_applicant) || rawTravs[0]
    const contactPhone = (leadT?.mobile as string | undefined) || customer?.Mobile || lead?.mobileNumber || '—'
    const contactEmail = (leadT?.email as string | undefined) || email || '—'
    const addr = leadT?.address
    const contactAddr =
      [addr?.line1, addr?.line2, addr?.city, addr?.province, addr?.postal_code].filter(Boolean).join(', ') ||
      [customer?.AddressLine1, customer?.City, customer?.AddrProvince].filter(Boolean).join(', ') ||
      '—'
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://oneinsurance.shop'
    const coverNoteUrl = p.coverNoteNo
      ? `${origin}/${agentCode}/travel-insurance/cover-note/${encodeURIComponent(p.coverNoteNo)}`
      : null

    return {
      ...baseDoc,
      policyNo: p.policyNo,
      proposalNo: p.proposalNo,
      coverNoteNo: p.coverNoteNo,
      coverNoteUrl,
      partyType: partyTypeLabel,
      issuedDate: issuedDateStr,
      policyHolder: `${holderName || '—'} · Also an insured traveller`,
      phone: contactPhone,
      email: contactEmail,
      address: contactAddr,
      detailedTravellers,
      ...(isMulti && total > 0 ? { groupTotal: total } : {}),
      travellers: isMulti
        ? [{ name: p.travellerName, ageGroup: p.ageGroup, certificateNumber: p.certificateNumber, isLead: p.isLead }]
        : (singleTravellers ?? travellers),
      recipient: holderName,
      groups: groupsByPolicy[i] ?? [],
      premium: p.premium || total,
      certificateNumbers: isMulti
        ? p.certificateNumber
          ? [p.certificateNumber]
          : undefined
        : singleTravellers?.map((t) => t.certificateNumber).filter((n): n is string => !!n),
    }
  }

  // ONE acknowledgement receipt for the whole purchase (common payment reference).
  const receiptDoc: PolicyDocData = {
    ...baseDoc,
    policyNo: policies[0].policyNo,
    proposalNo: policies[0].proposalNo,
    proposalNos: policies.map((p) => p.proposalNo),
    travellers: travellersLabel,
    recipient,
    groups: [],
    total,
    ...(isMulti
      ? {
          group: {
            policies: policies.map((p) => ({ policyNo: p.policyNo, premium: p.premium, travellerName: p.travellerName })),
            total,
          },
        }
      : {}),
  }

  const runDownload = async (key: string, task: (m: typeof import('@/utils/generate-policy-pdfs')) => Promise<void>) => {
    setBusy(key)
    setPdfError('')
    try {
      await task(await import('@/utils/generate-policy-pdfs'))
    } catch (err) {
      console.error('Policy PDF failed:', err)
      setPdfError('We could not create the PDF. Please try again.')
    } finally {
      setBusy(null)
    }
  }
  const downloadCoverage = (i: number) => runDownload(`coverage-${i}`, (m) => m.downloadCoverageSummary(coverageDocFor(i)))
  const downloadReceipt = () => runDownload('receipt', (m) => m.downloadReceipt(receiptDoc))
  const downloadAll = () =>
    runDownload('all', async (m) => {
      for (let i = 0; i < policies.length; i++) await m.downloadCoverageSummary(coverageDocFor(i))
    })

  const buyNew = () => {
    useTravelInsuranceStore.getState().resetForm()
    useFullQuoteResponseStore.getState().resetApiResponse()
    idFilesStore.clear()
    router.push(`/${agentCode}/travel-insurance`)
  }

  const downloadCls =
    'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-sm font-semibold text-white hover:bg-[#00552e] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#006838]'

  return (
    <main id="main" data-issued-page className="travel-results w-full">
      <div className="w-full mx-auto max-w-7xl">
        <section className="issued-confirmation" aria-labelledby="issued-title">
          <div className="issued-confirmation__icon">
            <FileCheck2 className="size-7" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="issued-eyebrow">
              Payment complete · Policy issued
              {!isMulti && primaryRefValue !== 'Pending' ? ` · ${primaryRefLabel}: ${primaryRefValue}` : ''}
            </p>
            <h1 id="issued-title" className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Your journey is covered.
            </h1>
            <p className="issued-muted mt-3 max-w-2xl text-base leading-7">
              Your travel insurance policy has been issued. Keep your coverage details and payment receipt together,
              wherever you go.
            </p>
            {email && (
              <div className="issued-email mt-5">
                <Mail className="size-5 shrink-0" aria-hidden />
                <p>
                  The official eCOC is sent to <strong className="font-semibold">{email}</strong>.
                </p>
              </div>
            )}
          </div>
        </section>

        {refs.length > 0 && (
          <div
            className={cn(
              'issued-references',
              refs.length === 2 && 'issued-references--two',
              refs.length === 4 && 'issued-references--four'
            )}
            aria-label="Policy and payment references"
          >
            {refs.map((r) => (
              <div key={r.label} className="issued-reference">
                <div className="min-w-0">
                  <p className="issued-muted text-xs">{r.label}</p>
                  <p className="mt-2 select-all break-all text-sm font-semibold">{r.value}</p>
                </div>
                {r.copyable && (
                  <button
                    type="button"
                    onClick={() => copy(r.value, r.label)}
                    aria-label={`Copy ${r.label.toLowerCase()}`}
                    className="issued-copy"
                  >
                    Copy
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <p role="status" aria-live="polite" className="issued-copy-status text-sm">
          {copyStatus}
        </p>

        <div className="issued-layout">
          <div className="min-w-0 space-y-6">
            <section className="travel-applicant-card issued-documents" aria-labelledby="documents-title">
              <div className="issued-section-top">
                <div>
                  <h2 id="documents-title" className="text-xl font-semibold">
                    {isMulti ? 'Your policies' : 'Your policy & documents'}
                  </h2>
                  <p className="issued-muted mt-1 text-sm leading-6">
                    {isMulti
                      ? `Select a traveller to view their policy numbers, cover note, and benefits.`
                      : 'View your cover note, download your PDF, and review your benefits.'}
                  </p>
                </div>
                {isMulti ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={downloadAll}
                    className="issued-policies__all shrink-0"
                  >
                    <Download className="size-4" aria-hidden />
                    {busy === 'all' ? 'Preparing PDFs…' : `Download all (${policies.length})`}
                  </button>
                ) : (
                  <span className="issued-badge">Ready to download</span>
                )}
              </div>

              {isMulti && (
                <div
                  role="tablist"
                  aria-label="Choose a traveller policy"
                  className={cn(
                    'mt-5 grid gap-1 rounded-lg border border-[var(--plan-border,#dfe7df)] bg-[var(--plan-subtle,#f1f2f0)] p-1 dark:border-[#3d4140] dark:bg-[#303232]',
                    policies.length >= 5
                      ? 'grid-cols-1'
                      : policies.length === 2
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : policies.length === 3
                          ? 'grid-cols-1 sm:grid-cols-3'
                          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                  )}
                >
                  {policies.map((p, i) => {
                    const selected = i === activeIdx
                    return (
                      <button
                        key={p.key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls="issued-coverage"
                        onClick={() => setSelectedIdx(i)}
                        className={cn(
                          'flex min-h-14 w-full flex-col items-start justify-center rounded-md px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#006838]',
                          selected
                            ? 'bg-white text-[var(--text-main)] shadow-xs ring-1 ring-[#dfe7df] dark:bg-[#262828] dark:ring-[#3d4140]'
                            : 'text-[var(--text-sub)] hover:bg-white/60 dark:hover:bg-[#262828]/60'
                        )}
                      >
                        <span
                          className={cn(
                            'w-full truncate text-sm font-semibold',
                            selected
                              ? 'text-[#006838] dark:text-[#d0e3c8]'
                              : 'text-[var(--text-main)]'
                          )}
                        >
                          {p.travellerName}
                        </span>
                        <span className="mt-0.5 text-xs text-[var(--text-sub)]">
                          {p.isLead ? 'Principal' : `Traveller ${i + 1}`} · {p.ageGroup}
                          {p.premium > 0 ? ` · ₱${money(p.premium)}` : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              <section id="issued-coverage" aria-labelledby="coverage-title" className="mt-6">
                {isMulti && (
                  <div className="rounded-lg border border-[var(--plan-border,#dfe7df)] bg-[var(--plan-subtle,#f1f2f0)]/50 p-4 dark:border-[#3d4140] dark:bg-[#303232]/40">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="min-w-0">
                        <p className="issued-muted text-xs">Policy number</p>
                        <div className="mt-1 flex items-center gap-2">
                          <p className="select-all break-all text-sm font-semibold">{policyNo}</p>
                          <button
                            type="button"
                            onClick={() => copy(policyNo, `Policy number for ${active.travellerName}`)}
                            aria-label={`Copy policy number for ${active.travellerName}`}
                            className="issued-copy issued-copy--inline shrink-0"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                      {coverNoteNo && (
                        <div className="min-w-0">
                          <p className="issued-muted text-xs">Cover note number</p>
                          <div className="mt-1 flex items-center gap-2">
                            <p className="select-all break-all text-sm font-semibold">{coverNoteNo}</p>
                            <button
                              type="button"
                              onClick={() => copy(coverNoteNo, `Cover note number for ${active.travellerName}`)}
                              aria-label={`Copy cover note number for ${active.travellerName}`}
                              className="issued-copy issued-copy--inline shrink-0"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="issued-muted text-xs">Proposal number</p>
                        <div className="mt-1 flex items-center gap-2">
                          <p className="select-all break-all text-sm font-semibold">{proposalNumber}</p>
                          <button
                            type="button"
                            onClick={() => copy(proposalNumber, `Proposal number for ${active.travellerName}`)}
                            aria-label={`Copy proposal number for ${active.travellerName}`}
                            className="issued-copy issued-copy--inline shrink-0"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {coverNoteNo && (
                    <Link
                      href={`${base}/cover-note/${encodeURIComponent(coverNoteNo)}`}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-[#006838] px-4 py-2.5 text-sm font-semibold text-[#006838] hover:bg-[#e2eddb] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#006838] dark:border-[#d0e3c8] dark:text-[#d0e3c8] dark:hover:bg-[#303b32]"
                    >
                      View cover note (Web)
                      <ArrowUpRight className="size-4" aria-hidden />
                    </Link>
                  )}
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => downloadCoverage(activeIdx)}
                    className={cn(downloadCls, 'w-auto flex-1')}
                  >
                    <FileCheck2 className="size-5" aria-hidden />
                    {busy === `coverage-${activeIdx}`
                      ? 'Preparing PDF…'
                      : 'Download cover note (PDF)'}
                  </button>
                  {active.certificateUrl && (
                    <a
                      href={active.certificateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open eCOC for ${active.travellerName}, opens in new tab`}
                      className="issued-policy__ecoc"
                    >
                      eCOC
                      <ArrowUpRight className="size-4" aria-hidden />
                    </a>
                  )}
                </div>
                <p className="issued-muted mt-2 text-xs leading-5">
                  Sample PDF · The official eCOC is delivered by email.
                </p>

                <hr className="my-6 border-[#dfe7df] dark:border-[#3d4140]" />

                <div className="issued-document-heading mt-0 border-t-0 pt-0">
                  <p className="issued-eyebrow">{insurer}</p>
                  <h3 id="coverage-title" className="mt-1 text-2xl font-semibold">
                    {planName}
                  </h3>
                  <p className="issued-muted mt-1 text-sm">Travel insurance · {isMulti ? active.travellerName : travellersLabel}</p>
                </div>

                <dl className="issued-facts">
                  <div>
                    <dt>{isMulti ? 'Insured traveller' : 'Recipient'}</dt>
                    <dd>{(isMulti ? active.travellerName : recipient) || '—'}</dd>
                  </div>
                  <div>
                    <dt>Coverage period</dt>
                    <dd>{dates}</dd>
                  </div>
                  <div>
                    <dt>Trip route</dt>
                    <dd>{baseDoc.route}</dd>
                  </div>
                  <div>
                    <dt>Travellers</dt>
                    <dd>{isMulti ? '1 traveller (this policy)' : travellers}</dd>
                  </div>
                  <div>
                    <dt>{isMulti ? 'Premium for this policy' : 'Total premium paid'}</dt>
                    <dd>₱{money(isMulti ? active.premium : total)}</dd>
                  </div>
                </dl>

                <div className="issued-benefits-heading">
                  <h4 className="font-semibold">Benefits and limits</h4>
                  <span className="issued-muted text-xs">Amounts in PHP unless stated</span>
                </div>
                {activeGroups.map((g) => (
                  <details key={g.title} open className="issued-benefit-group">
                    <summary>
                      <h5 className="font-semibold">{g.title}</h5>
                      <ChevronDown className="size-4 shrink-0" aria-hidden />
                    </summary>
                    <div>
                      <dl>
                        {g.rows.map((r, i) => (
                          <div key={i} className="issued-benefit-row">
                            <dt>{r.label}</dt>
                            <dd className="font-semibold">
                              {r.value}
                              {r.note && <span className="travel-benefit-note">{r.note}</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </details>
                ))}
                {activeGroups.length > 0 && <KeyConditions />}
                {!activeGroups.length && (
                  <p className="issued-muted text-sm">Benefit details are listed in your policy wording.</p>
                )}

                <div className="issued-document-note">
                  <CircleHelp className="mt-0.5 size-5 shrink-0" aria-hidden />
                  <p>
                    This summary is for easy reference. The insurer’s official eCOC and policy wording govern your
                    cover. Conditions and exclusions apply.
                  </p>
                </div>
              </section>

              {pdfError && (
                <p role="alert" className="mt-3 text-sm text-[#b91c1c] dark:text-[#fca5a5]">
                  {pdfError}
                </p>
              )}
            </section>

            {/* ── Insurer documents ── */}
            <InsurerDocuments
              certUrl={issued.certificate_url ?? null}
              invoiceUrl={issued.invoice_url ?? null}
              insurer={insurer}
              policyNo={policyNo}
              email={email}
              hideCert={isMulti}
            />
          </div>

          <aside className="issued-sidebar" aria-label="Your trip and payment summary">
            <section className="travel-applicant-card issued-trip">
              <p className="issued-eyebrow">Your insured trip</p>
              <ol aria-label="Travel route" className="m-0 mt-5 mb-6 list-none p-0">
                {stops.map((stop, i) => {
                  const isFirst = i === 0
                  const isLast = i === stops.length - 1
                  return (
                    <li key={`${stop.kind}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
                      {!isLast && (
                        <span
                          aria-hidden
                          className="absolute top-5 left-[7px] h-[calc(100%-12px)] w-0.5 bg-[#c7d4c9] dark:bg-[#565c58]"
                        />
                      )}
                      <span
                        aria-hidden
                        className={cn(
                          'relative mt-1 size-4 shrink-0 rounded-full border-2 border-[#006838] dark:border-[#d0e3c8]',
                          isFirst || isLast
                            ? 'bg-[#006838] dark:bg-[#d0e3c8]'
                            : 'bg-white dark:bg-[#262828]'
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--text-sub)] dark:text-[var(--text-sub)]">{stop.kind}</p>
                        <p className="text-base font-semibold break-words">{stop.name}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
              <dl className="issued-trip-facts">
                <div>
                  <dt>Travel dates</dt>
                  <dd>{dates}</dd>
                </div>
                <div>
                  <dt>Duration</dt>
                  <dd>{formatDays(days)}</dd>
                </div>
                <div>
                  <dt>Travellers</dt>
                  <dd>{travellersLabel}</dd>
                </div>
                <div>
                  <dt>Insurer</dt>
                  <dd>{insurer}</dd>
                </div>
              </dl>
              <div className="issued-paid">
                <div className="flex items-center justify-between gap-3">
                  <span className="issued-muted text-sm">Total premium paid</span>
                  <span className="issued-badge">Paid</span>
                </div>
                <p className="mt-2 text-3xl font-semibold tracking-tight">₱{money(total)}</p>

                {paymentRef && (
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--plan-border,#dfe7df)] pt-3 dark:border-[#3d4140]">
                    <div className="min-w-0">
                      <p className="issued-muted text-xs">Payment reference</p>
                      <p className="mt-0.5 select-all break-all text-xs font-semibold">{paymentRef}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(paymentRef, 'Payment reference')}
                      aria-label="Copy payment reference"
                      className="issued-copy issued-copy--inline shrink-0 text-xs"
                    >
                      Copy
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={downloadReceipt}
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-[#006838] px-4 py-2.5 text-sm font-semibold text-[#006838] hover:bg-[#e2eddb] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#006838] dark:border-[#d0e3c8] dark:text-[#d0e3c8] dark:hover:bg-[#303b32]"
                >
                  {busy === 'receipt' ? 'Preparing receipt…' : 'Acknowledgement receipt (PDF)'}
                </button>
                {isMulti && (
                  <p className="issued-muted mt-2 text-center text-xs">
                    One shared receipt covering all {policies.length} policies.
                  </p>
                )}
              </div>
            </section>
            <section className="issued-next">
              <h2 className="font-semibold">Before you travel</h2>
              <p className="issued-muted mt-2 text-base leading-7">
                Save your documents offline and check your emailed eCOC for the insurer’s assistance and claims contact
                details.
              </p>
              <button
                type="button"
                onClick={buyNew}
                className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#006838] underline-offset-4 hover:underline dark:text-[#d0e3c8]"
              >
                Buy new travel insurance
                <ArrowUpRight className="size-4" aria-hidden />
              </button>
            </section>
          </aside>
        </div>
      </div>
    </main>
  )
}
