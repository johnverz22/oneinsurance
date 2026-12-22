'use client'

import { Suspense, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  Loader2,
  Mail,
  Phone,
  PlaneTakeoff,
  RefreshCw,
  Users,
} from 'lucide-react'
import { Header } from '@/components/layout/header'
import { IssuanceProgressTracker, IssuanceStepper } from '@/components/travel-insurance/issuance-tracker'
import { IssueQuoteError, useIssueQuoteRequest } from '@/app/data/mutations/issue-quote-request'
import { usePaymentSync } from '@/app/data/mutations/payment'
import { useFullQuoteResponseStore, useTravelInsuranceStore } from '@/store/travel-insurance-store'
import { selectCoveredCounts } from '@/store/travel-selectors'
import { getLeftOutTravellerIndices } from '@/utils/travel/plan-view-model'
import { InsurerLogo } from '@/components/travel-insurance/insurer-logo'
import { resolveInsurerLogo, type ResolvedInsurerLogo } from '@/utils/travel/insurer-logo'
import { COMPANIES, CARRIER_BRAND_COLORS } from '@/constants/companies'
import { groupPlanBenefits } from '@/utils/travel-benefits-helpers'
import { formatTripRange, getTripDays, countryLabel } from '@/utils/trip-summary'
import { formatAmount } from '@/utils/currency'
import { getPrincipal } from '@/utils/traveller-form'
import { cn } from '@/lib/utils'
import { resolveAgentCode } from '@/lib/agent-code'
import { resolveOiStreamUrl } from '@/lib/oi-stream'
import { hydrateCompletedFromResume } from '@/utils/proposal-loader'

type Stage = 'verifying' | 'issuing' | 'pending' | 'rejected' | 'unknown' | 'issueError' | 'groupProcessing' | 'issueUnconfirmed' | 'noPayment' | 'noSession'

const GROUP_PROCESSING_CODES = new Set([
  'issue_in_progress',
  'request_in_progress',
  'payment_underpaid',
  'partially_issued',
])

// DLT can take a while to record the payment — keep polling for ~90s
// before falling back to the manual "Check payment status" button.
const POLL_ATTEMPTS = 30
const POLL_DELAY_MS = 3000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function PolicyIssuancePage() {
  return (
    <Suspense fallback={null}>
      <IssuanceRoute />
    </Suspense>
  )
}

function IssuanceRoute() {
  const params = useParams()
  const agentCode = resolveAgentCode(params['agent-code'] as string)
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  if (!hydrated) {
    return (
      <>
        <Header agentCode={agentCode} cta={null} />
        <main id="main" className="travel-results travel-issuance-main" aria-busy="true">
          <div className="travel-applicant-card travel-issuance-card h-80 animate-pulse" />
        </main>
      </>
    )
  }
  return <IssuanceContent agentCode={agentCode} />
}

