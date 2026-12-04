import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { HealthHeroSection } from '@/components/health-insurance/hero-section'
import { HealthComparisonEmbed } from '@/components/health-insurance/health-comparison-embed'
import { HealthCoverageSection } from '@/components/health-insurance/health-coverage-section'
import { InsurerLogosStrip } from '@/components/ctpl-insurance/insurer-logos-strip'
import { BackToTop } from '@/components/ctpl-insurance/back-to-top'
import {
  CoverageDesignedAroundYouSection,
  ClaimsSupportSection,
} from '@/components/ctpl-insurance/support-sections'
import { FaqSection } from '@/components/ctpl-insurance/faq-section'
import { HEALTH_FAQS } from '@/constants/health/faqs'
import { HEALTH_NAV_ITEMS } from '@/constants/health/nav'
import { PRIMARY_AGENT_CODE, resolveAgentCode } from '@/lib/agent-code'

interface PageProps {
  params: Promise<{ 'agent-code': string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  await params
  const canonicalPath = `/${PRIMARY_AGENT_CODE}/health-insurance`

  return {
    title: 'Health Insurance for You and Your Family | One Insurance',
    description:
      'Compare health insurance options for yourself or your family and get help from IFRC Insurance.',
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: 'Health Insurance for You and Your Family | One Insurance',
      description:
        'Compare options for everyday healthcare and critical illness protection, including Maxicare PRIMA and Oona Critical Illness.',
      type: 'website',
      url: canonicalPath,
    },
  }
}

export default async function HealthInsuranceLandingPage({ params }: PageProps) {
  const { 'agent-code': rawAgentCode } = await params
  const agentCode = resolveAgentCode(rawAgentCode)

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HEALTH_FAQS.map((faq) => ({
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
        currentProductSlug="health-insurance"
        customNavItems={HEALTH_NAV_ITEMS}
        cta={null}
      />

      {/* Main Content */}
      <main id="main" tabIndex={-1} className="focus:outline-hidden">
        <HealthHeroSection />
        <InsurerLogosStrip />
        <HealthComparisonEmbed />
        <HealthCoverageSection />
        <CoverageDesignedAroundYouSection />
        <ClaimsSupportSection />
        <FaqSection
          faqs={HEALTH_FAQS}
          subtitle="Find answers about the comparison form, plan terms and where to get help."
          footerLink={{
            label: 'Talk to the IFRC sales team',
            href: '#coverage-designed-around-you',
          }}
        />
      </main>

      <BackToTop />
    </div>
  )
}
