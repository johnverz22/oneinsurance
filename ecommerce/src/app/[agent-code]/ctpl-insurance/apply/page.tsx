'use client'

import { use, useEffect, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Clock } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { COMPANIES } from '@/constants/companies'
import { CTPL_NAV_ITEMS } from '@/constants/ctpl/nav'
import { CTPL_VEHICLE_CLASSES } from '@/constants/ctpl/vehicle-classes'
import { resolveAgentCode } from '@/lib/agent-code'
import { useCtplInsuranceStore } from '@/store/ctpl-insurance-store'
import { formatPHPAmount } from '@/utils/currency'
import { getPlanPremium } from '@/components/ctpl-insurance/plan-row'

interface ApplyPageProps {
  params: Promise<{ 'agent-code': string }>
}

export default function CtplApplyPlaceholderPage({ params }: ApplyPageProps) {
  const { 'agent-code': rawAgentCode } = use(params)
  const agentCode = resolveAgentCode(rawAgentCode)
  const router = useRouter()

  const selectedPlan = useCtplInsuranceStore((s) => s.selectedPlan)
  const selectedVehicleClass = useCtplInsuranceStore((s) => s.selectedVehicleClass)
  const duration = useCtplInsuranceStore((s) => s.duration)

  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  useEffect(() => {
    if (hydrated && !selectedPlan) {
      router.replace(`/${agentCode}/ctpl-insurance`)
    }
  }, [hydrated, selectedPlan, agentCode, router])

  if (!hydrated || !selectedPlan) {
    return (
      <div className="min-h-[60vh] bg-[#fcfdfb] dark:bg-[#1c1e1e]" aria-busy="true" />
    )
  }

  const company = COMPANIES.find((c) => c.carrierCode === selectedPlan.CarrierCode)
  const vehicleDef = CTPL_VEHICLE_CLASSES.find((v) => v.code === selectedVehicleClass)
  const premium = getPlanPremium(selectedPlan)

  return (
    <div className="min-h-screen bg-[#fcfdfb] text-[var(--text-main)] dark:bg-[#1c1e1e] dark:text-[var(--text-main)]">
      <Header
        agentCode={agentCode}
        currentProductSlug="ctpl-insurance"
        customNavItems={CTPL_NAV_ITEMS}
        cta={{ label: 'All CTPL Plans', href: `/${agentCode}/ctpl-insurance#plans` }}
      />

      <main className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-3xl rounded-lg border border-[#dfe7df] bg-white p-6 shadow-xs sm:p-8 dark:border-[#3d4140] dark:bg-[#262828]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#006838] dark:text-[#d0e3c8]">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
            <span>Plan selected</span>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-main)] sm:text-3xl dark:text-[var(--text-main)]">
            {selectedPlan.CarrierPlanDesc || selectedPlan.CarrierProductName}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            {company?.companyName ?? selectedPlan.CarrierCode}
            {vehicleDef ? ` · ${vehicleDef.title}` : ''}
          </p>

          <dl className="mt-6 divide-y divide-[#dfe7df] rounded-md border border-[#dfe7df] bg-[#f1f2f0] px-4 py-2 text-sm dark:divide-[#3d4140] dark:border-[#3d4140] dark:bg-[#303232]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[var(--text-sub)] dark:text-[var(--text-sub)]">Annual premium</dt>
              <dd className="text-base font-bold text-[#006838] dark:text-[#d0e3c8]">
                {premium !== undefined ? formatPHPAmount(premium) : '—'}
              </dd>
            </div>
            {duration && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--text-sub)] dark:text-[var(--text-sub)]">Coverage period</dt>
                <dd className="font-medium text-[var(--text-main)] dark:text-[var(--text-main)]">
                  {duration.effectiveDate} to {duration.expiryDate}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-6 flex items-start gap-3 rounded-md border border-[#dfe7df] bg-[#e2eddb]/50 p-4 dark:border-[#3d4140] dark:bg-[#304538]/40">
            <Clock className="mt-0.5 size-5 shrink-0 text-[#006838] dark:text-[#d0e3c8]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-main)] dark:text-[var(--text-main)]">
                Next step coming soon
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                Online CTPL vehicle registration and payment checkout are currently being finalised. Your selected plan has been saved for this session.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <Link
              href={`/${agentCode}/ctpl-insurance`}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#dfe7df] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] hover:bg-[#f1f2f0] focus-visible:outline-2 focus-visible:outline-[#006838] dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-main)] dark:hover:bg-[#303232] dark:focus-visible:outline-white"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Back to CTPL plans</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
