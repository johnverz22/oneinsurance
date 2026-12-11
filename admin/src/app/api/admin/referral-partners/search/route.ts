import { NextRequest } from 'next/server'
import { proxyApiRequest } from '@/lib/api-helpers'

/**
 * Search referral partners via /admin/agents/search.
 * The backend has no dedicated /admin/referral-partners/search endpoint.
 * partner_type is included in the POST body by the client.
 */
export async function POST(req: NextRequest) {
  return proxyApiRequest(req, '/admin/agents/search')
}
