import { NextRequest } from 'next/server'
import { proxyApiRequest } from '@/lib/api-helpers'

type Ctx = { params: Promise<{ id: string }> }

/**
 * Per-partner operations proxied to /admin/agents/{id}.
 * Referral partners are agents with partner_type='referral_partner' and share
 * the same agent management endpoints (PR #59).
 */
export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params
  return proxyApiRequest(req, `/admin/agents/${id}`)
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params
  return proxyApiRequest(req, `/admin/agents/${id}`)
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params
  return proxyApiRequest(req, `/admin/agents/${id}`)
}
