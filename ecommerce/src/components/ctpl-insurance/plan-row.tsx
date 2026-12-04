'use client'

import { useState, useId } from 'react'
import Image from 'next/image'
import { ChevronDown, Check, ArrowRight } from 'lucide-react'
import { CARRIER_BRAND_COLORS, COMPANIES } from '@/constants/companies'
import { formatPHPAmount } from '@/utils/currency'
import { cn } from '@/lib/utils'
import type { CtplBenefit, CtplPlan } from '@/types/ctpl-insurance'

export function getPlanPremium(plan: CtplPlan): number | undefined {
  return plan.DuePremium ?? plan.GrossPremium ?? plan.BeforeVatPremium ?? plan.Premium
}

function formatBenefitLimit(benefit: CtplBenefit): string {
  const desc = benefit.DefaultLimitDesc?.trim()
  if (desc && desc !== '0') return desc
  const si = Number(String(benefit.Silimit ?? '').replace(/,/g, ''))
  if (!Number.isNaN(si) && si > 0) return formatPHPAmount(si)
  return 'Included'
}

interface PlanRowProps {
  plan: CtplPlan
  onSelect: (plan: CtplPlan) => void
}

export function PlanRow({ plan, onSelect }: PlanRowProps) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()

  const company = COMPANIES.find((c) => c.carrierCode === plan.CarrierCode)
  const brand = CARRIER_BRAND_COLORS[plan.CarrierCode]
  const logoSrc = brand?.planCardLogo ?? company?.image
  const logoWhite = brand?.logoWhite
  const invertInDark = brand?.invertLogo ?? false
  const insurerName = company?.companyName ?? plan.CarrierCode

  const premium = getPlanPremium(plan)
  const topBenefits = plan.MainBenefits.slice(0, 3)

  return (
    <article className="rounded-lg border border-[#dfe7df] bg-white p-5 transition-colors hover:border-[#c7d4c9] dark:border-[#3d4140] dark:bg-[#262828] dark:hover:border-[#565c58]">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        {/* Insurer + Plan Name */}
        <div className="flex min-w-0 items-center gap-3.5">
          {logoSrc ? (
            <div className="flex h-11 w-24 shrink-0 items-center justify-center rounded-md border border-[#dfe7df] bg-[#fcfdfb] px-2 dark:border-[#3d4140] dark:bg-[#1c1e1e]">
              {logoWhite ? (
                <>
                  <Image
                    src={logoSrc}
                    alt={insurerName}
                    width={84}
                    height={32}
                    className="h-7 w-auto max-w-[80px] object-contain dark:hidden"
                  />
                  <Image
                    src={logoWhite}
                    alt={insurerName}
                    width={84}
                    height={32}
                    className="hidden h-7 w-auto max-w-[80px] object-contain dark:block"
                  />
                </>
              ) : (
                <Image
                  src={logoSrc}
                  alt={insurerName}
                  width={84}
                  height={32}
                  className={cn(
                    'h-7 w-auto max-w-[80px] object-contain',
                    invertInDark && 'dark:brightness-0 dark:invert'
                  )}
                />
              )}
            </div>
          ) : (
            <div className="flex h-11 min-w-20 shrink-0 items-center justify-center rounded-md bg-[#e2eddb] px-3 text-xs font-bold text-[#006838] dark:bg-[#304538] dark:text-[#d0e3c8]">
              {plan.CarrierCode}
            </div>
          )}

          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] dark:text-[var(--text-muted)]">
              {insurerName}
            </p>
            <h4 className="truncate text-base font-bold text-[var(--text-main)] sm:text-lg dark:text-[var(--text-main)]">
              {plan.CarrierPlanDesc || plan.CarrierProductName}
            </h4>
          </div>
        </div>

        {/* Premium + Select CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
          <div className="text-left md:text-right">
            <span className="block text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)]">
              Annual premium
            </span>
            <span className="text-xl font-extrabold text-[#006838] dark:text-[#d0e3c8]">
              {premium !== undefined ? formatPHPAmount(premium) : '—'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(plan)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] dark:focus-visible:outline-white"
          >
            <span>Select plan</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Top 3 benefits */}
      {topBenefits.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-2 border-t border-[#dfe7df] pt-4 sm:grid-cols-3 dark:border-[#3d4140]">
          {topBenefits.map((b, i) => (
            <li
              key={`${b.BenefitDesc}-${i}`}
              className="flex items-start gap-2 text-sm text-[var(--text-sub)] dark:text-[var(--text-sub)]"
            >
              <Check
                className="mt-0.5 size-4 shrink-0 text-[#006838] dark:text-[#d0e3c8]"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="font-medium text-[var(--text-main)] dark:text-[var(--text-main)]">
                  {b.BenefitDesc}:
                </span>{' '}
                {formatBenefitLimit(b)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Expandable full benefits disclosure */}
      {plan.MainBenefits.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#006838] hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#006838] dark:text-[#d0e3c8] dark:focus-visible:outline-white"
          >
            <span>{expanded ? 'Hide full benefits' : `Full benefits (${plan.MainBenefits.length})`}</span>
            <ChevronDown
              className={cn('size-4 transition-transform duration-200', expanded && 'rotate-180')}
              aria-hidden="true"
            />
          </button>

          {expanded && (
            <div
              id={detailsId}
              className="mt-2 rounded-md border border-[#dfe7df] bg-[#f1f2f0] p-4 dark:border-[#3d4140] dark:bg-[#303232]"
            >
              <dl className="divide-y divide-[#dfe7df] dark:divide-[#3d4140]">
                {plan.MainBenefits.map((b, i) => (
                  <div
                    key={`${b.BenefitDesc}-full-${i}`}
                    className="flex flex-col justify-between gap-1 py-2 text-sm sm:flex-row sm:items-center sm:gap-4"
                  >
                    <dt className="font-medium text-[var(--text-main)] dark:text-[var(--text-main)]">
                      {b.BenefitDesc}
                    </dt>
                    <dd className="font-semibold text-[#006838] dark:text-[#d0e3c8]">
                      {formatBenefitLimit(b)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}
    </article>
  )
}
