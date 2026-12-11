import type { VatOption } from '@/types/admin/catalog'

export type DistributionEstimate = {
  baseCommission: number
  recipientCommission: number
  recipientOverrider: number
  adminCommission: number
  adminOverrider: number
  vatAmount: number
  withholdingAmount: number
  netCommission: number
}

export const DEFAULT_COMMISSION_RATES = {
  base_commission: 30,
  agent_commission: 15,
  agent_overrider_commission: 10,
  agent_admin_commission: 15,
  agent_admin_overrider_commission: 10,
  referral_commission: 25,
  referral_overrider_commission: 5,
  referral_admin_commission: 5,
  referral_admin_overrider_commission: 5,
  vat: 12,
  witholding_tax: 12,
  gross_vat: 0,
  vatOptions: 'DEDUCT' as VatOption,
}

/**
 * Parse a decimal string/number from user input or API response.
 * Returns `null` when empty or invalid.
 */
export function parseDecimal(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  const str = String(raw).trim()
  if (!str) return null
  if (!/^-?\d+(\.\d+)?$/.test(str)) return null
  const num = Number(str)
  return Number.isFinite(num) ? num : null
}

/** Count decimal places in a numeric string. */
export function countDecimals(raw: string): number {
  const parts = raw.trim().split('.')
  return parts.length === 2 ? parts[1].length : 0
}

/** Validate a percentage input (0–100, up to 2 decimal places). */
export function validatePercentage(raw: string, label = 'Rate'): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return `${label} is required.`
  const val = parseDecimal(trimmed)
  if (val === null) return `${label} must be a valid number.`
  if (val < 0 || val > 100) return `${label} must be between 0% and 100%.`
  if (countDecimals(trimmed) > 2) return `${label} can have at most 2 decimal places.`
  return null
}

/** Validate a nonnegative currency/premium input (up to 2 decimal places). */
export function validateNonNegativeAmount(raw: string, label = 'Net premium'): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return `${label} is required.`
  const val = parseDecimal(trimmed)
  if (val === null) return `${label} must be a valid number.`
  if (val < 0) return `${label} cannot be negative.`
  if (countDecimals(trimmed) > 2) return `${label} can have at most 2 decimal places.`
  return null
}

/** Validate gross VAT factor (0.01–999,999.99, up to 2 decimal places). */
export function validateVatFactor(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return 'VAT factor is required for Apply gross VAT.'
  const val = parseDecimal(trimmed)
  if (val === null) return 'VAT factor must be a valid number.'
  if (val < 0.01 || val > 999999.99) {
    return 'VAT factor must be between 0.01 and 999,999.99.'
  }
  if (countDecimals(trimmed) > 2) return 'VAT factor can have at most 2 decimal places.'
  return null
}

/** Round half away from zero to 2 decimal places (centavos). */
export function roundHalfAwayFromZero(value: number): number {
  const sign = value < 0 ? -1 : 1
  return (sign * Math.round(Math.abs(value) * 100 + 1e-9)) / 100
}

/** Format a number as Philippine Peso with 2 decimal places (e.g., ₱1,234.50). */
export function formatPhp(value: number): string {
  const rounded = roundHalfAwayFromZero(value)
  const abs = Math.abs(rounded)
  const formatted = abs.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return rounded < 0 ? `-₱${formatted}` : `₱${formatted}`
}

/** Format a percentage cleanly without unnecessary trailing zeros (e.g., "20.00" -> "20%"). */
export function formatPercentDisplay(raw: string | number | null | undefined): string {
  const parsed = parseDecimal(raw)
  if (parsed === null) return 'Not configured'
  return `${Number(parsed.toFixed(2))}%`
}

/**
 * Compute sample commission distribution using unrounded intermediate arithmetic
 * and exact centavo scaling for base/gross amounts, matching the backend formulas.
 */
export function calculateDistribution(params: {
  netPremium: number
  baseRate: number
  recipientRate: number
  recipientOverriderRate: number
  adminRate: number
  adminOverriderRate: number
  vatRate: number
  withholdingRate: number
  vatMode: VatOption
  vatFactor: number
}): DistributionEstimate {
  const {
    netPremium,
    baseRate,
    recipientRate,
    recipientOverriderRate,
    adminRate,
    adminOverriderRate,
    vatRate,
    withholdingRate,
    vatMode,
    vatFactor,
  } = params

  // Convert percentages to exact decimal fractions (scaled by 10000 for 2dp * 100)
  const baseCommission = (netPremium * baseRate) / 100
  const recipientCommission = (netPremium * recipientRate) / 100
  const recipientOverrider = (recipientCommission * recipientOverriderRate) / 100
  const adminCommission = (netPremium * adminRate) / 100
  const adminOverrider = (adminCommission * adminOverriderRate) / 100

  const v = vatRate / 100
  const w = withholdingRate / 100
  const g = recipientCommission

  let vatAmount = 0
  let withholdingAmount = 0
  let netCommission = g

  switch (vatMode) {
    case 'DEDUCT':
      vatAmount = g * v
      withholdingAmount = g * w
      netCommission = g - vatAmount - withholdingAmount
      break
    case 'RETURN':
      vatAmount = g * v
      withholdingAmount = g * w
      netCommission = g + vatAmount - withholdingAmount
      break
    case 'VOID':
      vatAmount = 0
      withholdingAmount = g * w
      netCommission = g - withholdingAmount
      break
    case 'WITH_GROSS_VAT':
      vatAmount = vatFactor > 0 ? (g / vatFactor) * v : 0
      withholdingAmount = (g - vatAmount) * w
      netCommission = g - withholdingAmount
      break
  }

  return {
    baseCommission,
    recipientCommission,
    recipientOverrider,
    adminCommission,
    adminOverrider,
    vatAmount,
    withholdingAmount,
    netCommission,
  }
}

/** Rebalance counterpart rate in a sample split so recipient + admin = baseRate. */
export function rebalanceCounterpart(baseRate: number, editedRate: number): number {
  const clamped = Math.max(0, Math.min(baseRate, editedRate))
  return roundHalfAwayFromZero(baseRate - clamped)
}
