import type { CSSProperties } from 'react'

interface CoverageCard {
  title: string
  description: string
  iconUrl: string
}

const COVERAGE_CARDS: CoverageCard[] = [
  {
    title: 'Third-party injury',
    description:
      'Eligible bodily injury claims can include certain medical expenses, subject to the benefit schedule.',
    iconUrl: '/images/mockups/travel-insurance/shared/icons/first-aid-kit.svg',
  },
  {
    title: 'Death benefit',
    description:
      'For an eligible death claim, the benefit includes burial and funeral expenses within the applicable limit.',
    iconUrl: '/images/mockups/travel-insurance/shared/icons/heart-handshake.svg',
  },
  {
    title: 'Liability limit',
    description:
      'The Insurance Commission sets a third-party liability limit of ₱200,000 per accident. Individual benefits have their own limits.',
    iconUrl: '/images/mockups/travel-insurance/shared/icons/shield-check.svg',
  },
  {
    title: 'Repairs and property damage',
    description:
      'Vehicle repairs and damage to someone else’s property fall outside basic CTPL cover.',
    iconUrl: '/images/mockups/travel-insurance/shared/icons/file-check.svg',
  },
]

export function CtplCoverageSection() {
  return (
    <section
      id="coverage"
      aria-labelledby="coverage-title"
      className="travel-one-coverage scroll-mt-24 bg-white dark:bg-[#1c1e1e]"
    >
      <div className="mx-auto max-w-7xl px-5 pt-10 pb-14 sm:px-8 lg:pt-12 lg:pb-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#006838] dark:text-[#c4c7c5]">
            Compulsory motor insurance
          </p>
          <h2
            id="coverage-title"
            className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            What CTPL covers
          </h2>
          <p className="mt-4 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            CTPL helps compensate eligible people who are injured or killed in an accident involving the insured vehicle.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {COVERAGE_CARDS.map((card) => (
            <article
              key={card.title}
              className="landing-card travel-one-benefit rounded-lg border border-transparent bg-[#fcfdfb] px-6 py-7 shadow-lg shadow-[#559e45]/5 dark:bg-[#262828] dark:shadow-none"
            >
              <span
                aria-hidden="true"
                className="landing-card__icon travel-one-benefit__icon inline-flex size-12 items-center justify-center rounded-xl bg-[#f1f2f0] text-[#0c0d0d] dark:bg-[#303232] dark:text-white"
              >
                <span
                  className="landing-card__glyph size-7"
                  style={{ '--landing-card-icon-url': `url('${card.iconUrl}')` } as CSSProperties}
                />
              </span>
              <h3 className="mt-6 text-lg font-semibold text-[#006838] dark:text-[var(--text-main)]">
                {card.title}
              </h3>
              <p className="mt-3 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                {card.description}
              </p>
            </article>
          ))}
        </div>

        <p className="mx-auto mt-7 max-w-3xl text-center text-base leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
          The amount payable for a claim depends on the applicable benefit schedule and policy terms.
        </p>
      </div>
    </section>
  )
}
