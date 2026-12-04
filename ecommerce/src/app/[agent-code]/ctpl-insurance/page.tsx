import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { HeroSection } from '@/components/ctpl-insurance/hero-section'
import { InsurerLogosStrip } from '@/components/ctpl-insurance/insurer-logos-strip'
import { MotorComparisonEmbed } from '@/components/ctpl-insurance/motor-comparison-embed'
import { CtplCoverageSection } from '@/components/ctpl-insurance/ctpl-coverage-section'
import { BackToTop } from '@/components/ctpl-insurance/back-to-top'
import { GetCtplSection } from '@/components/ctpl-insurance/get-ctpl-section'
import {
  CoverageDesignedAroundYouSection,
  ClaimsSupportSection,
} from '@/components/ctpl-insurance/support-sections'
import { FaqSection } from '@/components/ctpl-insurance/faq-section'
import { CTPL_FAQS } from '@/constants/ctpl/faqs'
import { CTPL_NAV_ITEMS } from '@/constants/ctpl/nav'
import { PRIMARY_AGENT_CODE, resolveAgentCode } from '@/lib/agent-code'

interface PageProps {
  params: Promise<{ 'agent-code': string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await params
  const canonicalPath = `/${PRIMARY_AGENT_CODE}/ctpl-insurance`

  return {
    title: 'CTPL Insurance for LTO Registration | One Insurance',
    description:
      'Compare Compulsory Third Party Liability (CTPL) plans for motorcycles, private cars, trucks, and public utility vehicles for LTO registration.',
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: 'CTPL Insurance for LTO Registration | One Insurance',
      description:
        'See what CTPL covers, compare live plans across partner insurers, and prepare your Certificate of Cover for LTO registration.',
      type: 'website',
      url: canonicalPath,
    },
  }
}

export default async function CtplInsuranceLandingPage({ params }: PageProps) {
  const { 'agent-code': rawAgentCode } = await params
  const agentCode = resolveAgentCode(rawAgentCode)

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: CTPL_FAQS.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.a,
      },
    })),
  }

  return (
    <div className="min-h-screen bg-[#fcfdfb] font-sans text-base text-[var(--text-main)] antialiased dark:bg-[#1c1e1e] dark:text-[var(--text-main)]">
      {/* FAQ Schema JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      {/* Accessible Skip Link */}
      <a
        href="#main"
        className="sr-only fixed top-3 left-3 z-50 rounded-md bg-[#006838] px-4 py-3 text-white focus:not-sr-only focus:outline-2 focus:outline-white"
      >
        Skip to main content
      </a>

      {/* Header */}
      <Header
        agentCode={agentCode}
        currentProductSlug="ctpl-insurance"
        customNavItems={CTPL_NAV_ITEMS}
        cta={null}
      />

      {/* Main Content */}
      <main id="main" tabIndex={-1} className="focus:outline-hidden">
        <HeroSection />
        <InsurerLogosStrip />
        <MotorComparisonEmbed />
        <CtplCoverageSection />
        {/* Not in the v1 mockup: kept because it is the entry point to the live compare-quote flow */}
        <GetCtplSection agentCode={agentCode} />
        <CoverageDesignedAroundYouSection />
        <ClaimsSupportSection />
        <FaqSection />
      </main>

      <BackToTop />
    </div>
  )
}
