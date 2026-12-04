'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Check, Info, Loader2, ShieldCheck } from 'lucide-react'
import type { CtplVehicleClassDef } from '@/constants/ctpl/vehicle-classes'
import { useCtplCompare } from '@/hooks/use-ctpl-compare'
import { useCtplInsuranceStore } from '@/store/ctpl-insurance-store'
import type { CtplPlan } from '@/types/ctpl-insurance'
import { formatPHPAmount } from '@/utils/currency'
import { CtplCertificateCard } from './get-ctpl-section'
import { PlanResults } from './plan-results'
import { getPlanPremium } from './plan-row'

function getManilaEffectiveDates(): { effectiveDate: string; expiryDate: string } {
  const effectiveDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
  }).format(new Date())
  const [y, m, d] = effectiveDate.split('-').map(Number)
  const expiryDate = `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return { effectiveDate, expiryDate }
}

const STANDARD_BENEFIT_SCHEDULE = [
  { label: 'Death / permanent disability', value: '₱200,000' },
  { label: 'No-fault indemnity', value: '₱30,000' },
  { label: 'Other injuries', value: 'Per IC schedule of indemnities' },
  { label: 'Property damage', value: 'Not covered under CTPL' },
]

interface BenefitsDetailViewProps {
  agentCode: string
  cls: CtplVehicleClassDef
}

export function BenefitsDetailView({ agentCode, cls }: BenefitsDetailViewProps) {
  const router = useRouter()
  const { compare, status, plans, clientRequestId, error } = useCtplCompare()
  const selectPlanInStore = useCtplInsuranceStore((s) => s.selectPlan)
  const setVehicleClassInStore = useCtplInsuranceStore((s) => s.setVehicleClass)

  const isMotorcycleOrPrivateCar = cls.code === 'MOTORCYCLE' || cls.code === 'PRIVATECAR'

  const lowestLivePremium = useMemo(() => {
    if (plans.length === 0) return undefined
    let min = Number.POSITIVE_INFINITY
    for (const p of plans) {
      const val = getPlanPremium(p)
      if (val !== undefined && val < min) {
        min = val
      }
    }
    return min === Number.POSITIVE_INFINITY ? undefined : min
  }, [plans])

  const handleCompare = () => {
    setVehicleClassInStore(cls.code)
    compare(cls.code)
    window.setTimeout(() => {
      const el = document.getElementById('ctpl-plans')
      if (!el) return
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
      el.focus({ preventScroll: true })
    }, 80)
  }

  const handleSelectPlan = (plan: CtplPlan) => {
    const duration = getManilaEffectiveDates()
    selectPlanInStore(
      plan,
      plan.CarrierCode,
      cls.code,
      clientRequestId ?? '',
      duration
    )
    router.push(`/${agentCode}/ctpl-insurance/apply`)
  }

  const isLoading = status === 'loading'

  return (
    <div className="bg-white py-10 sm:py-14 dark:bg-[#1c1e1e]">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* Back link */}
        <Link
          href={`/${agentCode}/ctpl-insurance#plans`}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#006838] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] dark:text-[#d0e3c8] dark:focus-visible:outline-white"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>All CTPL Plans</span>
        </Link>

        {/* Top hero / summary */}
        <div className="mt-6 grid items-center gap-10 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#006838] dark:text-[#d0e3c8]">
              Compulsory Third Party Liability
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]">
              {cls.title}
            </h1>
            <p className="mt-2 text-base italic leading-6 text-[#8f641a] dark:text-[#d6bd7d]">
              {cls.subtitle}
            </p>

            {/* Live pricing status (D3: no static Oona sample prices) */}
            <div className="mt-6 rounded-lg border border-[#dfe7df] bg-[#fcfdfb] p-4 dark:border-[#3d4140] dark:bg-[#262828]">
              {lowestLivePremium !== undefined ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Lowest live quote (includes taxes &amp; fees)
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[#006838] sm:text-3xl dark:text-[#d0e3c8]">
                    From {formatPHPAmount(lowestLivePremium)} / Year
                  </p>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                  <Info className="mt-0.5 size-4 shrink-0 text-[#006838] dark:text-[#d0e3c8]" aria-hidden="true" />
                  <p>
                    Live CTPL premiums vary by insurer and include statutory taxes and fees. Compare live plans below to view current rates for {cls.title.toLowerCase()}.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-busy={isLoading}
                disabled={isLoading}
                onClick={handleCompare}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-base font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] disabled:cursor-wait disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] sm:w-auto dark:focus-visible:outline-white"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span>Comparing live plans…</span>
                  </>
                ) : (
                  <>
                    <span>Compare live CTPL plans</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Certificate of Cover visual (D13) */}
          <div>
            {isMotorcycleOrPrivateCar ? (
              <CtplCertificateCard cls={cls} />
            ) : (
              <div className="@container relative mx-auto aspect-[500/303] w-full max-w-[31.25rem] overflow-hidden rounded-xl border border-[#dfe7df] bg-[#f7f9f8] shadow-lg dark:border-[#3d4140] dark:bg-[#262828]">
                <img
                  src="/images/mockups/ctpl/sedan.webp"
                  alt=""
                  className="pointer-events-none absolute inset-0 size-full object-cover opacity-35"
                />
                <div className="relative flex h-full flex-col justify-between p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#006838] shadow-xs dark:bg-[#171919]/90 dark:text-[#d0e3c8]">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      Certificate of cover
                    </span>
                    <span className="font-mono text-xs font-medium tracking-wider text-[#0c0d0d] dark:text-[#f4f5f2]">
                      SAMPLE · 0000 0000
                    </span>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-[#0c0d0d] dark:text-[#f4f5f2]">
                      {cls.title}
                    </p>
                    <p className="mt-1 text-sm font-medium text-[#006838] dark:text-[#d0e3c8]">
                      CTPL ₱200,000.00 statutory limit
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Features and benefits + Schedule table */}
        <section aria-labelledby="features-benefits-title" className="mt-14 border-t border-[#dfe7df] pt-10 dark:border-[#3d4140]">
          <h2
            id="features-benefits-title"
            className="text-2xl font-bold tracking-tight text-[var(--text-main)] dark:text-[var(--text-main)]"
          >
            Features and benefits
          </h2>

          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {cls.benefitBullets.map((bullet) => (
              <li
                key={bullet}
                className="flex items-start gap-2.5 rounded-lg border border-[#dfe7df] bg-[#fcfdfb] p-4 text-sm leading-6 text-[var(--text-main)] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-main)]"
              >
                <Check className="mt-1 size-4 shrink-0 text-[#006838] dark:text-[#d0e3c8]" aria-hidden="true" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 overflow-hidden rounded-xl border border-[#dfe7df] dark:border-[#3d4140]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#f1f2f0] dark:bg-[#303232]">
                <tr>
                  <th scope="col" className="px-5 py-3.5 font-semibold text-[var(--text-main)]">
                    Benefit
                  </th>
                  <th scope="col" className="px-5 py-3.5 font-semibold text-[var(--text-main)]">
                    Coverage limit
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfe7df] bg-white dark:divide-[#3d4140] dark:bg-[#1c1e1e]">
                {STANDARD_BENEFIT_SCHEDULE.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-3.5 font-medium text-[var(--text-main)]">{row.label}</td>
                    <td className="px-5 py-3.5 text-[var(--text-sub)]">{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Eligibility, Validity, Claims, Exclusions */}
        <div className="mt-12 grid gap-8 md:grid-cols-2">
          <section className="rounded-xl border border-[#dfe7df] bg-[#fcfdfb] p-6 dark:border-[#3d4140] dark:bg-[#262828]">
            <h2 className="text-lg font-semibold text-[var(--text-main)]">Eligibility</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--text-sub)]">
              <li>Registered or for-registration {cls.title.toLowerCase()} operating in the Philippines.</li>
              <li>Valid LTO Certificate of Registration (CR) and Official Receipt (OR), or sales invoice for brand-new units.</li>
              <li>Owner or authorized representative with valid government-issued ID.</li>
            </ul>
          </section>

          <section className="rounded-xl border border-[#dfe7df] bg-[#fcfdfb] p-6 dark:border-[#3d4140] dark:bg-[#262828]">
            <h2 className="text-lg font-semibold text-[var(--text-main)]">Validity and usage</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--text-sub)]">
              <li>Standard 1-year policy period aligned with LTO annual registration.</li>
              <li>Issued as an electronic Certificate of Cover (eCOC) accepted at LTO renewal and registration counters.</li>
              <li>Covers third-party bodily injury or death anywhere in the Philippines during the policy period.</li>
            </ul>
          </section>

          <section className="rounded-xl border border-[#dfe7df] bg-[#fcfdfb] p-6 dark:border-[#3d4140] dark:bg-[#262828]">
            <h2 className="text-lg font-semibold text-[var(--text-main)]">How to claim</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-sub)]">
              Notify the issuing insurer and our servicing team as soon as possible after an incident involving third-party bodily injury or death. Prepare the police report, medical or hospital bills, and the vehicle&apos;s Certificate of Cover and LTO OR/CR for assessment.
            </p>
          </section>

          <section className="rounded-xl border border-[#dfe7df] bg-[#fcfdfb] p-6 dark:border-[#3d4140] dark:bg-[#262828]">
            <h2 className="text-lg font-semibold text-[var(--text-main)]">What it does not cover</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-sub)]">
              CTPL does not cover damage to your own vehicle, third-party property damage, theft, fire, or acts of nature. For vehicle repair and property-damage protection, use the comprehensive motor insurance comparison tool on the landing page.
            </p>
          </section>
        </div>

        {/* Live comparison results */}
        {status !== 'idle' && (
          <div className="mt-12">
            <PlanResults
              vehicleTitle={cls.title}
              status={status}
              plans={plans}
              error={error}
              onSelectPlan={handleSelectPlan}
              onRetry={handleCompare}
              onChooseAnotherClass={() => router.push(`/${agentCode}/ctpl-insurance#plans`)}
            />
          </div>
        )}
      </div>
    </div>
  )
}
