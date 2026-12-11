import { NextRequest } from 'next/server'
import { proxyFileDownload } from '@/lib/api-helpers'

/**
 * Export referral partners via /admin/agents/export.
 * The backend has no dedicated /admin/referral-partners/export endpoint.
 * partner_type is passed as a query param by the client.
 */
export async function GET(req: NextRequest) {
  return proxyFileDownload(req, '/admin/agents/export')
}
