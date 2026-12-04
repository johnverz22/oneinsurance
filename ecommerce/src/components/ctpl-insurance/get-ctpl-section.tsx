import { useId } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { CTPL_VEHICLE_CLASSES, type CtplVehicleClassDef } from '@/constants/ctpl/vehicle-classes'
import { cn } from '@/lib/utils'

function MotorcycleCoilBackdrop() {
  const gradId = useId()
  const rings = [
    { r: 363, dash: '1939 2281', rot: 360, op: 0.05 },
    { r: 346.5, dash: '1762 2177', rot: 343, op: 0.1 },
    { r: 330, dash: '1595 2073', rot: 326, op: 0.14 },
    { r: 313.5, dash: '1435 1970', rot: 309, op: 0.19 },
    { r: 297, dash: '1284 1866', rot: 291, op: 0.23 },
    { r: 280.5, dash: '1141 1762', rot: 274, op: 0.28 },
    { r: 264, dash: '1007 1659', rot: 257, op: 0.32 },
    { r: 247.5, dash: '881 1555', rot: 240, op: 0.37 },
    { r: 231, dash: '764 1451', rot: 223, op: 0.41 },
    { r: 214.5, dash: '655 1348', rot: 206, op: 0.46 },
    { r: 198, dash: '554 1244', rot: 189, op: 0.5 },
    { r: 181.5, dash: '462 1140', rot: 171, op: 0.55 },
    { r: 165, dash: '378 1037', rot: 154, op: 0.59 },
    { r: 148.5, dash: '302 933', rot: 137, op: 0.64 },
    { r: 132, dash: '235 829', rot: 120, op: 0.68 },
    { r: 115.5, dash: '176 726', rot: 103, op: 0.73 },
    { r: 99, dash: '126 622', rot: 86, op: 0.77 },
    { r: 82.5, dash: '84 518', rot: 69, op: 0.82 },
    { r: 66, dash: '50 415', rot: 51, op: 0.86 },
    { r: 49.5, dash: '25 311', rot: 34, op: 0.91 },
    { r: 33, dash: '8 207', rot: 17, op: 0.95 },
    { r: 16.5, dash: '0 104', rot: 0, op: 1 },
  ]

  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full scale-150"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 800 800"
      opacity="0.29"
    >
      <defs>
        <linearGradient id={gradId} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop stopColor="hsl(0, 0%, 53%)" offset="0%" />
          <stop stopColor="hsl(90, 69%, 72%)" offset="100%" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${gradId})`} fill="none" strokeLinecap="round">
        {rings.map((ring) => (
          <circle
            key={ring.r}
            r={ring.r}
            cx="400"
            cy="400"
            strokeWidth="7"
            strokeDasharray={ring.dash}
            transform={ring.rot ? `rotate(${ring.rot}, 400, 400)` : undefined}
            opacity={ring.op}
          />
        ))}
      </g>
    </svg>
  )
}

function WaveCardBackdrop() {
  const gradId = useId()
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full -translate-y-[30%] scale-110"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 800 400"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradId}>
          <stop stopColor="hsl(37, 99%, 67%)" offset="0" />
          <stop stopColor="hsl(316, 73%, 52%)" offset="1" />
        </linearGradient>
      </defs>
      <path
        d="M55.605369567871094,130.04483032226562C77.57846196492513,115.69505500793457,176.5321159362793,22.869945526123047,187.4439239501953,43.9461784362793C198.35573196411133,65.02241134643555,90.28398895263672,253.96112187703451,121.07621765136719,256.5022277832031C151.86844635009766,259.04333368937176,342.0029780069987,64.57398096720378,372.1972961425781,59.192813873291016C402.39161427815753,53.81164677937826,272.7951914469401,227.05528513590494,302.24212646484375,224.21522521972656C331.6890614827474,221.3751653035482,526.0089518229166,22.272034962972004,548.87890625,42.1524543762207C571.7488606770834,62.032873789469406,437.6681315104167,315.0971457163493,439.46185302734375,343.49774169921875C441.2555745442708,371.8983376820882,539.4618631998698,221.82359313964844,559.6412353515625,212.5560302734375C579.8206075032552,203.28846740722656,544.0956319173177,292.3766682942708,560.5380859375,287.8923645019531C576.9805399576823,283.40806070963544,633.7817586263021,186.24811808268228,658.2959594726562,185.65020751953125C682.8101603190104,185.05229695638022,684.3049112955729,287.44391377766925,707.623291015625,284.3049011230469C730.9416707356771,281.1658884684245,783.1090799967448,186.39759318033853,798.2062377929688,166.81613159179688"
        fill="none"
        strokeWidth="25"
        stroke={`url(#${gradId})`}
        strokeLinecap="round"
      />
    </svg>
  )
}

