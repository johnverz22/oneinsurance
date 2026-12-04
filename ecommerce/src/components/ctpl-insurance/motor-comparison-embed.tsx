const MOTOR_COMPARISON_EMBED_URL =
  process.env.NEXT_PUBLIC_MOTOR_COMPARISON_URL ??
  'https://script.google.com/macros/s/AKfycby6k_Dil711feWGK1WrOWzDKr-K8_5uKvvWg0gT-KqqFxpBxlyakZnlNJmSp8c-B339/exec'

const IFRC_FALLBACK_URL =
  'https://sites.google.com/ifrcinsurance.com/ifrcinsuranceagencyinc/cover'

export function MotorComparisonEmbed() {
  return (
    <section
      id="compare-motor"
      aria-labelledby="compare-motor-title"
      className="scroll-mt-24 bg-ifrc-embed"
    >
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#006838] dark:text-[#d0e3c8]">
            Motor insurance comparison
          </p>
          <h2
            id="compare-motor-title"
            className="mt-3 text-3xl font-bold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            Compare motor insurance
          </h2>
          <p className="mt-4 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Review motor cover options from IFRC’s partner insurers.
          </p>
        </div>

        <iframe
          src={MOTOR_COMPARISON_EMBED_URL}
          title="Compare Motor Insurance"
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
          allow="clipboard-write"
          loading="lazy"
          className="mx-auto mt-10 block w-full max-w-5xl border-0 bg-white dark:rounded-xl"
          style={{ height: '1200px' }}
        />

        <p className="mx-auto mt-5 max-w-3xl text-center text-xs leading-6 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
          This tool compares comprehensive motor insurance from partner insurers and is not a CTPL quotation. It is hosted by IFRC Insurance Agency. If it does not load,{' '}
          <a
            href={IFRC_FALLBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#006838] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006838] dark:text-[#d0e3c8] dark:focus-visible:outline-white"
          >
            open IFRC’s Get Covered page
          </a>
          .
        </p>
      </div>
    </section>
  )
}
