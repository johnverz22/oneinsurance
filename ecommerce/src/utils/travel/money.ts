import { formatPHPAmount } from '@/utils/currency'

const STRICT_DECIMAL_RE = /^-?\d+(?:\.\d+)?$/

/**
 * Convert a decimal string or number to integer cents.
 * Rejects comma-formatted strings (e.g. "1,234.56") and non-numeric inputs.
 */
export function toCents(value: string | number): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid numeric amount: ${value}`)
    }
    return Math.round(value * 100)
  }

  if (typeof value !== 'string') {
    throw new Error('Amount must be a string or number')
  }

  const trimmed = value.trim()
  if (!STRICT_DECIMAL_RE.test(trimmed)) {
    throw new Error(`Invalid decimal string amount: "${value}"`)
  }

  const num = Number(trimmed)
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid decimal string amount: "${value}"`)
  }

  return Math.round(num * 100)
}

/**
 * Convert integer cents back to a 2-decimal-place string.
 */
export function fromCents(cents: number): string {
  if (!Number.isFinite(cents)) {
    throw new Error(`Invalid cents value: ${cents}`)
  }
  return (Math.round(cents) / 100).toFixed(2)
}

/**
 * Sum decimal strings (or numbers) using integer cents to avoid float drift.
 */
export function sumDecimalStrings(values: readonly (string | number)[]): string {
  const totalCents = values.reduce<number>((acc, val) => acc + toCents(val), 0)
  return fromCents(totalCents)
}

/**
 * Format an amount as "PHP 1,234.56".
 */
export function formatPHP(value: string | number | null | undefined): string {
  return formatPHPAmount(value)
}
