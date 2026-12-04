'use client'

import { useEffect, useState } from 'react'
import { ChevronUp } from 'lucide-react'

/**
 * Floating icon-only Back to top button. Appears once the hero
 * (`[data-customer-hero]`) has scrolled above the viewport.
 */
export function BackToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const hero = document.querySelector('[data-customer-hero]')
    if (!hero) return
    const update = () => setVisible(hero.getBoundingClientRect().bottom <= 0)
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  const scrollToTop = () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    // Give keyboard users a focus destination before the button hides.
    document.getElementById('main')?.focus({ preventScroll: true })
  }

  if (!visible) return null

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Back to top"
      className="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 inline-flex size-12 items-center justify-center rounded-full bg-brand-primary text-white shadow-lg hover:bg-brand-hover active:bg-brand-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary sm:right-6 sm:bottom-6 dark:focus-visible:outline-white"
    >
      <ChevronUp className="size-6" aria-hidden="true" />
    </button>
  )
}
