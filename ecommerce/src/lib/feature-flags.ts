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

/**
 * Hide plan prices on the /plans page for stakeholder demos.
 * Defaults to OFF. Set NEXT_PUBLIC_HIDE_PLAN_PRICES=true to suppress premium
 * amounts, per-traveller price breakdowns, and totals on the Choose Plan screen.
 * "Choose this plan" remains functional — only price display is affected.
 *
 * NOTE: Uses a direct process.env reference (not the flag() helper) so Next.js
 * can statically inline the value at build time for both server and client bundles.
 */
export const HIDE_PLAN_PRICES =
  process.env.NEXT_PUBLIC_HIDE_PLAN_PRICES === 'true' ||
  process.env.NEXT_PUBLIC_HIDE_PLAN_PRICES === '1'
