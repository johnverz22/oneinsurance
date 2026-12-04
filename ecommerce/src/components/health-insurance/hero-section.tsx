'use client'

import Image from 'next/image'

function scrollToTarget(targetId: string, e: React.MouseEvent<HTMLAnchorElement>) {
  e.preventDefault()
  const target = document.getElementById(targetId)
  if (!target) return

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' })

  const focusDelay = prefersReducedMotion ? 0 : 350
  window.setTimeout(() => {
    const firstInteractive = target.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'
    )
    if (firstInteractive) {
      firstInteractive.focus({ preventScroll: true })
    } else {
      target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
    }
  }, focusDelay)
}

export function HealthHeroSection() {
  return (
    <section
      data-customer-hero
      aria-labelledby="hero-title"
      className="travel-one-hero dark:bg-[#171919] travel-one-hero--banner-background"
    >
      <div className="travel-one-hero__inner">
        <div className="travel-one-hero__copy">
          <h1
            id="hero-title"
            className="text-[clamp(2.75rem,5vw,4.5rem)] leading-[1.08] font-semibold tracking-[-0.055em]"
          >
            Health insurance
            <br />
            <span>for you and your family</span>
          </h1>
          <p className="mx-auto mt-7 max-w-md text-lg leading-8 lg:mx-0">
            Compare options for everyday healthcare and critical illness protection.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-4 lg:justify-start">
            <a
              href="#compare-health"
              onClick={(e) => scrollToTarget('compare-health', e)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-base font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Compare health insurance
            </a>
            <a
              href="#coverage"
              onClick={(e) => scrollToTarget('coverage', e)}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#006838] px-4 py-2 text-sm font-semibold text-[#006838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Explore coverage
            </a>
          </div>
        </div>
      </div>

      <figure className="travel-one-hero__art insurance-hero-banners" aria-hidden="true">
        <div className="insurance-hero-banners__frame">
          <Image
            src="/images/mockups/health/clinic-consultation.webp"
            alt=""
            width={1664}
            height={936}
            priority
            className="is-entering"
          />
        </div>
      </figure>
    </section>
  )
}
