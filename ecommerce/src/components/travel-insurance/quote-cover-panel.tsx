import { CalendarDays, MapPin, Users } from 'lucide-react'

const HIGHLIGHTS = [
  { icon: MapPin, label: 'Your destination' },
  { icon: CalendarDays, label: 'Your travel dates' },
  { icon: Users, label: 'Who\u2019s traveling' },
] as const

/**
 * The cover image lives in its own layer that never changes size: on desktop it is
 * pinned (sticky) at viewport height inside the panel, so when the form grows
 * (extra travellers) the panel just reveals more of the same image instead of
 * rescaling it. The parent wrapper must use overflow-clip (not overflow-hidden),
 * otherwise sticky has no effect.
 */
export function QuoteCoverPanel() {
  return (
    <aside
      aria-label="Get a travel insurance quote"
      className="relative isolate flex h-[140px] w-full shrink-0 flex-col overflow-clip bg-[#0a2618] text-white sm:h-[200px] lg:h-auto lg:w-[420px]"
    >
      <div aria-hidden="true" className="absolute inset-0">
        <div className="h-full bg-[url('/images/travel-insurance/quote-cover.webp')] bg-cover bg-[position:50%_30%] bg-no-repeat lg:sticky lg:top-0 lg:h-dvh">
          <div className="size-full bg-gradient-to-b from-[#0a2618]/70 via-[#0a2618]/30 to-[#0a2618]/60" />
        </div>
      </div>

      <div className="relative z-10 flex flex-1 flex-col justify-between p-5 sm:p-7 lg:p-9">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Get a quote
          </h2>
          <p className="mt-2 hidden max-w-sm text-sm leading-relaxed text-white/95 sm:block">
            Tell us where you're going. Start your travel insurance journey with your trip details.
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

        <p className="mt-8 hidden text-xs leading-relaxed text-white/90 lg:block">
          For air travel only. Benefits and eligibility vary by plan and provider.
        </p>
      </div>
    </aside>
  )
}
