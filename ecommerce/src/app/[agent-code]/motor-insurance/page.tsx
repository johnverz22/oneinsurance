import { redirect } from 'next/navigation'
import { resolveAgentCode } from '@/lib/agent-code'

export default async function MotorInsurancePage({
  params,
}: {
  params: Promise<{ 'agent-code': string }>
}) {
  const { 'agent-code': rawAgentCode } = await params
  const agentCode = resolveAgentCode(rawAgentCode)

  redirect(`/${agentCode}/ctpl-insurance`)
}
