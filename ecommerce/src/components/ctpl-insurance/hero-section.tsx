'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'

const HERO_BANNERS = [
  { src: '/images/mockups/ctpl/motorcycle.webp', alt: '' },
  { src: '/images/mockups/ctpl/sedan.webp', alt: '' },
  { src: '/images/mockups/ctpl/pickup.webp', alt: '' },
  { src: '/images/mockups/ctpl/suv.webp', alt: '' },
]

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

export function HeroSection() {
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_BANNERS.length)
    }, 4500)

    return () => window.clearInterval(timer)
  }, [])

  return (
    <section
      aria-labelledby="hero-title"
      className="travel-one-hero dark:bg-[#171919] travel-one-hero--banner-background"
    >
      <div className="travel-one-hero__inner">
        <div className="travel-one-hero__copy">
          <h1
            id="hero-title"
            className="text-[clamp(2.75rem,5vw,4.5rem)] leading-[1.08] font-semibold tracking-[-0.055em]"
          >
            CTPL insurance
            <br />
            <span>for LTO registration</span>
          </h1>
          <p className="mx-auto mt-7 max-w-md text-lg leading-8 lg:mx-0">
            See what CTPL covers and what proof you need to register or renew your vehicle.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-4 lg:justify-start">
            <a
              href="#compare-motor"
              onClick={(e) => scrollToTarget('compare-motor', e)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-base font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Compare motor insurance
            </a>
            <a
              href="#coverage"
              onClick={(e) => scrollToTarget('coverage', e)}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#006838] px-4 py-2 text-sm font-semibold text-[#006838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              See what’s covered
            </a>
          </div>
        </div>
      </div>

      <figure className="travel-one-hero__art insurance-hero-banners" aria-hidden="true">
        <div className="insurance-hero-banners__frame">
          {HERO_BANNERS.map((banner, index) => {
            const isActive = index === activeIndex
            return (
              <Image
                key={banner.src}
                src={banner.src}
                alt={banner.alt}
                width={1664}
                height={936}
                priority={index === 0}
                className={
                  isActive
                    ? 'is-entering opacity-100 transition-opacity duration-700 motion-reduce:transition-none'
                    : 'opacity-0 transition-opacity duration-700 motion-reduce:transition-none'
                }
              />
            )
          })}
          <div aria-hidden="true" className="insurance-hero-banners__blob insurance-hero-banners__blob--upper" />
          <div aria-hidden="true" className="insurance-hero-banners__blob insurance-hero-banners__blob--lower" />
        </div>
      </figure>
    </section>
  )
}
