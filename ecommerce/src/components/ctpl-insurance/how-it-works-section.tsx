'use client'

import { useEffect } from 'react'
import { FileCheck, IdCard, Search } from 'lucide-react'

const LTO_STEPS = [
  {
    title: 'Check your vehicle details',
    description:
      'Have your vehicle records handy and make sure the details you give your insurer match the registration records.',
    icon: IdCard,
  },
  {
    title: 'Arrange cover with an insurer',
    description:
      'Confirm the vehicle details and coverage dates with an insurer authorized to issue CTPL.',
    icon: Search,
  },
  {
    title: 'Keep your Certificate of Cover',
    description:
      'Save the certificate and confirm with your insurer how proof of cover is submitted or validated for your LTO transaction.',
    icon: FileCheck,
  },
]

export function HowItWorksSection() {
  // Journey timeline scroll animation (mirrors travel-insurance)
  useEffect(() => {
    const container = document.querySelector<HTMLElement>('[data-travel-journey]')
    if (!container) return

    const steps = Array.from(container.querySelectorAll<HTMLElement>('[data-journey-step]'))
    const markers = steps
      .map((s) => s.querySelector<HTMLElement>('[data-journey-marker]'))
      .filter(Boolean) as HTMLElement[]
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    let rafId: number | null = null
    let state: Array<{ active: boolean; progress: number }> = []

    const update = () => {
      rafId = null
      const threshold = window.innerHeight * 0.75
      const markerCenters = markers.map((m) => {
        const rect = m.getBoundingClientRect()
        return rect.top + rect.height / 2
      })

      state = markerCenters.map((markerPos, i) => ({
        active: i === 0 || markerPos <= threshold,
        progress:
          i === markerCenters.length - 1
            ? 0
            : Math.max(0, Math.min(1, (threshold - markerPos) / (markerCenters[i + 1] - markerPos))),
      }))

      steps.forEach((step, idx) => {
        const itemState = state[idx]
        const isActive = reducedMotion.matches || idx === 0 || Boolean(itemState?.active)
        step.classList.toggle('is-active', isActive)
        step.style.setProperty(
          '--journey-progress',
          reducedMotion.matches ? '1' : String(itemState?.progress ?? 0)
        )
      })
      container.classList.add('is-enhanced')
    }

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(update)
      }
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate)
    reducedMotion.addEventListener('change', scheduleUpdate)

    update()

    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      reducedMotion.removeEventListener('change', scheduleUpdate)
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <section
      id="how-it-works"
      aria-labelledby="steps-title"
      className="w-full scroll-mt-24 px-5 py-14 sm:px-8 lg:px-12 lg:py-20"
    >
      <div className="mx-auto grid max-w-3xl items-start">
        <div className="min-w-0 rounded-2xl p-4 sm:p-6 lg:p-[6.25rem]">
          <h2
            id="steps-title"
            className="text-3xl font-semibold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            How to prepare for LTO registration
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Have your vehicle details and proof of insurance ready for registration or renewal.
          </p>

          <ol data-travel-journey className="travel-journey mt-10">
            {LTO_STEPS.map((step, index) => {
              const Icon = step.icon
              return (
                <li
                  key={step.title}
                  data-journey-step
                  className={`travel-journey__step${index === 0 ? ' is-active' : ''}`}
                >
                  <span data-journey-marker className="travel-journey__marker" aria-hidden="true">
                    <Icon className="size-6" />
                  </span>
                  <div className="travel-journey__panel">
                    <h3 className="travel-journey__title text-lg font-semibold sm:text-xl">
                      <span className="sr-only">Step {index + 1}: </span>
                      {step.title}
                    </h3>
                    <p className="mt-2 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                      {step.description}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>

          <a
            href="https://www.lto.gov.ph/wp-content/uploads/2024/05/LTO_CC_05-30-2024.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-[#006838] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] dark:text-[#d0e3c8] dark:focus-visible:outline-white"
          >
            Read the LTO registration guidance
          </a>
        </div>
      </div>
    </section>
  )
}
