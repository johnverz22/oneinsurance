'use client'

import { useRef } from 'react'
import { X } from 'lucide-react'

const PRESENTATION_SCHEDULER_URL =
  'https://script.google.com/macros/s/AKfycbzfusn3DTrW4TGYr3MjnaCH1HN1JW5q5d9aJJx2inRjBtq53hqzGBApJD-05r9NNlUr/exec'

/**
 * Product presentation scheduler. Opens the Apps Script form in a native modal
 * dialog; only the close button dismisses it (Escape and backdrop clicks do not),
 * and focus returns to the trigger when it closes.
 */
export function PresentationModal() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const open = () => {
    dialogRef.current?.showModal()
    closeRef.current?.focus()
  }

  return (
    <>
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={open}
          aria-controls="product-presentation"
          aria-haspopup="dialog"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand-primary px-5 py-3 text-base font-semibold text-white hover:bg-brand-hover active:bg-brand-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary dark:focus-visible:outline-white"
        >
          Schedule a Product Presentation
        </button>
      </div>

      <dialog
        ref={dialogRef}
        id="product-presentation"
        aria-labelledby="product-presentation-title"
        onCancel={(e) => e.preventDefault()}
        {...({ closedby: 'none' } as Record<string, string>)}
        className="fixed inset-0 m-auto h-[85dvh] w-[calc(100%-2rem)] max-w-7xl overflow-hidden rounded-2xl border border-border-light bg-white text-text-main-light backdrop:bg-black/60 dark:border-border-dark dark:bg-canvas-dark dark:text-text-main-dark"
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-light px-4 py-3 sm:px-6 dark:border-border-dark">
            <h2 id="product-presentation-title" className="text-lg font-semibold">
              Schedule a Product Presentation
            </h2>
            <button
              ref={closeRef}
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close product presentation"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-brand-primary hover:bg-subtle-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary dark:text-brand-sage dark:hover:bg-subtle-dark"
            >
              <X className="size-6" aria-hidden="true" />
            </button>
          </div>
          <iframe
            src={PRESENTATION_SCHEDULER_URL}
            title="Product presentation scheduling form"
            loading="lazy"
            allow="clipboard-write"
            sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
            className="block min-h-0 w-full flex-1 border-0 bg-white"
          />
        </div>
      </dialog>
    </>
  )
}
