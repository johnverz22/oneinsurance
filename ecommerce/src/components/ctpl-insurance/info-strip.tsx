import { Users, FileCheck2, CalendarClock, ShieldCheck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface InfoCard {
  title: string
  description: string
  icon: LucideIcon
}

const INFO_CARDS: InfoCard[] = [
  {
    title: 'Who can use it',
    description:
      'Any registered vehicle owner needs CTPL. The plan you choose depends on your vehicle class.',
    icon: Users,
  },
  {
    title: 'How to use it',
    description:
      'Keep your Certificate of Cover ready and confirm with your insurer how it is submitted for LTO registration.',
    icon: FileCheck2,
  },
  {
    title: 'Validity',
    description:
      'CTPL comes in one-year and three-year terms. Check the dates shown on your certificate.',
    icon: CalendarClock,
  },
  {
    title: 'Claims',
    description:
      'Eligible injury or death claims can be paid without proving fault, up to the no-fault limit in your policy’s schedule of benefits.',
    icon: ShieldCheck,
  },
]

export function InfoStrip() {
  return (
    <section
      aria-labelledby="ctpl-info-strip-title"
      className="border-b border-[#dfe7df] bg-[#e2eddb] py-12 sm:py-16 dark:border-[#3d4140] dark:bg-[#171919]"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <h2 id="ctpl-info-strip-title" className="sr-only">
          Key CTPL facts
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {INFO_CARDS.map((card) => {
            const Icon = card.icon
            return (
              <article
                key={card.title}
                className="flex flex-col rounded-lg border border-[#dfe7df] bg-white p-6 dark:border-[#3d4140] dark:bg-[#262828]"
              >
                <div className="flex size-10 items-center justify-center rounded-md bg-[#e2eddb] text-[#006838] dark:bg-[#304538] dark:text-[#d0e3c8]">
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--text-main)] dark:text-[var(--text-main)]">
                  {card.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-[var(--text-sub)] dark:text-[var(--text-sub)]">
                  {card.description}
                </p>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
