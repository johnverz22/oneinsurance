import { redirect } from 'next/navigation'
import { resolveAgentCode } from '@/lib/agent-code'

export default async function TravellersRedirectPage({
  params,
}: {
  params: Promise<{ 'agent-code': string }>
}) {
  const resolved = await params
  const agentCode = resolveAgentCode(resolved['agent-code'])
  redirect(`/${agentCode}/travel-insurance/travelers`)
}
