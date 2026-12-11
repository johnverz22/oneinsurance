import Image from 'next/image'
import { CalendarDays, MapPin, Plane, Users } from 'lucide-react'

const HIGHLIGHTS = [
  { icon: MapPin, label: 'Your destination' },
  { icon: CalendarDays, label: 'Your travel dates' },
  { icon: Users, label: 'Who’s travelling' },
] as const

export function QuoteCoverPanel() {
  return (
    <aside
      aria-label="Get a travel insurance quote"
      className="relative flex h-[140px] w-full shrink-0 flex-col justify-between overflow-hidden bg-[#0a2618] text-white sm:h-[200px] lg:h-auto lg:w-[420px]"
    >
      <Image
        src="/images/travel-insurance/quote-cover.webp"
        alt=""
        fill
        priority
        sizes="(min-width:1024px) 420px, 100vw"
        className="object-cover object-[50%_35%]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0a2618]/80 via-[#0a2618]/55 to-[#0a2618]/85"
      />

      <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-7 lg:p-9">
        <div>
          <div className="mb-3 hidden size-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-xs lg:inline-flex">
            <Plane className="size-5 text-white" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Get a quote
          </h2>
          <p className="mt-2 hidden max-w-sm text-sm leading-relaxed text-white/95 sm:block">
            Tell us where you’re going. Start your travel insurance journey with your trip details.
          </p>

          <ul className="mt-8 hidden space-y-4 lg:block" aria-label="What you will enter">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-sm font-medium text-white">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <Icon className="size-4 text-white" aria-hidden="true" />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden text-xs leading-relaxed text-white/90 lg:block">
          For air travel only. Benefits and eligibility vary by plan and provider.
        </p>
      </div>
    </aside>
  )
}
