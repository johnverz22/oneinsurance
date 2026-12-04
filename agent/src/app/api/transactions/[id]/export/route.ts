import { NextRequest } from 'next/server'
import { proxyFileDownload } from '@/lib/api-helpers'

/**
 * GET /api/transactions/[id]/export — single transaction CSV export.
 * Streams the upstream CSV binary response through without re-encoding.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return proxyFileDownload(req, `/transactions/${encodeURIComponent(id)}/export`)
}
