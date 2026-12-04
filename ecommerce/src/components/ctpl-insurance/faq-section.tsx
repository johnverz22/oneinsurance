'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, HelpCircle } from 'lucide-react'
import { CTPL_FAQS, type CtplFaqItem } from '@/constants/ctpl/faqs'

function FaqDetailsItem({
  faq,
  openFromHash,
}: {
  faq: CtplFaqItem
  openFromHash: boolean
}) {
  return (
    <details
      id={faq.id}
      open={openFromHash || undefined}
      className="travel-faq scroll-mt-24 border-b border-[#dfe7df] dark:border-[#3d4140]"
    >
      <summary className="travel-faq__question flex min-h-16 cursor-pointer list-none items-start gap-3 px-3 py-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#006838] dark:focus-visible:outline-white">
        <HelpCircle
          className="travel-faq__help mt-0.5 shrink-0 text-[#006838] dark:text-[#d0e3c8]"
          aria-hidden="true"
        />
        <span className="grow leading-6 text-[#006838] dark:text-[#d0e3c8]">
          {faq.q}
        </span>
        <ChevronDown
          className="travel-faq__chevron mt-0.5 shrink-0 text-[var(--text-sub)] dark:text-[var(--text-sub)]"
          aria-hidden="true"
        />
      </summary>
      <div className="px-3 pb-5 pl-11">
        <p className="text-base leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
          {faq.a}
        </p>
      </div>
    </details>
  )
}

interface FaqFooterLink {
  label: string
  href: string
  external?: boolean
}

interface FaqSectionProps {
  faqs?: CtplFaqItem[]
  subtitle?: string
  footerLink?: FaqFooterLink
}

export function FaqSection({
  faqs = CTPL_FAQS,
  subtitle = 'Find answers about basic CTPL coverage, proof of insurance, and what to do if you need to make a claim.',
  footerLink = {
    label: 'Read the Insurance Commission’s CTPL FAQs',
    href: 'https://site.insurance.gov.ph/faqs/',
    external: true,
  },
}: FaqSectionProps) {
  const [hashId, setHashId] = useState<string>('')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const syncHash = () => {
      const hash = window.location.hash.replace('#', '')
      if (hash && faqs.some((f) => f.id === hash)) {
        setHashId(hash)
        window.setTimeout(() => {
          const el = document.getElementById(hash)
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
        }, 200)
      }
    }
    const rafId = window.requestAnimationFrame(syncHash)
    window.addEventListener('hashchange', syncHash)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('hashchange', syncHash)
    }
  }, [faqs])

  const splitIndex = Math.ceil(faqs.length / 2)
  const col1Faqs = faqs.slice(0, splitIndex)
  const col2Faqs = faqs.slice(splitIndex)

  return (
    <section
      id="faqs"
      aria-labelledby="faq-title"
      className="mx-auto max-w-7xl scroll-mt-24 px-5 py-14 sm:px-8 lg:py-20"
    >
      <div className="rounded-2xl border border-[#dfe7df] bg-white p-5 sm:p-8 lg:p-12 dark:border-[#3d4140] dark:bg-[#262828]">
        <span className="inline-flex rounded-full bg-[#f1f2f0] px-3 py-1 text-xs font-semibold text-[#006838] dark:bg-[#303232] dark:text-[#d0e3c8]">
          FAQs
        </span>
        <h2
          id="faq-title"
          className="mt-4 text-3xl font-semibold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
        >
          Frequently asked questions
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
          {subtitle}
        </p>

        <div className="mt-9 grid items-start gap-x-8 lg:grid-cols-2 lg:gap-x-12">
          <div>
            {col1Faqs.map((faq) => (
              <FaqDetailsItem
                key={faq.id}
                faq={faq}
                openFromHash={hashId === faq.id}
              />
            ))}
          </div>
          <div>
            {col2Faqs.map((faq) => (
              <FaqDetailsItem
                key={faq.id}
                faq={faq}
                openFromHash={hashId === faq.id}
              />
            ))}
          </div>
        </div>

        <a
          href={footerLink.href}
          target={footerLink.external ? '_blank' : undefined}
          rel={footerLink.external ? 'noopener noreferrer' : undefined}
          className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#006838] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] dark:text-[var(--text-main)] dark:focus-visible:outline-white"
        >
          {footerLink.label}
        </a>
      </div>
    </section>
  )
}