function IssuanceContent({ agentCode }: { agentCode: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const base = `/${agentCode}/travel-insurance`

  const apiData = useFullQuoteResponseStore((s) => s.apiResponse.data)
  const plan = useTravelInsuranceStore((s) => s.coverageOption.selectedPlan)
  const coverageOption = useTravelInsuranceStore((s) => s.coverageOption)
  const travelDetails = useTravelInsuranceStore((s) => s.travelDetails)
  const travelersInfo = useTravelInsuranceStore((s) => s.travelersInfo)
  const billing = useTravelInsuranceStore((s) => s.paymentBillingDetails)
  const submitted = useTravelInsuranceStore((s) => s.paymentSubmitResponse)
  const issued = useTravelInsuranceStore((s) => s.issueQuoteResponse)
  const selectedPaymentBrand = useTravelInsuranceStore((s) => s.selectedPaymentBrand)
  const qrphPayment = useTravelInsuranceStore((s) => s.qrphPayment)
  const proposalNo = apiData?.ProposalNo

  const returnTxn = searchParams.get('txn') || searchParams.get('reference_id')
  const returnStatus = searchParams.get('status') || (searchParams.get('reference_id') ? 'success' : null)
  const sourceParam = searchParams.get('source')
  const isQrph = sourceParam === 'qrph' || (!returnTxn && !!proposalNo && qrphPayment?.proposalNo === proposalNo)
  // `paid=1`: the resumption check already confirmed payment server-side
  // (paid_not_issued) — skip DLT sync and go straight to issuance.  There may
  // be no local merchant_transaction_id (external payment), so fall back to
  // the proposal number as the reference; the IGW resolves it by proposal.
  const paidFlag = searchParams.get('paid') === '1'
  const resumeState = searchParams.get('state')
  const resumeStream = searchParams.get('stream')
  const txn = returnTxn || submitted?.data?.merchant_transaction_id || null
  const issueRef = txn || proposalNo || null
  const issuedPolicyNo = issued?.data?.policy_no ?? issued?.data?.quotes?.[0]?.policy_no
  const issuedProposalNo =
    issued?.data?.proposal_number ??
    issued?.data?.lead_proposal_number ??
    issued?.data?.quotes?.[0]?.proposal_number
  const alreadyIssued = !!proposalNo && !!issuedPolicyNo && issuedProposalNo === proposalNo

  const [txnRef] = useState(txn)
  const [stage, setStage] = useState<Stage>(
    !proposalNo
      ? 'noSession'
      : alreadyIssued
        ? 'issuing'
        : resumeState === 'paid_not_issued'
          ? 'groupProcessing'
          : paidFlag
            ? 'issuing'
            : !txn
              ? 'noPayment'
              : returnStatus === 'failure'
                ? 'rejected'
                : 'verifying',
  )
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [pollTimedOut, setPollTimedOut] = useState(false)
  const [groupProcessingReason, setGroupProcessingReason] = useState<'partially_issued' | 'paid_not_issued'>('paid_not_issued')
  const started = useRef(false)
  const alive = useRef(true)
  const issuedFromResume = useRef(false)
  const cleanupStream = useRef<() => void>(() => {})

  const { mutateAsync: syncPayment } = usePaymentSync()
  const { mutateAsync: issueQuote } = useIssueQuoteRequest()

  const email =
    billing?.email ||
    getPrincipal(travelersInfo)?.email ||
    apiData?.PolicyCustomerList?.[0]?.Email ||
    ''

  const goToPolicy = () => {
    useTravelInsuranceStore.getState().setStep(7)
    router.replace(`${base}/policy`)
  }

  // ---------------------------------------------------------------------------
  // Resume polling — fallback when stream is unavailable or fails.
  // Contract: every 3s for first 30s, then every 10s, stop after 5 min.
  // ---------------------------------------------------------------------------
  const pollResume = async (paidTxn: string) => {
    const FAST_INTERVAL = 3000
    const SLOW_INTERVAL = 10000
    const FAST_LIMIT = 10   // 10 × 3s = 30s
    const MAX_POLLS = 10 + Math.ceil((5 * 60 * 1000 - 30000) / SLOW_INTERVAL) // ~40 total
    for (let i = 0; i < MAX_POLLS; i++) {
      if (!alive.current) return
      await sleep(i < FAST_LIMIT ? FAST_INTERVAL : SLOW_INTERVAL)
      if (!alive.current) return
      try {
        const res = await fetch(`/api/travel-insurance/full-quote/${encodeURIComponent(proposalNo!)}`, {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        })
        const body = await res.json()
        const state: string = body?.data?.state
        if (state === 'completed') {
          hydrateCompletedFromResume(body, proposalNo!)
          return goToPolicy()
        }
        if (state === 'paid') {
          if (!issuedFromResume.current) {
            issuedFromResume.current = true
            return issue(paidTxn)
          }
          continue
        }
        if (state === 'paid_not_issued') {
          setGroupProcessingReason('paid_not_issued')
          return setStage('groupProcessing')
        }
        if (state === 'unavailable') continue // 503 — keep asking
        if (state && state !== 'issue_in_progress') {
          // Unexpected terminal state — surface as issueError
          setError(body?.message || 'Policy issuance ended unexpectedly.')
          return setStage('issueError')
        }
      } catch {
        // network blip — keep polling
      }
    }
    // 5 min elapsed — stop asking, keep payment-received message, customer can come back later
    if (alive.current) setPollTimedOut(true)
  }

  // ---------------------------------------------------------------------------
  // SSE stream — primary path after a 202 / 409 issue_in_progress.
  // Opens EventSource directly on OI's origin (CORS is open per contract).
  // Falls back to pollResume on CLOSED onerror.
  // ---------------------------------------------------------------------------
  const openIssueStream = (streamPath: string, paidTxn: string) => {
    const url = resolveOiStreamUrl(streamPath)
    if (!url) {
      void pollResume(paidTxn)
      return
    }
    let es: EventSource
    try {
      es = new EventSource(url)
    } catch {
      void pollResume(paidTxn)
      return
    }

    const cleanup = () => { try { es.close() } catch { /* ignore */ } }

    const onCompleted = async (event: MessageEvent) => {
      cleanup()
      let hydrated = false
      if (event.data) {
        try {
          const parsed = JSON.parse(event.data)
          const wrapped = parsed?.data ? parsed : { data: parsed }
          hydrated = !!hydrateCompletedFromResume(wrapped, proposalNo!)
        } catch {
          /* fall through to resume fetch */
        }
      }
      if (!hydrated && proposalNo) {
        try {
          const res = await fetch(
            `/api/travel-insurance/full-quote/${encodeURIComponent(proposalNo)}`,
            { headers: { Accept: 'application/json' }, cache: 'no-store' }
          )
          const body = await res.json().catch(() => null)
          if (body?.data?.state === 'completed') {
            hydrateCompletedFromResume(body, proposalNo)
          }
        } catch {
          /* ignore */
        }
      }
      if (alive.current) goToPolicy()
    }
    const onPaidNotIssued = () => {
      cleanup()
      setGroupProcessingReason('paid_not_issued')
      setStage('groupProcessing')
    }
    es.addEventListener('completed', onCompleted)
    es.addEventListener('paid_not_issued', onPaidNotIssued)
    es.addEventListener('issue_in_progress', () => { /* keep showing issuing */ })

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        cleanup()
        if (alive.current) void pollResume(paidTxn)
      }
      // CONNECTING = normal 50s reconnect; stay on issuing screen
    }

    // Register cleanup so component unmount closes the stream
    const prev = cleanupStream.current
    cleanupStream.current = () => { prev(); cleanup() }
  }

  const issue = async (paidTxn: string, paymentStatus = 'paid') => {
    setStage('issuing')
    setError(null)

    // Mark this proposal+payment as attempted so a reload goes to resume, not issue.
    const attemptKey = `oi_issue:${proposalNo}`
    try { sessionStorage.setItem(attemptKey, paidTxn) } catch { /* ignore */ }

    const state = useTravelInsuranceStore.getState()
    const omitPayment = isQrph || !paidTxn || paidTxn === proposalNo
    const paymentBrandLabel = isQrph ? 'QR Ph' : state.selectedPaymentBrand?.value
    const issueQuoteRequest = {
      proposal_number: proposalNo!,
      ...(omitPayment
        ? {}
        : {
            payment: {
              reference: paidTxn,
              status: paymentStatus,
            },
          }),
      custom_field: {
        plan_name: plan?.CarrierPlanDesc?.trim() || apiData?.ProductName || apiData?.ProductCode || '',
        ...(paymentBrandLabel ? { payment_brand: paymentBrandLabel } : {}),
      },
    }

    try {
      const res = await issueQuote({ issueQuoteRequest })
      state.setIssueQuoteResponse(res)
      state.setPolicyNo(res.data?.policy_no ?? res.data?.quotes?.[0]?.policy_no ?? '')
      return goToPolicy()
    } catch (err) {
      if (!alive.current) return
      const status = err instanceof IssueQuoteError ? err.status : undefined
      const code = err instanceof IssueQuoteError ? err.code : undefined
      const streamPath = err instanceof IssueQuoteError ? err.streamPath : undefined

      // payment_not_confirmed: QR Ph wasn't confirmed yet — nothing was sent to the insurer.
      // Clear the attempt key and return to /payment so the stream can wait for `paid`.
      if (code === 'payment_not_confirmed') {
        try { sessionStorage.removeItem(attemptKey) } catch { /* ignore */ }
        router.replace(`${base}/payment`)
        return
      }

      // payment_underpaid: support is alerted, never retry or offer payment again.
      if (code === 'payment_underpaid') {
        setGroupProcessingReason('paid_not_issued')
        return setStage('groupProcessing')
      }

      // issue_unconfirmed: insurer didn't confirm — do not retry, do not pay again
      if (code === 'issue_unconfirmed') {
        return setStage('issueUnconfirmed')
      }

      // 202 / 409 issue_in_progress / 409 request_in_progress: being issued in background — open stream or poll
      if (status === 202 || code === 'issue_in_progress' || code === 'request_in_progress') {
        if (streamPath) {
          openIssueStream(streamPath, paidTxn)
        } else {
          void pollResume(paidTxn)
        }
        return
      }

      const isGroup = (apiData?.GroupMembers?.length ?? 0) > 1
      if (isGroup && (status === 409 || status === 502 || (code && GROUP_PROCESSING_CODES.has(code)))) {
        if (code === 'partially_issued') {
          setError(err instanceof Error ? err.message : 'Some policies could not be issued.')
          setGroupProcessingReason('partially_issued')
          return setStage('issueError')
        }
        setGroupProcessingReason('paid_not_issued')
        return setStage('groupProcessing')
      }

      setError(err instanceof Error ? err.message : 'We couldn’t create your policy this time.')
      return setStage('issueError')
    }
  }

  const verify = async (paidTxn: string) => {
    setStage('verifying')
    setError(null)
    for (let i = 0; i < POLL_ATTEMPTS; i++) {
      if (!alive.current) return
      let status: string
      try {
        status = (await syncPayment({ merchant_transaction_id: paidTxn })).data.payment_status
      } catch {
        if (alive.current) setStage('unknown')
        return
      }
      if (status === 'PAID') return issue(paidTxn, status.toLowerCase())
      if (status === 'REJECTED') {
        if (alive.current) setStage('rejected')
        return
      }
      if (i < POLL_ATTEMPTS - 1) await sleep(POLL_DELAY_MS)
    }
    if (alive.current) setStage('pending')
  }

  const start = useEffectEvent(() => {
    if (alreadyIssued) return goToPolicy()
    if (resumeState === 'paid_not_issued') return

    if (resumeState === 'issue_in_progress') {
      const ref = issueRef || proposalNo!
      if (resumeStream) {
        openIssueStream(resumeStream, ref)
      } else {
        void pollResume(ref)
      }
      return
    }

    if (resumeState === 'paid' && issueRef) {
      issuedFromResume.current = true
      return issue(issueRef)
    }

    // If we've already called issue for this proposal (even before a reload),
    // go straight to resume — never call issue a second time.
    const attemptKey = `oi_issue:${proposalNo}`
    let priorTxn: string | null = null
    try { priorTxn = sessionStorage.getItem(attemptKey) } catch { /* ignore */ }
    if (priorTxn && (stage === 'issuing' || stage === 'verifying')) {
      setStage('issuing')
      void pollResume(priorTxn)
      return
    }

    if (stage === 'issuing' && issueRef) return issue(issueRef)
    if (stage === 'verifying' && txnRef) verify(txnRef)
  })

  useEffect(() => {
    alive.current = true
    if (!started.current) {
      started.current = true
      start()
    }
    return () => {
      alive.current = false
      cleanupStream.current()
    }
  }, [])

  const recheck = () => {
    if (!txn) return
    alive.current = true
    setAttempt((n) => n + 1)
    verify(txn)
  }

  // Derived trip data for NeedsAttention
  const detail = travelDetails.travelDetailList[0]
  const departure = new Date(travelDetails.departureDate)
  const returning = new Date(travelDetails.returnDate)
  const days = getTripDays(departure, returning)
  const origin = countryLabel(detail?.PlaceOfOrgin) || 'Philippines'
  const destinations = travelDetails.travelDetailList.map((d) => countryLabel(d.TravelCountry)).filter(Boolean).join(', ')
  const counts = selectCoveredCounts({ travelDetails, coverageOption })
  const travellers = counts.total
  const tripRange = formatTripRange(departure, returning)
  const fullRoute = [origin, destinations, origin].filter(Boolean).join(' \u2192 ')

  const totalPremium = Number(apiData?.DuePremium) || Number(apiData?.GrossPremium) || 0
  const planName = plan?.CarrierPlanDesc?.trim() || apiData?.ProductName || ''

  const provider = COMPANIES.find((c) => c.carrierCode === coverageOption.carrierCode)
  const logo = resolveInsurerLogo(coverageOption.carrierCode, plan?.LogoUrl)
  const insurerName = provider?.companyName || plan?.CarrierProductName || coverageOption.carrierCode

  // Payment-page style premium breakdown
  const selectedAddons = useMemo(() => {
    if (!plan) return []
    const leftOut = getLeftOutTravellerIndices(plan)
    const chosenCodes = new Set(
      travelersInfo.flatMap((t, idx) => (leftOut.has(idx) ? [] : (t.selectedAddons ?? [])))
    )
    return Object.entries(groupPlanBenefits(plan).groupedAddonBenefits)
      .filter(([code, g]) => g.children.length > 0 && chosenCodes.has(code))
      .map(([code, g]) => ({
        code,
        name: g.parent.CoverageName || g.parent.BenefitDesc,
      }))
  }, [plan, travelersInfo])
  const lgt = Number(apiData?.LGT) || 0
  const beforeVat = Number(apiData?.BeforeVatPremium) || 0
  const paymentMethod = selectedPaymentBrand?.value || (isQrph ? 'QR Ph' : '')

  // Payment date from submitted response timestamp
  const paymentDate = submitted?.data?.timestamp
    ? new Date(submitted.data.timestamp)
    : null
  const paymentDateStr = paymentDate
    ? paymentDate.toLocaleString('en-PH', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZoneName: 'short',
      })
    : null

  // Shared sidebar + layout props
  const sidebarProps = {
    base,
    logo,
    insurerName,
    totalPremium,
    planName,
    paymentDateStr,
    paymentMethod,
    paymentRef: txn || (isQrph ? qrphPayment?.paymentId ?? null : null),
    addons: selectedAddons,
    lgt,
    basePremium: beforeVat || totalPremium - lgt,
    travellers,
  }

  return (
    <>
      <Header agentCode={agentCode} cta={null} />
      <main id="main" className="travel-results travel-issuance-main">
        {stage === 'verifying' || stage === 'issuing' ? (
          <section
            className="travel-applicant-card travel-issuance-card"
            aria-labelledby="issuance-title"
            aria-describedby="issuance-description"
          >
            <h1
              id="issuance-title"
              className="text-2xl font-semibold tracking-tight text-[#006838] dark:text-[#d0e3c8] sm:text-3xl"
            >
              {stage === 'verifying'
                ? 'Confirming your payment'
                : pollTimedOut
                  ? 'Payment received, issuing your policy'
                  : 'Issuing your policy'}
            </h1>
            <p id="issuance-description" className="mt-3 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
              {pollTimedOut
                ? 'Your payment has been received. Your policy is still being issued — you can safely close this page and come back to your quote later.'
                : 'Please keep this page open. We\u2019re getting your electronic Certificate of Coverage (eCOC) and acknowledgement receipt ready.'}
            </p>

            {!pollTimedOut && <IssuanceStepper stage={stage} />}

            <div className="travel-issuance-email">
              <Mail className="mt-0.5 size-5 shrink-0 text-[#006838] dark:text-[#d0e3c8]" aria-hidden />
              <p className="text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                Once your policy is issued, we&rsquo;ll send your eCOC and acknowledgement receipt to{' '}
                {email ? (
                  <strong className="break-all font-semibold">{email}</strong>
                ) : (
                  'the applicant\u2019s email address'
                )}
                .
              </p>
            </div>
          </section>
        ) : stage === 'groupProcessing' ? (
          <section
            className="travel-applicant-card travel-issuance-card space-y-4"
            role="alert"
            aria-labelledby="issuance-title"
            aria-describedby="issuance-description"
          >
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
                aria-hidden="true"
              >
                <AlertTriangle className="size-5" />
              </span>
              <h1
                id="issuance-title"
                className="text-2xl font-semibold tracking-tight text-[var(--text-main)] dark:text-[var(--text-main)] sm:text-3xl"
              >
                {groupProcessingReason === 'partially_issued'
                  ? 'Payment received, some policies need attention'
                  : 'Payment received, policy not issued yet'}
              </h1>
            </div>
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-700/40 dark:bg-amber-900/20">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                Please do not make another payment.
              </p>
              <p id="issuance-description" className="mt-1 text-base leading-6 text-amber-800 dark:text-amber-400">
                {groupProcessingReason === 'partially_issued' ? (
                  <>
                    Your payment has been received. Some policies in your group were issued successfully, but
                    one or more could not be completed at this time. Our support team has been alerted and will
                    follow up with you.
                  </>
                ) : (
                  <>
                    Your payment has been received, but your policy could not be issued automatically. Our support
                    team has been alerted and will follow up with you directly. Your coverage is confirmed only
                    once your policy is issued.
                  </>
                )}
              </p>
            </div>
            <div className="rounded-md border border-[var(--border)] bg-[var(--subtle)] px-4 py-3 text-sm text-[var(--text-sub)]">
              Proposal reference: <strong className="font-mono text-[var(--text-main)]">{proposalNo}</strong>
              {txn && (
                <>
                  {' · '}Payment reference: <strong className="font-mono text-[var(--text-main)]">{txn}</strong>
                </>
              )}
            </div>
            <div className="rounded-md border border-[#dfe7df] px-4 py-4 dark:border-[#3d4140]">
              <h2 className="text-base font-semibold text-[#006838] dark:text-[#d0e3c8]">Need help?</h2>
              <p className="mt-1 text-base leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                Contact IFRC Insurance about this paid proposal. Keep your proposal and payment references handy.
              </p>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <a
                  href="tel:+63286335681"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#006838] hover:underline dark:text-[#d0e3c8]"
                >
                  <Phone className="size-4 shrink-0" aria-hidden />
                  (02) 8633 5681
                </a>
                <a
                  href="mailto:sales@ifrcinsurance.com"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#006838] hover:underline dark:text-[#d0e3c8]"
                >
                  <Mail className="size-4 shrink-0" aria-hidden />
                  sales@ifrcinsurance.com
                </a>
              </div>
            </div>
          </section>
        ) : stage === 'issueUnconfirmed' ? (
          <section
            className="travel-applicant-card travel-issuance-card space-y-4"
            role="alert"
            aria-labelledby="issuance-title"
            aria-describedby="issuance-description"
          >
            <h1
              id="issuance-title"
              className="text-2xl font-semibold tracking-tight text-[#006838] dark:text-[#d0e3c8] sm:text-3xl"
            >
              We are confirming your policy with the insurer
            </h1>
            <p id="issuance-description" className="text-base leading-7 text-[var(--text-sub)]">
              Your payment has been received. The insurer is still confirming whether your policy was issued. We
              will contact you once it is confirmed. Please do not make another payment.
            </p>
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-700/40 dark:bg-amber-900/20">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                Do not retry or pay again.
              </p>
              <p className="mt-1 text-sm text-amber-800 dark:text-amber-400">
                Our support team has been alerted and will follow up with you directly.
              </p>
            </div>
            <div className="rounded-md border border-[var(--border)] bg-[var(--subtle)] px-4 py-3 text-sm text-[var(--text-sub)]">
              Proposal reference: <strong className="font-mono text-[var(--text-main)]">{proposalNo}</strong>
              {txn && (
                <>
                  {' · '}Payment reference: <strong className="font-mono text-[var(--text-main)]">{txn}</strong>
                </>
              )}
            </div>
          </section>
        ) : stage === 'issueError' ? (
          <NeedsAttention
            proposalNo={proposalNo}
            txn={txn}
            origin={origin}
            destinations={destinations}
            fullRoute={fullRoute}
            tripRange={tripRange}
            days={days}
            travellers={travellers}
            sidebarProps={sidebarProps}
            partiallyIssued={groupProcessingReason === 'partially_issued'}
          />
        ) : (
          <section
            className="travel-applicant-card travel-issuance-card"
            aria-labelledby="issuance-title"
            aria-describedby="issuance-description"
          >
            <Outcome
              stage={stage}
              proposalNo={proposalNo}
              txn={txn}
              base={base}
              onRetry={recheck}
            />
          </section>
        )}
      </main>
    </>
  )
}

