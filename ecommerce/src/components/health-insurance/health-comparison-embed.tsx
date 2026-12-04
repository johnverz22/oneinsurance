'use client'

import { useEffect, useState } from 'react'

const HEALTH_COMPARISON_EMBED_URL =
  process.env.NEXT_PUBLIC_HEALTH_COMPARISON_URL ??
  'https://script.google.com/macros/s/AKfycbzhPQE7QVvnsw4silrn8GuEwoNog-cS0JgaXm7csXuS1HFLTTqherAN8K6kcp6d_XH27w/exec'

const DEFAULT_IFRAME_HEIGHT = 1200

export function HealthComparisonEmbed() {
  const [iframeHeight, setIframeHeight] = useState<number>(DEFAULT_IFRAME_HEIGHT)

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        !event.origin.endsWith('.google.com') &&
        !event.origin.endsWith('.googleusercontent.com')
      ) {
        return
      }

      const data = event.data
      const nextHeight =
        typeof data === 'number'
          ? data
          : typeof data === 'object' && data !== null && typeof data.height === 'number'
            ? data.height
            : null

      if (nextHeight && Number.isFinite(nextHeight) && nextHeight >= 400) {
        setIframeHeight(Math.ceil(nextHeight))
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  return (
    <section
      id="compare-health"
      aria-labelledby="compare-health-title"
      className="scroll-mt-24 bg-ifrc-embed"
    >
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="compare-health-title"
            className="text-3xl font-bold tracking-tight text-[var(--text-main)] sm:text-4xl dark:text-[var(--text-main)]"
          >
            Compare health insurance
          </h2>
          <p className="mt-4 text-base leading-7 text-[var(--text-sub)] dark:text-[var(--text-sub)]">
            Tell us what kind of healthcare support you need to explore Maxicare PRIMA and Oona Critical Illness options.
          </p>
        </div>

        <iframe
          src={HEALTH_COMPARISON_EMBED_URL}
          title="Compare Health Insurance"
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
          allow="clipboard-write"
          loading="lazy"
          className="mx-auto mt-6 block w-full max-w-5xl border-0 bg-white dark:rounded-xl"
          style={{ height: `${iframeHeight}px` }}
        />
      </div>
    </section>
  )
}
