'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { VatOption } from '@/types/admin/catalog'

export type HelpTopicId =
  | `vat:${VatOption}`
  | 'field:premium'
  | 'field:base'
  | 'field:vat'
  | 'field:withholding'

/** Live taxation values used to build the drawer's worked examples. */
export type HelpValues = {
  vatRate: number
  whtRate: number
  vatFactor: number
}

export const DEFAULT_HELP_VALUES: HelpValues = {
  vatRate: 12,
  whtRate: 15,
  vatFactor: 1.12,
}

type HelpContent = {
  title: string
  summary: string
  steps?: string[]
  example?: string
}

export const VAT_TREATMENT_META: Record<
  VatOption,
  { label: string; summary: string }
> = {
  DEDUCT: {
    label: 'Deduct VAT',
    summary: 'VAT and withholding tax both come out of your commission.',
  },
  RETURN: {
    label: 'Return VAT',
    summary: 'VAT is added to your commission, and withholding tax is taken out.',
  },
  VOID: {
    label: 'Void',
    summary:
      'Only withholding tax comes out of your commission. VAT has no effect on what you receive.',
  },
  WITH_GROSS_VAT: {
    label: 'Apply gross VAT',
    summary:
      'VAT is treated as part of your commission. Withholding tax applies only to the portion excluding VAT.',
  },
}

/** Format a computed example amount as ₱ with 2 decimals (₱10 example base). */
function php(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return value < 0 ? `-₱${abs}` : `₱${abs}`
}

function pct(value: number): string {
  return `${Number(value.toFixed(2))}%`
}

function safeFactor(value: number): number {
  return value > 0 ? value : DEFAULT_HELP_VALUES.vatFactor
}

/**
 * Worked steps for each VAT treatment, computed from the live taxation
 * inputs on a ₱10 commission so the drawer always matches the calculator.
 */
function buildTreatmentSteps(mode: VatOption, values: HelpValues): string[] {
  const base = 10
  const v = values.vatRate / 100
  const w = values.whtRate / 100
  const factor = safeFactor(values.vatFactor)

  switch (mode) {
    case 'DEDUCT': {
      const vat = base * v
      const wht = base * w
      const net = base - vat - wht
      return [
        'Calculate VAT and withholding tax separately using the full commission before tax.',
        `Subtract both amounts. On a ${php(base)} commission, ${pct(values.vatRate)} VAT is ${php(vat)} and ${pct(values.whtRate)} withholding tax is ${php(wht)}. You receive ${php(base)} − ${php(vat)} − ${php(wht)} = ${php(net)}.`,
      ]
    }
    case 'RETURN': {
      const vat = base * v
      const wht = base * w
      const net = base + vat - wht
      return [
        'Calculate both taxes using the original commission before adding VAT.',
        `Add VAT and subtract withholding tax. On a ${php(base)} commission, ${pct(values.vatRate)} VAT adds ${php(vat)} and ${pct(values.whtRate)} withholding tax takes off ${php(wht)}. You receive ${php(base)} + ${php(vat)} − ${php(wht)} = ${php(net)}.`,
      ]
    }
    case 'VOID': {
      const wht = base * w
      const net = base - wht
      return [
        'Multiply the full commission by the withholding tax rate, then subtract that amount.',
        `On a ${php(base)} commission, ${pct(values.whtRate)} withholding tax is ${php(wht)}. You receive ${php(base)} − ${php(wht)} = ${php(net)}.`,
      ]
    }
    case 'WITH_GROSS_VAT': {
      const vatPortion = (base / factor) * v
      const subjectToWht = base - vatPortion
      const wht = subjectToWht * w
      const net = base - wht
      return [
        `Divide the commission by the VAT factor, then multiply by the VAT rate to find the VAT portion. With a ${php(base)} commission, a ${Number(factor.toFixed(2))} factor, and ${pct(values.vatRate)} VAT, that portion is about ${php(vatPortion)}.`,
        `Subtract the VAT portion to find the amount subject to withholding tax. In this example, ${pct(values.whtRate)} of about ${php(subjectToWht)} is about ${php(wht)}.`,
        `Subtract only the withholding tax from the original commission. You receive ${php(base)} − ${php(wht)} = ${php(net)}. The calculator rounds for display after doing the math.`,
      ]
    }
  }
}