export function CtplCertificateCard({ cls }: { cls: CtplVehicleClassDef }) {
  const isMotorcycle = cls.code === 'MOTORCYCLE'
  const isPrivateCar = cls.code === 'PRIVATECAR'
  const showCardOverlays = isMotorcycle || isPrivateCar

  return (
    <div className="ctpl-v2-product__card @container relative mx-auto aspect-[500/303] w-full max-w-[31.25rem] overflow-hidden rounded-xl border border-[#dfe7df] bg-white shadow-lg dark:border-[#3d4140]">
      {isMotorcycle ? (
        <MotorcycleCoilBackdrop />
      ) : isPrivateCar ? (
        <img
          src="/images/mockups/ctpl/private-car-reflection.svg"
          alt=""
          className="pointer-events-none absolute inset-0 size-full object-cover"
        />
      ) : (
        <WaveCardBackdrop />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/0 to-white/40"
      />

      {cls.imageSlug && (
        <div
          aria-hidden="true"
          className={cn(
            'absolute inset-0 translate-y-[10%] bg-no-repeat',
            isMotorcycle
              ? '-translate-x-[10%] bg-contain bg-left'
              : '-translate-x-[24%] bg-[length:74%_auto] bg-left-bottom'
          )}
          style={{ backgroundImage: `url('/images/mockups/ctpl/${cls.imageSlug}')` }}
        />
      )}

      {showCardOverlays && (
        <div className="absolute top-[10.6%] right-[5.6%] text-right">
          <p className="text-[6.4cqw] leading-[1.22] font-semibold text-[#006838]">
            {cls.title}
          </p>
          <p className="mt-[0.6cqw] text-[2.8cqw] leading-[1.22]">
            <span className="font-semibold text-[#b88e28]">CTPL</span>{' '}
            <span className="text-[#0c0d0d]">₱200,000.00</span>
          </p>
        </div>
      )}

      {showCardOverlays && cls.modelBadge && (
        <p className="absolute bottom-[10.2%] left-[6%] rounded-full bg-[#006838] px-3 py-1 text-[2.8cqw] font-semibold uppercase tracking-wide text-white">
          <span className="sr-only">Model: </span>
          {cls.modelBadge}
        </p>
      )}

      {showCardOverlays && cls.samplePolicyNo && (
        <p className="absolute right-[6%] bottom-[10.2%] font-mono text-[4cqw] leading-[1.2] tracking-[0.06em] text-[#0c0d0d]">
          <span className="sr-only">Sample policy number: </span>
          {cls.samplePolicyNo}
        </p>
      )}
    </div>
  )
}

interface VehicleClassRowProps {
  agentCode: string
  cls: CtplVehicleClassDef
}

function CtplProductRow({ agentCode, cls }: VehicleClassRowProps) {
  return (
    <article className="ctpl-v2-product group bg-white even:bg-[#fcfdfb] dark:bg-[#1c1e1e] dark:even:bg-[#262828]">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-12 sm:px-8 md:grid-cols-2 md:gap-12 lg:grid-cols-[1fr_0.86fr] lg:gap-24 lg:py-16">
        <CtplCertificateCard cls={cls} />

        {/* Right column: title, gold subtitle, benefit pills, single green link */}
        <div className="min-w-0 lg:pl-4">
          <h3 className="text-2xl font-bold leading-tight text-[var(--text-main)] sm:text-3xl dark:text-[var(--text-main)]">
            {cls.title}
          </h3>
          <p className="mt-1 text-base leading-5 text-[#8f641a] dark:text-[#d6bd7d]">
            {cls.subtitle}
          </p>

          <ul role="list" className="mt-7 flex flex-col items-start gap-1">
            {cls.benefitBullets.map((bullet) => (
              <li
                key={bullet}
                className="group/benefit flex min-h-[2.625rem] max-w-full items-start gap-2.5 rounded-lg bg-[#fcfdfb] px-3 py-2.5 text-base leading-[1.375rem] text-[var(--text-main)] group-even:bg-white hover:bg-[#5faf1a] hover:text-white group-even:hover:bg-[#5faf1a] dark:bg-[#262828] dark:text-[var(--text-main)] dark:group-even:bg-[#303232] dark:hover:bg-[#5faf1a] dark:hover:text-white dark:group-even:hover:bg-[#5faf1a] motion-safe:transition-colors"
              >
                <img
                  src="/images/mockups/ctpl/benefit-shield.svg"
                  alt=""
                  className="mt-px w-auto shrink-0 group-hover/benefit:brightness-0 group-hover/benefit:invert dark:brightness-0 dark:invert"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="mt-7">
            <Link
              href={`/${agentCode}/ctpl-insurance/benefits/${cls.benefitPageSlug}`}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#006838] px-5 py-3 text-base font-semibold text-white hover:bg-[#00552e] active:bg-[#004525] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] sm:w-auto dark:focus-visible:outline-white"
            >
              <span>See full benefits</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}

interface GetCtplSectionProps {
  agentCode: string
}

export function GetCtplSection({ agentCode }: GetCtplSectionProps) {
  return (
    <section
      id="plans"
      aria-labelledby="plans-title"
      className="scroll-mt-24 border-y border-[#dfe7df] bg-white py-14 sm:py-16 dark:border-[#3d4140] dark:bg-[#1c1e1e]"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#006838] dark:text-[#d0e3c8]">
            Compulsory motor insurance
          </p>
          <h2
            id="plans-title"
            className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            Choose your CTPL plan
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Each cover is grouped by vehicle class, which is how CTPL premiums are set. Open a plan for its full benefits.
          </p>
        </div>
      </div>

      {/* All 7 vehicle classes as alternating rows */}
      <div className="mt-14">
        {CTPL_VEHICLE_CLASSES.map((cls) => (
          <CtplProductRow key={cls.code} agentCode={agentCode} cls={cls} />
        ))}
      </div>

      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <p className="mt-8 text-xs leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
          Benefit limits follow Insurance Commission Memorandum Circular 2024-01; verify product details and final premiums with the issuing insurer.
        </p>
      </div>
    </section>
  )
}