// ---------------------------------------------------------------------------
// PaymentSidebar — shared right-rail for both loading and error states
// ---------------------------------------------------------------------------

interface PaymentSidebarProps {
  base: string
  logo: ResolvedInsurerLogo | null
  insurerName: string
  totalPremium: number
  planName: string
  paymentDateStr: string | null
  paymentMethod: string
  paymentRef: string | null
  addons: { code: string; name: string }[]
  lgt: number
  basePremium: number
  travellers: number
}

function PaymentSidebar({
  base,
  logo,
  insurerName,
  totalPremium,
  planName,
  paymentDateStr,
  paymentMethod,
  paymentRef,
  addons,
  lgt,
  basePremium,
  travellers,
}: PaymentSidebarProps) {
  const fmt = formatAmount

  return (
    <aside aria-label="Payment received summary">
      <div className="travel-applicant-card space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-[#006838] dark:text-[#d0e3c8]">
          PAYMENT RECEIVED
        </h2>

        {logo && <InsurerLogo logo={logo} alt={insurerName} />}
        {insurerName && <p className="text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">{insurerName}</p>}
        {planName && (
          <p className="text-base font-semibold text-[var(--text-main)] dark:text-[var(--text-main)]">{planName}</p>
        )}

        <hr className="border-[#dfe7df] dark:border-[#3d4140]" />

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#006838] dark:text-[#d0e3c8]">Payment details</h3>
          {paymentMethod && (
            <SidebarRow label="Payment method" value={paymentMethod} />
          )}
          {paymentDateStr && (
            <SidebarRow label="Payment date" value={paymentDateStr} />
          )}
          {paymentRef && (
            <SidebarRow label="Payment reference" value={paymentRef} />
          )}
        </div>

        <hr className="border-[#dfe7df] dark:border-[#3d4140]" />

        {/* Premium breakdown — mirrors the payment step's selected-plan summary */}
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt>
              {addons.length ? 'Plan & add-ons' : 'Base plan'} × {travellers}
            </dt>
            <dd>PHP {fmt(basePremium)}</dd>
          </div>
          {addons.map((a) => (
            <div key={a.code} className="flex justify-between gap-4 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
              <dt>{a.name}</dt>
              <dd className="shrink-0">Included</dd>
            </div>
          ))}
          {!addons.length && (
            <div className="flex justify-between gap-4 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
              <dt>Add-ons</dt>
              <dd>None selected</dd>
            </div>
          )}
          {lgt > 0 && (
            <div className="flex justify-between gap-4">
              <dt>Local government tax</dt>
              <dd>PHP {fmt(lgt)}</dd>
            </div>
          )}
        </dl>

        {totalPremium > 0 && (
          <>
            <hr className="border-[#dfe7df] dark:border-[#3d4140]" />
            <div>
              <p className="text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">Total premium paid</p>
              <p className="mt-1 text-2xl font-bold text-[#006838] dark:text-[#d0e3c8]">
                &#x20B1;{fmt(totalPremium)}
              </p>
              <p className="mt-1 text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                For {travellers} {travellers === 1 ? 'traveller' : 'travellers'}
              </p>
            </div>
          </>
        )}

        <Link
          href={`${base}`}
          className="inline-flex w-full min-h-11 items-center justify-center rounded-md border border-[#006838] px-4 py-2.5 text-sm font-semibold text-[#006838] hover:bg-[#f0f7f3] dark:border-[#d0e3c8] dark:text-[#d0e3c8] dark:hover:bg-[#1e2f24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838]"
        >
          Back to travel insurance
        </Link>
      </div>
    </aside>
  )
}

