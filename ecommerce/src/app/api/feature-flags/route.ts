import { NextResponse } from 'next/server'

// Runtime feature flags — read server-side so PM2 env changes apply
// without a rebuild (NEXT_PUBLIC_* vars are inlined at build time).
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({
    hidePlanPrices:
      process.env.HIDE_PLAN_PRICES === 'true' || process.env.HIDE_PLAN_PRICES === '1',
  })
}
