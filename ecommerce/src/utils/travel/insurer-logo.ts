import { CARRIER_BRAND_COLORS, COMPANIES } from '@/constants/companies'
import { carrierCodeForInsurer } from '@/utils/insurer-codes'

export interface ResolvedInsurerLogo {
  src: string
  width: number
  height: number
}

/** Intrinsic sizes of the pre-trimmed `cardLogoTight` rasters (non-MALAYAN/OONAPH only). */
const TIGHT_LOGO_SIZE: Record<string, { width: number; height: number }> = {
  PACIFIC: { width: 900, height: 300 },
}

const DEFAULT_LOGO_SIZE = { width: 400, height: 128 }

/**
 * Single source of truth for which insurer logo asset to show on a plan or
 * premium card, so every step of the flow renders the same (trimmed) mark.
 */
export function resolveInsurerLogo(
  carrierCode: string | null | undefined,
  fallbackUrl?: string | null
): ResolvedInsurerLogo | null {
  // Accept either a carrier code (MALAYAN) or an IGW insurer code (MIC, OONA):
  // plan.InsurerCode is the latter, and missing the brand map falls back to the
  // backend's padded logo, which renders tiny.
  const raw = carrierCode || ''
  const code = CARRIER_BRAND_COLORS[raw] ? raw : carrierCodeForInsurer({ code: raw }) || raw
  const brand = CARRIER_BRAND_COLORS[code]
  const provider = COMPANIES.find((c) => c.carrierCode === code)
  const src = brand?.planCardLogo || brand?.cardLogoTight || provider?.image || fallbackUrl
  if (!src) return null
  const size = (brand?.cardLogoTight && !brand?.planCardLogo && TIGHT_LOGO_SIZE[code]) || DEFAULT_LOGO_SIZE
  return { src, ...size }
}