// ---------------------------------------------------------------------------
// TravelDetailsDisclosure — collapsible trip summary, same details as the
// payment step's "Travel details" card. Shared by the loading and
// needs-attention states.
// ---------------------------------------------------------------------------

interface TravelDetailsDisclosureProps {
  origin: string
  destinations: string
  fullRoute: string
  tripRange: string
  days: number
  travellers: number
  defaultOpen?: boolean
}

function TravelDetailsDisclosure({
  origin,
  destinations,
  fullRoute,
  tripRange,
  days,
  travellers,
  defaultOpen = false,
}: TravelDetailsDisclosureProps) {
  const [detailsOpen, setDetailsOpen] = useState(defaultOpen)

  return (
    <div className="rounded-md border border-[#dfe7df] dark:border-[#3d4140]">
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-4 text-left"
        aria-expanded={detailsOpen}
        aria-controls="travel-details-panel"
        onClick={() => setDetailsOpen((o) => !o)}
      >
        <span className="text-base font-semibold text-[var(--text-main)] dark:text-[var(--text-main)]">Your travel details</span>
        <ChevronDown
          className={cn(
            'size-5 shrink-0 text-[var(--text-sub)] transition-transform duration-200 dark:text-[var(--text-sub)]',
            detailsOpen && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {detailsOpen && (
        <div id="travel-details-panel" className="border-t border-[#dfe7df] px-4 pb-5 pt-4 dark:border-[#3d4140]">
          {/* Origin → Destination route graphic */}
          <div className="rounded-md bg-[#f7f8f7] px-4 py-4 dark:bg-[#1e2120]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">From</p>
                <p className="mt-0.5 text-base font-semibold">{origin}</p>
              </div>
              {/* Dashed flight arrow */}
              <div className="flex flex-1 items-center gap-1 px-2" aria-hidden="true">
                <div className="h-px flex-1 border-t border-dashed border-[#c7d4c9] dark:border-[#3d4140]" />
                <PlaneTakeoff className="size-5 shrink-0 text-[var(--text-sub)]" />
                <div className="h-px flex-1 border-t border-dashed border-[#c7d4c9] dark:border-[#3d4140]" />
              </div>
              <div className="min-w-0 text-right">
                <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">To</p>
                <p className="mt-0.5 text-base font-semibold">{destinations || '\u2014'}</p>
              </div>
            </div>
          </div>

          {/* Full route string */}
          {fullRoute && (
            <p className="mt-3 text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">{fullRoute}</p>
          )}

          {/* Date / Duration / Travellers row */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex items-start gap-2">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-[var(--text-sub)] dark:text-[var(--text-sub)]" aria-hidden />
              <div>
                <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">Travel dates</p>
                <p className="mt-0.5 text-sm font-medium">{tripRange}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0 text-[var(--text-sub)] dark:text-[var(--text-sub)]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" />
              </svg>
              <div>
                <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">Duration</p>
                <p className="mt-0.5 text-sm font-medium">{days} {days === 1 ? 'day' : 'days'}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Users className="mt-0.5 size-4 shrink-0 text-[var(--text-sub)] dark:text-[var(--text-sub)]" aria-hidden />
              <div>
                <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">Travellers</p>
                <p className="mt-0.5 text-sm font-medium">{travellers} {travellers === 1 ? 'traveller' : 'travellers'}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// NeedsAttention — full two-column layout for the issueError state
// ---------------------------------------------------------------------------

interface NeedsAttentionProps {
  proposalNo?: string
  txn: string | null
  origin: string
  destinations: string
  fullRoute: string
  tripRange: string
  days: number
  travellers: number
  sidebarProps: PaymentSidebarProps
  partiallyIssued?: boolean
}

function NeedsAttention({
  proposalNo,
  txn,
  origin,
  destinations,
  fullRoute,
  tripRange,
  days,
  travellers,
  sidebarProps,
  partiallyIssued = false,
}: NeedsAttentionProps) {
  const [copiedProposal, setCopiedProposal] = useState(false)
  const [copiedTxn, setCopiedTxn] = useState(false)

  const copy = async (text: string, setCopied: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="w-full mx-auto max-w-7xl">
      {/* Breadcrumb */}
      <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[#006838] dark:text-[#d0e3c8]">
        TRAVEL INSURANCE / PAYMENT
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_320px]">
        {/* ── Main card ── */}
        <div className="travel-applicant-card space-y-6" role="alert" aria-live="assertive">

          {/* Header with icon + title */}
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
              aria-hidden="true"
            >
              <AlertTriangle className="size-5" />
            </span>
            <h1
              id="issuance-title"
              className="text-2xl font-semibold tracking-tight text-[var(--text-main)] dark:text-[var(--text-main)] sm:text-3xl"
            >
              {partiallyIssued ? 'Payment received, some policies need attention' : 'Payment received, policy not issued yet'}
            </h1>
          </div>

          {/* Three-state tracker — same stepper as the loading state */}
          <IssuanceProgressTracker stage="issueError" />

          {/* Reassurance notice */}
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-700/40 dark:bg-amber-900/20">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">
              Please do not make another payment.
            </p>
            <p className="mt-1 text-base leading-6 text-amber-800 dark:text-amber-400">
              {partiallyIssued
                ? 'Some policies in your group were issued successfully, but one or more could not be completed. Our support team has been alerted and will follow up with you directly.'
                : 'We’ve emailed you an update. Our team is working to resolve the issue with your policy and will keep you informed. Your coverage is confirmed only once your policy is issued. If your trip starts soon, contact us with the references below.'}
            </p>
          </div>

          {/* Travel details disclosure */}
          <TravelDetailsDisclosure
            origin={origin}
            destinations={destinations}
            fullRoute={fullRoute}
            tripRange={tripRange}
            days={days}
            travellers={travellers}
            defaultOpen
          />

          {/* References */}
          <div>
            <h2 className="text-base font-semibold text-[#006838] dark:text-[#d0e3c8]">References</h2>
            <div className="mt-3 space-y-3">
              {proposalNo && (
                <ReferenceRow
                  label="Proposal number"
                  value={proposalNo}
                  copied={copiedProposal}
                  onCopy={() => copy(proposalNo, setCopiedProposal)}
                />
              )}
              {txn && (
                <ReferenceRow
                  label="Payment reference"
                  value={txn}
                  copied={copiedTxn}
                  onCopy={() => copy(txn, setCopiedTxn)}
                />
              )}
            </div>
            <p className="mt-3 text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">
              Quote these references when contacting us.
            </p>
          </div>

          {/* Need help */}
          <div className="rounded-md border border-[#dfe7df] px-4 py-4 dark:border-[#3d4140]">
            <h2 className="text-base font-semibold text-[#006838] dark:text-[#d0e3c8]">Need help?</h2>
            <p className="mt-1 text-base leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
              Contact IFRC Insurance about this paid proposal. Keep your proposal and payment references handy.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              <a
                href="tel:+63286335681"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#006838] hover:underline dark:text-[#d0e3c8]"
              >
                <Phone className="size-4 shrink-0" aria-hidden />
                (02) 8633 5681
              </a>
              <a
                href="mailto:sales@ifrcinsurance.com"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#006838] hover:underline dark:text-[#d0e3c8]"
              >
                <Mail className="size-4 shrink-0" aria-hidden />
                sales@ifrcinsurance.com
              </a>
            </div>
          </div>
        </div>

        {/* ── Right sidebar ── */}
        <PaymentSidebar {...sidebarProps} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ReferenceRow — label + monospace value + copy button
// ---------------------------------------------------------------------------

function ReferenceRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string
  value: string
  copied: boolean
  onCopy: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md border border-[#dfe7df] px-4 py-3 dark:border-[#3d4140]">
      <div className="min-w-0">
        <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">{label}</p>
        <p className="mt-0.5 break-all font-semibold">{value}</p>
      </div>
      <button
        type="button"
        onClick={onCopy}
        aria-label={copied ? `${label} copied` : `Copy ${label}`}
        className="shrink-0 text-sm font-semibold text-[#006838] hover:underline dark:text-[#d0e3c8]"
      >
        {copied ? (
          <span className="flex items-center gap-1">
            <Check className="size-3.5" aria-hidden />
            Copied
          </span>
        ) : (
          'Copy'
        )}
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SidebarRow — label/value pair for the payment sidebar
// ---------------------------------------------------------------------------

function SidebarRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">{label}</p>
      <p className="mt-0.5 text-sm font-semibold">{value}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Outcome — simple fallback for non-issueError stages
// ---------------------------------------------------------------------------

const OUTCOMES: Record<
  Exclude<Stage, 'verifying' | 'issuing' | 'issueError' | 'groupProcessing' | 'issueUnconfirmed'>,
  { title: string; body: string; action?: 'recheck' | 'issue' | 'payment' | 'review' }
> = {
  pending: {
    title: 'Your payment is still being processed',
    body: 'We haven\u2019t received a final confirmation yet. Please don\u2019t pay again \u2014 check the status again in a moment.',
    action: 'recheck',
  },
  unknown: {
    title: 'We couldn\u2019t confirm your payment',
    body: 'We couldn\u2019t reach the payment provider. Check the status before paying again \u2014 paying again without verifying may cause a duplicate charge.',
    action: 'recheck',
  },
  rejected: {
    title: 'Your payment wasn\u2019t completed',
    body: 'No policy has been issued and nothing was confirmed as paid. You can go back and try again with another payment method.',
    action: 'payment',
  },
  noPayment: {
    title: 'We couldn\u2019t find a payment to confirm',
    body: 'Go back to the payment step to start or resume your payment.',
    action: 'payment',
  },
  noSession: {
    title: 'We couldn\u2019t find your proposal',
    body: 'Your session may have expired. Enter your proposal number to retrieve it.',
    action: 'review',
  },
}

function Outcome({
  stage,
  proposalNo,
  txn,
  base,
  onRetry,
}: {
  stage: Exclude<Stage, 'verifying' | 'issuing' | 'issueError' | 'groupProcessing' | 'issueUnconfirmed'>
  proposalNo?: string
  txn: string | null
  base: string
  onRetry: () => void
}) {
  const o = OUTCOMES[stage]
  const warn = stage === 'pending' || stage === 'unknown'
  return (
    <div role="alert">
      <h1
        id="issuance-title"
        className="flex items-start gap-3 text-2xl font-semibold tracking-tight text-[#006838] dark:text-[#d0e3c8] sm:text-3xl"
      >
        {warn ? (
          <Loader2 className="mt-1 size-7 shrink-0" aria-hidden />
        ) : (
          <AlertTriangle className="mt-1 size-7 shrink-0" aria-hidden />
        )}
        {o.title}
      </h1>
      <p id="issuance-description" className="mt-3 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
        {o.body}
      </p>
      {(proposalNo || txn) && stage !== 'noSession' && (
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          {proposalNo && (
            <div>
              <dt className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">Proposal number</dt>
              <dd className="mt-1 break-all font-semibold">{proposalNo}</dd>
            </div>
          )}
          {txn && (
            <div>
              <dt className="text-xs text-[var(--text-sub)] dark:text-[var(--text-sub)]">Payment reference</dt>
              <dd className="mt-1 break-all font-semibold">{txn}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        {o.action === 'recheck' && (
          <button
            type="button"
            onClick={onRetry}
            className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3 text-sm font-semibold"
          >
            <RefreshCw className="size-4" aria-hidden />
            Check payment status
          </button>
        )}
        {o.action === 'payment' && (
          <Link
            href={`${base}/payment`}
            className="btn-primary inline-flex min-h-11 items-center justify-center px-5 py-3 text-sm font-semibold"
          >
            Back to payment
          </Link>
        )}
        {o.action === 'review' && (
          <Link
            href={`${base}/review`}
            className="btn-primary inline-flex min-h-11 items-center justify-center px-5 py-3 text-sm font-semibold"
          >
            Retrieve my proposal
          </Link>
        )}
      </div>
    </div>
  )
}