function buildInputHelp(
  key: 'premium' | 'base' | 'vat' | 'withholding',
  values: HelpValues
): HelpContent {
  const base = 10
  const v = values.vatRate / 100
  const w = values.whtRate / 100
  const factor = safeFactor(values.vatFactor)

  switch (key) {
    case 'premium':
      return {
        title: 'Net premium',
        summary:
          'This is the premium amount used to calculate commission. Changing it scales the estimated amounts in both distributions.',
        example:
          'A ₱100 net premium at a 25% base rate gives ₱25 in base commission before VAT and withholding tax. A 10% agent rate on that same premium gives ₱10 in agent commission before tax.',
      }
    case 'base':
      return {
        title: 'Base commission',
        summary:
          'This is the percentage of the net premium used to calculate the base commission before tax. The calculator uses it as the total rate to split between the agent or referral partner and the admin.',
        example:
          'At a 25% base rate on a ₱100 premium, the base commission is ₱25. Setting the agent rate to 10% leaves 15% for the admin in the agent-based distribution.',
      }
    case 'vat': {
      const vat = base * v
      const grossVatPortion = (base / factor) * v
      return {
        title: 'Value-added tax (VAT)',
        summary:
          'This percentage determines the VAT amount. The selected VAT treatment controls whether that amount is deducted, added, ignored, or used to work out the amount subject to withholding tax.',
        example: `Under Deduct VAT or Return VAT, ${pct(values.vatRate)} of a ${php(base)} commission is ${php(vat)}. Under Apply gross VAT with a factor of ${Number(factor.toFixed(2))}, the calculator first divides ${php(base)} by ${Number(factor.toFixed(2))}, then applies ${pct(values.vatRate)} to get a VAT portion of about ${php(grossVatPortion)}.`,
      }
    }
    case 'withholding': {
      const wht = base * w
      const grossVatPortion = (base / factor) * v
      const subjectToWht = base - grossVatPortion
      const grossWht = subjectToWht * w
      return {
        title: 'Withholding tax (WHT)',
        summary:
          'This is the share taken out of the commission. With Deduct VAT, Return VAT, or Void, it is calculated on the full commission. With Apply gross VAT, it is calculated on the commission after taking out the VAT portion.',
        example: `At ${pct(values.whtRate)}, withholding on a ${php(base)} commission is ${php(wht)}. With gross VAT, if the amount subject to withholding is about ${php(subjectToWht)}, withholding is about ${php(grossWht)}.`,
      }
    }
  }
}

function resolveTopic(topic: HelpTopicId, values: HelpValues): HelpContent {
  if (topic.startsWith('vat:')) {
    const mode = topic.slice(4) as VatOption
    const meta = VAT_TREATMENT_META[mode]
    return {
      title: meta.label,
      summary: meta.summary,
      steps: buildTreatmentSteps(mode, values),
    }
  }
  const key = topic.slice(6) as 'premium' | 'base' | 'vat' | 'withholding'
  return buildInputHelp(key, values)
}

export function CommissionHelpDrawer({
  topic,
  values = DEFAULT_HELP_VALUES,
  onClose,
}: {
  topic: HelpTopicId | null
  /** Live taxation inputs so the worked examples always match the calculator. */
  values?: HelpValues
  onClose: () => void
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!topic) return
    triggerRef.current = document.activeElement as HTMLElement | null
    closeBtnRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      triggerRef.current?.focus()
    }
  }, [topic, onClose])

  if (!topic) return null

  const content = resolveTopic(topic, values)

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        id="commission-calculator-help"
        role="dialog"
        aria-modal="true"
        aria-labelledby="commission-help-drawer-title"
        className="flex h-dvh w-full max-w-md flex-col border-l border-[var(--border)] bg-white shadow-xl dark:bg-[var(--card)] max-sm:mt-auto max-sm:h-auto max-sm:max-h-[85dvh] max-sm:rounded-t-xl max-sm:border-l-0 max-sm:border-t"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 py-5">
          <h2
            id="commission-help-drawer-title"
            className="text-lg font-semibold text-[var(--text-main)]"
          >
            {content.title}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close calculator explanation"
            className="ui-action-icon -mr-2 -mt-2 shrink-0"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm leading-6 text-[var(--text-sub)] sm:text-base">
          <p className="text-[var(--text-main)]">{content.summary}</p>

          {content.steps && content.steps.length > 0 && (
            <ol className="list-decimal space-y-3 pl-5">
              {content.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          )}

          {content.example && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--subtle)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-sub)]">
                Example
              </p>
              <p className="mt-1.5 text-sm leading-6 text-[var(--text-main)]">
                {content.example}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
