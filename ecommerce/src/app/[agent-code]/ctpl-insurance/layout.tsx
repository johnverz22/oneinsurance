import { HoldingPage } from '@/components/holding-page'
import { Footer } from '@/components/layout/footer'
import { resolveAgentCode } from '@/lib/agent-code'
import { PRODUCT_FLAGS } from '@/lib/product-flags'

export default async function CtplInsuranceLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ 'agent-code': string }>
}) {
  const { 'agent-code': rawAgentCode } = await params
  const agentCode = resolveAgentCode(rawAgentCode)

  if (process.env.BACKEND_OFFLINE === 'true') {
    return (
      <HoldingPage
        productSlug="ctpl-insurance"
        productName="CTPL Insurance"
        agentCode={agentCode}
        reason="backend"
      />
    )
  }

  if (!PRODUCT_FLAGS['ctpl-insurance']) {
    return (
      <HoldingPage
        productSlug="ctpl-insurance"
        productName="CTPL Insurance"
        agentCode={agentCode}
        reason="product"
      />
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#fcfdfb] text-[var(--text-main)] dark:bg-[#1c1e1e] dark:text-[var(--text-main)]">
      <div className="flex-1 flex w-full min-w-0 flex-col [&>*]:w-full [&>*]:min-w-0">{children}</div>
      <Footer agentCode={agentCode} showDisclaimer />
    </div>
  )
}
