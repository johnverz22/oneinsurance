import { ContactList, type ContactPerson } from './contact-list'
import { PresentationModal } from './presentation-modal'

const SALES_EXECUTIVES: ContactPerson[] = [
  {
    role: 'Medical & HMO',
    name: 'Cloden Malate',
    photo: '/images/mockups/sales-team/cloden-malate.png',
    phone: '+63 995 643 9820',
    viberNumber: '%2B639956439820',
  },
  {
    role: 'Travel & Non-Life',
    name: 'Kim Alcantara',
    photo: '/images/mockups/sales-team/kim-alcantara.png',
    phone: '+63 991 836 3873',
    viberNumber: '%2B639918363873',
  },
]

const SERVICING_TEAM: ContactPerson[] = [
  {
    role: 'Business Support Manager',
    name: 'Ronjie Aguilar',
    photo: '/images/mockups/servicing-team/ronjie-aguilar.png',
    phone: '+63 998 531 1088',
    viberNumber: '%2B639985311088',
  },
  {
    role: 'Business Support Officer',
    name: 'Sweet Lumogdang',
    photo: '/images/mockups/servicing-team/sweet-lumogdang.png',
    phone: '+63 968 110 5889',
    viberNumber: '%2B639681105889',
  },
]

export function CoverageDesignedAroundYouSection() {
  return (
    <section
      id="coverage-designed-around-you"
      aria-labelledby="coverage-designed-around-you-title"
      className="scroll-mt-24 bg-white dark:bg-[#1c1e1e]"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:items-start lg:gap-16 lg:py-20">
        <div>
          <h2
            id="coverage-designed-around-you-title"
            className="text-3xl font-semibold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            Coverage Designed Around You
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Find coverage that fits your needs, from medical insurance and HMO plans to travel protection and other non-life insurance.
          </p>
          <a
            href="https://sites.google.com/ifrcinsurance.com/ifrcinsuranceagencyinc/our-products"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-base font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] sm:w-auto dark:focus-visible:outline-white"
          >
            Explore Our Products
          </a>
        </div>

        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[var(--text-main)] dark:text-[var(--text-main)]">
            Need help choosing the right coverage?
          </h3>
          <p className="mt-2 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Connect with one of our sales executives.
          </p>

          <ContactList people={SALES_EXECUTIVES} />

          <PresentationModal />
        </div>
      </div>
    </section>
  )
}

export function ClaimsSupportSection() {
  return (
    <section
      id="claims-support"
      aria-labelledby="claims-support-title"
      className="scroll-mt-24 bg-[#fcfdfb] dark:bg-[#262828]"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:items-start lg:gap-16 lg:py-20">
        <div>
          <h2
            id="claims-support-title"
            className="text-3xl font-semibold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            Need to File a Claim? We&apos;ve Got You Covered.
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Our service team can guide you through the claims process after a medical emergency, travel disruption, or motor accident.
          </p>
          <a
            href="https://sites.google.com/ifrcinsurance.com/ifrcinsuranceagencyinc/claims"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-base font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] sm:w-auto dark:focus-visible:outline-white"
          >
            Notify Our Service Team
          </a>
        </div>

        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[var(--text-main)] dark:text-[var(--text-main)]">
            Assigned Servicing Team
          </h3>

          <ContactList people={SERVICING_TEAM} />
        </div>
      </div>
    </section>
  )
}
