import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Header } from '@/components/layout/header'
import { BenefitsDetailView } from '@/components/ctpl-insurance/benefits-detail-view'
import { CTPL_NAV_ITEMS } from '@/constants/ctpl/nav'
import { CTPL_VEHICLE_CLASSES } from '@/constants/ctpl/vehicle-classes'
import { resolveAgentCode } from '@/lib/agent-code'

interface BenefitsPageProps {
  params: Promise<{ 'agent-code': string; slug: string }>
}

export async function generateMetadata({ params }: BenefitsPageProps): Promise<Metadata> {
  const { 'agent-code': rawAgentCode, slug } = await params
  const agentCode = resolveAgentCode(rawAgentCode)
  const cls = CTPL_VEHICLE_CLASSES.find((c) => c.benefitPageSlug === slug)

  if (!cls) {
    return {
      title: 'CTPL Benefits | One Insurance',
    }
  }

  return {
    title: `${cls.title} CTPL Benefits & Coverage | One Insurance`,
    description: `${cls.subtitle}. Review full CTPL benefits, statutory limits, eligibility, and live insurer quotes for ${cls.title.toLowerCase()}.`,
    alternates: {
      canonical: `/${agentCode}/ctpl-insurance/benefits/${cls.benefitPageSlug}`,
    },
  }
}

export default async function CtplBenefitsPage({ params }: BenefitsPageProps) {
  const { 'agent-code': rawAgentCode, slug } = await params
  const agentCode = resolveAgentCode(rawAgentCode)
  const cls = CTPL_VEHICLE_CLASSES.find((c) => c.benefitPageSlug === slug)

  if (!cls) {
    notFound()
  }

  return (
    <div className="min-h-screen bg-[#fcfdfb] text-[var(--text-main)] dark:bg-[#1c1e1e] dark:text-[var(--text-main)]">
      <a
        href="#main"
        className="sr-only fixed top-3 left-3 z-50 rounded-md bg-[#006838] px-4 py-3 text-white focus:not-sr-only focus:outline-2 focus:outline-white"
      >
        Skip to main content
      </a>

      <Header
        agentCode={agentCode}
        currentProductSlug="ctpl-insurance"
        customNavItems={CTPL_NAV_ITEMS}
        cta={{ label: 'All CTPL Plans', href: `/${agentCode}/ctpl-insurance#plans` }}
      />

      <main id="main" tabIndex={-1} className="focus:outline-hidden">
        <BenefitsDetailView agentCode={agentCode} cls={cls} />
      </main>
    </div>
  )
}
