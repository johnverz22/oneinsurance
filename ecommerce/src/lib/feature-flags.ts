/**
 * Feature flags — read from NEXT_PUBLIC_ env vars so they are inlined at
 * build time and available on both server and client.
 *
 * Convention:
 *   - Default to `true` (feature on) unless the var is explicitly "false".
 *   - Set the env var to "false" to disable a flag without redeploying code.
 */

const flag = (envVar: string, defaultOn = true): boolean => {
  const val = process.env[envVar]
  if (val === undefined || val === '') return defaultOn
  return val !== 'false' && val !== '0'
}

/**
 * Show the locally-hardcoded Pacific Cross travel plans alongside API results.
 * Defaults to OFF. Set NEXT_PUBLIC_PACIFIC_CROSS_STATIC_PLANS=true to re-enable.
 */
export const PACIFIC_CROSS_STATIC_PLANS = flag('NEXT_PUBLIC_PACIFIC_CROSS_STATIC_PLANS', false)

/**
 * Enable multi-traveller party types (Individual x2+, Family, Group) in Travel Insurance.
 * Defaults to ON. Set NEXT_PUBLIC_TRAVEL_MULTI_TRAVELLER=false to hide count/party controls
 * beyond one Individual traveller.
 */
export const TRAVEL_MULTI_TRAVELLER = flag('NEXT_PUBLIC_TRAVEL_MULTI_TRAVELLER', true)

// NOTE: plan-price hiding is a runtime flag now — see useHidePlanPrices()
// (src/hooks/use-hide-plan-prices.ts) backed by GET /api/feature-flags, which
// reads the server env HIDE_PLAN_PRICES. It is intentionally NOT a
// NEXT_PUBLIC_* var so PM2 env changes apply without a rebuild.
