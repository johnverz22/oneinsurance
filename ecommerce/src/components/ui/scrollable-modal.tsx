'use client'

/**
 * ScrollableModal
 *
 * A generic modal shell built on the native <dialog> element.
 *
 * Layout (three fixed zones, body scrolls independently):
 * ┌─────────────────────────────────┐
 * │  Sticky header  (eyebrow+title) │  shrink-0
 * ├─────────────────────────────────┤
 * │  Scrollable body  (children)    │  flex-1, overflow-y-auto
 * ├─────────────────────────────────┤
 * │  Static footer  (footer prop)   │  shrink-0, never scrolls
 * └─────────────────────────────────┘
 *
 * Two variants:
 *   'document' (default) — header/footer use --modal-chrome-padding-x (2rem),
 *                          body uses --modal-body-padding (~1 inch). Suits
 *                          text-heavy modals (T&C, review, data sharing).
 *   'compact'            — all zones share uniform sm:px-6 padding. Suits
 *                          small confirmation dialogs (uninsurable, edit travellers).
 *
 * - Mobile  (<sm): bottom sheet — full width, top corners rounded, up to 92dvh.
 * - Desktop (sm+): centred floating panel — all corners rounded, up to 90dvh.
 *
 * Usage:
 *   <ScrollableModal
 *     open={open}
 *     onClose={onClose}
 *     title="My Modal"
 *     variant="compact"              // 'document' | 'compact', default 'document'
 *     eyebrow="One Insurance · Travel"
 *     titleId="my-modal-title"
 *     descriptionId="my-modal-desc"
 *     maxWidth="max-w-lg"            // Tailwind max-width class, default "max-w-4xl"
 *     closeLabel="Close My Modal"
 *     footer={<ModalFooter>…</ModalFooter>}
 *   >
 *     {children}
 *   </ScrollableModal>
 *
 * Footer helpers (also exported from this file):
 *   <ModalFooter>          — wraps buttons, right-aligns by default, stacks on mobile
 *   <ModalFooterForm>      — same as ModalFooter but renders a <form> element
 */

import { useEffect, useRef, type ReactNode, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

// ─── Shared button class constants ───────────────────────────────────────────

export const outlineBtn =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] dark:border-[#707873] dark:text-[var(--text-main)] dark:hover:bg-[#303232]'

export const primaryBtn =
  'btn-primary inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3 text-base font-semibold'

// ─── ModalFooter ─────────────────────────────────────────────────────────────

interface ModalFooterProps {
  children: ReactNode
  className?: string
}

/**
 * Renders the action row inside a modal footer strip.
 * Stacks vertically (reversed) on mobile, single right-aligned row on sm+.
 * Wrap in this whenever passing a `footer` prop to ScrollableModal.
 */
export function ModalFooter({ children, className }: ModalFooterProps) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-3 sm:flex-row sm:justify-end',
        className,
      )}
    >
      {children}
    </div>
  )
}

// ─── ModalFooterForm ──────────────────────────────────────────────────────────

interface ModalFooterFormProps {
  children: ReactNode
  onSubmit: (e: FormEvent<HTMLFormElement>) => void
  className?: string
}

/**
 * Same layout as ModalFooter but renders a <form> so submit buttons work.
 * Use when the footer contains a checkbox + submit (e.g. ReviewDialog).
 */
export function ModalFooterForm({ children, onSubmit, className }: ModalFooterFormProps) {
  return (
    <form onSubmit={onSubmit} className={cn('space-y-4', className)}>
      {children}
    </form>
  )
}

// ─── ScrollableModal ──────────────────────────────────────────────────────────

export interface ScrollableModalProps {
  open: boolean
  onClose: () => void
  /** Main heading rendered inside the sticky header */
  title: ReactNode
  /** Small label shown above the title (e.g. "One Insurance · Travel") */
  eyebrow?: ReactNode
  /** id applied to the <h2> title — use as aria-labelledby on the caller if needed */
  titleId?: string
  /** id applied to the scrollable body — use as aria-describedby on the caller if needed */
  descriptionId?: string
  /** Tailwind max-width class. Defaults to max-w-4xl */
  maxWidth?: string
  /** aria-label on the close (X) button. Defaults to "Close" */
  closeLabel?: string
  /**
   * 'document' (default) — wide body inset (~1 inch), tighter header/footer chrome.
   * 'compact'            — uniform padding across all zones. Use for small dialogs.
   */
  variant?: 'document' | 'compact'
  /**
   * Static footer rendered below the scrollable body, never scrolls.
   * Has a top border matching the header's bottom border.
   * Typically contains a <ModalFooter> or <ModalFooterForm>.
   */
  footer?: ReactNode
  children?: ReactNode
}

