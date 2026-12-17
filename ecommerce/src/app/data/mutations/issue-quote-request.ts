import { IssueQuoteRequest, IssueQuoteResponseSchema, IssueQuoteResponse } from '@/types/travel-insurance/policy-types'
import { useMutation } from '@tanstack/react-query'
import axios from 'axios'

export class IssueQuoteError extends Error {
  status?: number
  code?: string
  streamPath?: string
  constructor(message: string, status?: number, code?: string, streamPath?: string) {
    super(message)
    this.name = 'IssueQuoteError'
    this.status = status
    this.code = code
    this.streamPath = streamPath
  }
}

/** 5xx and network failures carry no useful detail for the customer — show a plain-language message instead.
 * 422 validation errors have a specific backend message that is safe to surface directly.
 */
function resolveIssueQuoteMessage(status: number | undefined, backendMessage?: string) {
  if (!status) return 'We couldn’t reach our servers. Check your connection and try again.'
  if (status === 422) return backendMessage || 'The request was missing required payment information.'
  if (status >= 500) return 'We couldn’t reach the insurer to create your policy. Your payment is safe.'
  return backendMessage || 'We couldn’t create your policy this time.'
}

export function useIssueQuoteRequest() {
  return useMutation({
    mutationFn: async ({
      issueQuoteRequest,
    }: {
      issueQuoteRequest: IssueQuoteRequest
    }) => {
      let responseData: unknown
      let responseStatus = 200
      try {
        const response = await axios.post(
          `/api/travel-insurance/issue-quote`,
          issueQuoteRequest,
          { headers: { 'Content-Type': 'application/json' } }
        )
        responseData = response.data
        responseStatus = response.status
      } catch (err: any) {
        const status: number | undefined = err?.response?.status
        const data = err?.response?.data
        const code: string | undefined =
          (typeof data?.code === 'string' && data.code) ||
          (typeof data?.error_code === 'string' && data.error_code) ||
          undefined
        const backendMessage: string | undefined =
          (typeof data?.message === 'string' && data.message) ||
          (typeof data?.error === 'string' && data.error) ||
          undefined
        const streamPath: string | undefined =
          typeof data?.data?.stream_path === 'string' ? data.data.stream_path : undefined
        console.warn('[issue-quote] HTTP error', { status, code, message: backendMessage ?? err?.message })
        throw new IssueQuoteError(resolveIssueQuoteMessage(status, backendMessage), status, code, streamPath)
      }

      if (responseStatus === 202) {
        const raw = responseData as any
        throw new IssueQuoteError(
          raw?.message || 'Payment received, being processed.',
          202,
          typeof raw?.code === 'string' ? raw.code : 'issue_in_progress',
          typeof raw?.data?.stream_path === 'string' ? raw.data.stream_path : undefined,
        )
      }

      const parsed = IssueQuoteResponseSchema.safeParse(responseData)
      if (!parsed.success) {
        const raw = responseData as any
        throw new Error(raw?.message || raw?.error || 'Unexpected response from issue quote')
      }

      const result = parsed.data as IssueQuoteResponse

      if (!result.success) {
        console.error('[issue-quote] unsuccessful:', result)
        throw new Error(result.message || 'Issue quote returned unsuccessful')
      }

      if (result.data) {
        if (!result.data.proposal_number) {
          result.data.proposal_number =
            result.data.lead_proposal_number ??
            result.data.quotes?.[0]?.proposal_number ??
            undefined
        }
        const matchedQuotePolicyNo = result.data.quotes?.find(
          (q) => q.proposal_number === result.data?.proposal_number
        )?.policy_no
        const firstQuotePolicyNo = matchedQuotePolicyNo ?? result.data.quotes?.[0]?.policy_no
        if (!result.data.policy_no && firstQuotePolicyNo) {
          result.data.policy_no = firstQuotePolicyNo
        }
      }

      return result
    },
    retry: false,
  })
}
