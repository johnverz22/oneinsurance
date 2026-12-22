'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowUpRight, ChevronDown, CircleHelp, Clock, CreditCard, Download, FileCheck2, FileText, FileX, Mail, Receipt } from 'lucide-react'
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
import { formatDays, formatTravelers, formatTripRange, getTripDays, countryLabel } from '@/utils/trip-summary'
import { formatAmount as money } from '@/utils/currency'
import type { PolicyDocData, PolicyTravellerDoc } from '@/utils/generate-policy-pdfs'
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

type Doc = 'coverage' | 'receipt'

type BenefitGroup = { title: string; rows: { label: string; value: string; note?: string }[] }

/**
 * One issued policy. Individual party type with N travellers issues N policies
 * (one quote / proposal / policy number / eCOC each) under ONE shared payment.
 */
type IssuedPolicy = {
  key: string
  policyNo: string
  proposalNo: string
  travellerName: string
  ageGroup: string
  isLead: boolean
  certificateNumber: string | null
  certificateUrl: string | null
  premium: number
  /** Add-on codes chosen for this traveller; null = unknown (use every chosen add-on). */
  addonCodes: string[] | null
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
  /** Multi-policy issuance: each policy carries its own eCOC link, so the lead-only card is hidden. */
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

  const [doc, setDoc] = useState<Doc>('coverage')
  const [activeIdx, setActiveIdx] = useState(0)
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
          key: q.proposal_number || q.policy_no || `policy-${i}`,
          policyNo: q.policy_no || 'Pending',
          proposalNo: q.proposal_number || '—',
          travellerName: name || `Traveller ${i + 1}`,
          ageGroup: t?.age_group ?? '—',
          isLead: leadProposal ? q.proposal_number === leadProposal : !!t?.is_principal_applicant || i === 0,
          certificateNumber: t?.certificate_number ?? null,
          certificateUrl: q.certificate_url ?? null,
          premium: Number(q.premium?.amount ?? 0),
          addonCodes: t?.selected_addons ?? info?.selectedAddons ?? null,
        }
      })
    }

    const t = issued.travellers?.find((x) => x.is_principal_applicant) || issued.travellers?.[0]
    return [
      {
        key: 'policy-0',
        policyNo: issued.policy_no || 'Pending',
        proposalNo:
          proposalNo || issued.proposal_number || issued.lead_proposal_number || '',
        travellerName: fullName(t),
        ageGroup: t?.age_group ?? '—',
        isLead: true,
        certificateNumber: t?.certificate_number ?? null,
        certificateUrl: issued.certificate_url ?? null,
        premium: Number(issued.premium?.amount) || Number(apiData?.DuePremium) || 0,
        addonCodes: null,
      },
    ]
  }, [issued, travelersInfo, proposalNo, apiData?.DuePremium])

  const isMulti = policies.length > 1

  // Benefits can differ per traveller (add-ons), so build the groups per policy.
  const groupsByPolicy = useMemo<BenefitGroup[][]>(() => {
    const allCodes = new Set(travelersInfo.flatMap((t) => t.selectedAddons ?? []))
    const build = (chosenCodes: Set<string>): BenefitGroup[] => {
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

      // Fallback: build benefit groups from issued.coverages[] when plan is absent (e.g. recovered session)
      const rawCoverages = (issued as { coverages?: Array<Record<string, unknown>> } | undefined)?.coverages
      if (!Array.isArray(rawCoverages) || rawCoverages.length === 0) return []

      const byCategory = new Map<string, { label: string; value: string; note?: string }[]>()
      const addonRows: { label: string; value: string; note?: string }[] = []

      for (const c of rawCoverages) {
        if (c.is_included === false) continue
        const label = typeof c.name === 'string' ? c.name.trim() : ''
        if (!label) continue
        const lim = c.limit as { notes?: unknown; amount?: unknown; sub_limit_amount?: unknown } | string | undefined
        let value = 'Included'
        if (lim && typeof lim === 'object') {
          const notes = typeof lim.notes === 'string' && lim.notes.trim() && lim.notes.trim() !== '0' ? lim.notes.trim() : ''
          const amt = lim.amount ?? lim.sub_limit_amount
          const num = typeof amt === 'number' ? amt : typeof amt === 'string' ? Number(amt.replace(/,/g, '')) : NaN
          value = notes || (Number.isFinite(num) && num > 0 ? `₱${num.toLocaleString('en-PH', { maximumFractionDigits: 2 })}` : 'Included')
        } else if (typeof lim === 'string' && lim.trim()) {
          value = lim.trim() === '0' ? '—' : lim.trim()
        }

        if (c.addon_code || c.insurer_addon_code) {
          addonRows.push({ label, value })
        } else {
          const cat = (typeof c.category === 'string' && c.category.trim()) || 'Benefits'
          const list = byCategory.get(cat) ?? []
          list.push({ label, value })
          byCategory.set(cat, list)
        }
      }

      const result = Array.from(byCategory, ([title, rows]) => ({ title, rows }))
      if (addonRows.length) result.push({ title: 'Selected add-ons', rows: addonRows })
      return result
    }

    const list = policies.length ? policies : [null]
    return list.map((p) => build(p?.addonCodes ? new Set(p.addonCodes) : allCodes))
  }, [plan, travelersInfo, issued, policies])

  // The issue-quote response is the source of truth — a policy exists once
  // the IGW returns a policy_no. We deliberately do NOT cross-check against
  // apiData.ProposalNo: the quote store can hold a stale/absent proposal in
  // recovered sessions while the issued payload is always authoritative.
  const hasPolicy = !!(issued && (issued.policy_no || issued.quotes?.some((q) => q.policy_no)))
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
  const active = policies[Math.min(activeIdx, policies.length - 1)]
  const activeGroups = groupsByPolicy[Math.min(activeIdx, groupsByPolicy.length - 1)] ?? []
  const policyNo = active.policyNo
  const proposalNumber = active.proposalNo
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

  // Single policy: policy / proposal / payment. Multi: policy numbers live in
  // the per-traveller list, so the strip shows the shared payment reference.
  const refs = isMulti
    ? [
        { label: 'Policies issued', value: `${policies.length} policies`, copyable: false },
        ...(paymentRef ? [{ label: 'Payment reference', value: paymentRef, copyable: true }] : []),
      ]
    : [
        { label: 'Policy number', value: policyNo, copyable: true },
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
    return {
      ...baseDoc,
      policyNo: p.policyNo,
      proposalNo: p.proposalNo,
      travellers: isMulti
        ? [{ name: p.travellerName, ageGroup: p.ageGroup, certificateNumber: p.certificateNumber, isLead: p.isLead }]
        : (singleTravellers ?? travellers),
      recipient: isMulti ? p.travellerName : recipient,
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
            <p className="issued-eyebrow">Payment complete · Policy issued</p>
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

        <div className={cn('issued-references', refs.length === 2 && 'issued-references--two')} aria-label="Policy and payment references">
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
        <p role="status" aria-live="polite" className="issued-copy-status text-sm">
          {copyStatus}
        </p>

        {/* ── One policy per traveller (individual party type, N travellers = N policies) ── */}
        {isMulti && (
          <section className="issued-policies" aria-labelledby="issued-policies-title">
            <div className="issued-policies__header">
              <div>
                <h2 id="issued-policies-title" className="text-xl font-semibold">
                  Your policies
                </h2>
                <p className="issued-muted mt-2 text-base leading-6">
                  Each traveller has their own policy and cover notes. All {policies.length} policies share one payment
                  and one acknowledgement receipt.
                </p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={downloadAll}
                className="issued-policies__all"
              >
                <Download className="size-4" aria-hidden />
                {busy === 'all' ? 'Preparing PDFs…' : `Download all ${policies.length} cover notes`}
              </button>
            </div>
            <ul className="issued-policies__list">
              {policies.map((p, i) => (
                <li key={p.key} className="issued-policy">
                  <div className="issued-policy__who">
                    <p className="text-base font-semibold break-words">
                      {p.travellerName}
                      {p.isLead && <span className="issued-badge ml-2 align-middle">Lead</span>}
                    </p>
                    <p className="issued-muted mt-1 text-xs">
                      Traveller {i + 1} · {p.ageGroup}
                      {p.premium > 0 && <> · ₱{money(p.premium)}</>}
                    </p>
                  </div>
                  <div className="issued-policy__ref">
                    <p className="issued-muted text-xs">Policy number</p>
                    <p className="mt-1 select-all break-all text-sm font-semibold">{p.policyNo}</p>
                    <button
                      type="button"
                      onClick={() => copy(p.policyNo, `Policy number for ${p.travellerName}`)}
                      aria-label={`Copy policy number for ${p.travellerName}`}
                      className="issued-copy issued-copy--inline"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="issued-policy__ref">
                    <p className="issued-muted text-xs">Proposal number</p>
                    <p className="mt-1 select-all break-all text-sm font-semibold">{p.proposalNo}</p>
                    <button
                      type="button"
                      onClick={() => copy(p.proposalNo, `Proposal number for ${p.travellerName}`)}
                      aria-label={`Copy proposal number for ${p.travellerName}`}
                      className="issued-copy issued-copy--inline"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="issued-policy__actions">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => downloadCoverage(i)}
                      aria-label={`Download cover notes PDF for ${p.travellerName}`}
                      className="issued-policy__pdf"
                    >
                      <FileCheck2 className="size-4" aria-hidden />
                      {busy === `coverage-${i}` ? 'Preparing…' : 'Cover notes (PDF)'}
                    </button>
                    {p.certificateUrl && (
                      <a
                        href={p.certificateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open eCOC for ${p.travellerName}, opens in new tab`}
                        className="issued-policy__ecoc"
                      >
                        eCOC
                        <ArrowUpRight className="size-4" aria-hidden />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ── Insurer documents ── */}
        <InsurerDocuments
          certUrl={issued.certificate_url ?? null}
          invoiceUrl={issued.invoice_url ?? null}
          insurer={insurer}
          policyNo={policyNo}
          email={email}
          hideCert={isMulti}
        />

        <div className="issued-layout">
          <section className="travel-applicant-card issued-documents" aria-labelledby="documents-title">
            <div className="issued-section-top">
              <div>
                <h2 id="documents-title" className="text-xl font-semibold">
                  Your documents
                </h2>
                <p className="issued-muted mt-2 text-base leading-6">View your cover and keep a copy for your records.</p>
              </div>
              <span className="issued-badge">Ready to download</span>
            </div>

            <div className="issued-document-switch" role="group" aria-label="Choose a document">
              {(
                [
                  ['coverage', 'Coverage & benefits', FileCheck2, 'issued-coverage'],
                  ['receipt', 'Acknowledgement receipt', CreditCard, 'issued-receipt'],
                ] as const
              ).map(([key, label, Icon, controls]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDoc(key)}
                  aria-pressed={doc === key}
                  aria-controls={controls}
                  className={`issued-document-button${doc === key ? ' is-selected' : ''}`}
                >
                  <Icon className="size-5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>

            {doc === 'coverage' ? (
              <section id="issued-coverage" aria-labelledby="coverage-title">
                <div className="issued-document-heading">
                  <p className="issued-eyebrow">{insurer}</p>
                  <h3 id="coverage-title" className="mt-2 text-2xl font-semibold">
                    {planName}
                  </h3>
                  <p className="issued-muted mt-2 text-sm">Travel insurance · {travellersLabel}</p>
                </div>
                {isMulti && (
                  <div className="issued-policy-tabs" role="group" aria-label="Choose a policy">
                    {policies.map((p, i) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setActiveIdx(i)}
                        aria-pressed={i === activeIdx}
                        className={cn('issued-policy-tab', i === activeIdx && 'is-selected')}
                      >
                        {p.travellerName}
                      </button>
                    ))}
                  </div>
                )}
                <dl className="issued-facts">
                  <div>
                    <dt>{isMulti ? 'Insured traveller' : 'Recipient'}</dt>
                    <dd>{(isMulti ? active.travellerName : recipient) || '—'}</dd>
                  </div>
                  {isMulti && (
                    <>
                      <div>
                        <dt>Policy number</dt>
                        <dd>{policyNo}</dd>
                      </div>
                      <div>
                        <dt>Proposal number</dt>
                        <dd>{proposalNumber}</dd>
                      </div>
                    </>
                  )}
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
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => downloadCoverage(Math.min(activeIdx, policies.length - 1))}
                  className={downloadCls}
                >
                  <FileCheck2 className="size-5" aria-hidden />
                  {busy === `coverage-${activeIdx}`
                    ? 'Preparing PDF…'
                    : isMulti
                      ? `Download cover notes for ${active.travellerName} (PDF)`
                      : 'Download cover notes (PDF)'}
                </button>
                <p className="issued-muted mt-3 text-center text-xs leading-5">
                  The official eCOC is delivered by email and shown in the insurer documents section above.
                </p>
              </section>
            ) : (
              <section id="issued-receipt" aria-labelledby="receipt-title">
                <div className="issued-receipt-heading">
                  <div>
                    <p className="issued-eyebrow">Payment confirmation</p>
                    <h3 id="receipt-title" className="mt-2 text-2xl font-semibold">
                      Acknowledgement receipt
                    </h3>
                    {paymentRef && <p className="issued-muted mt-2 break-all text-sm">{paymentRef}</p>}
                  </div>
                  <span className="issued-badge">Paid</span>
                </div>
                <dl className="issued-facts">
                  <div>
                    <dt>Received from</dt>
                    <dd>{recipient || '—'}</dd>
                  </div>
                  <div>
                    <dt>Payment date</dt>
                    <dd>{paidAt}</dd>
                  </div>
                  <div>
                    <dt>Payment method</dt>
                    <dd>{method}</dd>
                  </div>
                  <div>
                    <dt>Payment reference</dt>
                    <dd>{paymentRef || '—'}</dd>
                  </div>
                  <div>
                    <dt>{isMulti ? 'Policy numbers' : 'Policy number'}</dt>
                    <dd>{isMulti ? policies.map((p) => p.policyNo).join(', ') : policyNo}</dd>
                  </div>
                  {isMulti && (
                    <div>
                      <dt>Proposal numbers</dt>
                      <dd>{policies.map((p) => p.proposalNo).join(', ')}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Currency</dt>
                    <dd>PHP · Philippine peso</dd>
                  </div>
                </dl>
                {isMulti ? (
                  policies.map((p) => (
                    <div key={p.key} className="issued-receipt-line">
                      <div>
                        <h4 className="font-semibold">{p.travellerName}</h4>
                        <p className="issued-muted mt-2 text-base leading-6">
                          {planName} · Policy {p.policyNo}
                          <br />
                          {dates}
                        </p>
                      </div>
                      <span className="whitespace-nowrap font-semibold">₱{money(p.premium)}</span>
                    </div>
                  ))
                ) : (
                  <div className="issued-receipt-line">
                    <div>
                      <h4 className="font-semibold">Travel insurance premium</h4>
                      <p className="issued-muted mt-2 text-base leading-6">
                        {planName}
                        <br />
                        {dates} · {travellers}
                      </p>
                    </div>
                    <span className="whitespace-nowrap font-semibold">₱{money(total)}</span>
                  </div>
                )}
                <div className="issued-receipt-total">
                  <span className="text-base font-semibold">Total amount received</span>
                  <strong className="text-3xl tracking-tight">₱{money(total)}</strong>
                </div>
                <div className="issued-document-note">
                  <CircleHelp className="mt-0.5 size-5 shrink-0" aria-hidden />
                  <p>This acknowledgement records payment. It does not replace the insurer’s invoice or your eCOC.</p>
                </div>
                <button type="button" disabled={busy !== null} onClick={downloadReceipt} className={downloadCls}>
                  <CreditCard className="size-5" aria-hidden />
                  {busy === 'receipt' ? 'Preparing PDF…' : 'Download acknowledgement receipt (PDF)'}
                </button>
              </section>
            )}
            {pdfError && (
              <p role="alert" className="mt-3 text-sm text-[#b91c1c] dark:text-[#fca5a5]">
                {pdfError}
              </p>
            )}
          </section>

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
                <p className="mt-3 text-3xl font-semibold tracking-tight">₱{money(total)}</p>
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