export function ScrollableModal({
  open,
  onClose,
  title,
  eyebrow,
  titleId,
  descriptionId,
  maxWidth = 'max-w-4xl',
  closeLabel = 'Close',
  variant = 'document',
  footer,
  children,
}: ScrollableModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  const isCompact = variant === 'compact'

  // Padding classes derived from variant
  // compact: uniform sm:px-6 (1.5rem) across header, body, footer
  // document: header/footer use chrome tokens, body uses full 1-inch token
  const headerPx = isCompact
    ? 'sm:px-6'
    : 'sm:pl-[var(--modal-chrome-padding-x)] sm:pr-[var(--modal-close-gap)]'
  const bodyPx = isCompact
    ? 'sm:px-6'
    : 'sm:px-[var(--modal-body-padding)]'
  const footerPx = isCompact
    ? 'sm:px-6'
    : 'sm:pl-[var(--modal-chrome-padding-x)] sm:pr-[var(--modal-close-gap)]'

  // Sync open prop → native dialog state
  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (open && !el.open) el.showModal()
    else if (!open && el.open) el.close()
  }, [open])

  // Sync native close event (Escape key) → onClose callback
  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    el.addEventListener('close', onClose)
    return () => el.removeEventListener('close', onClose)
  }, [onClose])

  // Move focus to X button when modal opens
  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => closeBtnRef.current?.focus(), 50)
    return () => window.clearTimeout(id)
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      className={cn(
        // ── Shared ──────────────────────────────────────────────────────────
        'w-full overflow-hidden border border-[#dfe7df] bg-white p-0',
        'text-[var(--text-main)] shadow-2xl',
        'dark:border-[#3d4140] dark:bg-[#1c1e1e] dark:text-[var(--text-main)]',
        'backdrop:bg-black/60 backdrop:backdrop-blur-xs',
        // Only lay out as a flex column while open — a closed <dialog> must stay
        // display:none. Applying `flex` unconditionally overrides the UA rule
        // `dialog:not([open]) { display: none }` and the modal leaks on load.
        open ? 'flex flex-col' : 'hidden',

        // ── Mobile: bottom sheet ─────────────────────────────────────────────
        'mx-0 mb-0 mt-auto max-h-[92dvh]',
        'rounded-t-2xl rounded-b-none',

        // ── sm+: centred floating panel ──────────────────────────────────────
        'sm:m-auto sm:max-h-[90dvh] sm:rounded-xl',

        maxWidth,
      )}
    >
      {/* ── Drag-handle affordance (mobile only) ─────────────────────────── */}
      <div className="flex shrink-0 justify-center pb-1 pt-3 sm:hidden" aria-hidden="true">
        <div className="h-1 w-10 rounded-full bg-[#dfe7df] dark:bg-[#3d4140]" />
      </div>

      {/* ── Sticky header ────────────────────────────────────────────────── */}
      <div className={cn('shrink-0 flex items-center justify-between gap-4 border-b border-[#dfe7df] bg-white px-4 py-3 dark:border-[#3d4140] dark:bg-[#1c1e1e] sm:py-4', headerPx)}>
        <div className="min-w-0">
          {eyebrow && (
            <p className="truncate text-xs font-bold uppercase tracking-wider text-[#006838] dark:text-[#d0e3c8]">
              {eyebrow}
            </p>
          )}
          <h2
            id={titleId}
            className="mt-0.5 text-base font-semibold leading-tight tracking-tight sm:text-xl"
          >
            {title}
          </h2>
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-transparent text-[var(--text-muted)] hover:border-[var(--border)] hover:bg-[#f1f2f0] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:outline-[#006838] dark:hover:border-[#3d4140] dark:hover:bg-[#303232] dark:hover:text-[var(--text-main)]"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      {/* ── Scrollable body ──────────────────────────────────────────────── */}
      <div
        id={descriptionId}
        className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:py-6', bodyPx)}
      >
        {children}
      </div>

      {/* ── Static footer (never scrolls) ────────────────────────────────── */}
      {footer && (
        <div className={cn('shrink-0 border-t border-[#dfe7df] px-4 py-4 dark:border-[#3d4140] sm:py-5', footerPx)}>
          {footer}
        </div>
      )}
    </dialog>
  )
}
