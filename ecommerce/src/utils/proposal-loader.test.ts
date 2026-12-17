import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkProposalState, hydrateCompletedFromResume, loadProposalIntoStore } from './proposal-loader'
import { IssueQuoteResponseSchema } from '@/types/travel-insurance/policy-types'
import { useFullQuoteResponseStore, useTravelInsuranceStore } from '@/store/travel-insurance-store'
import { pesosToDltString } from '@/utils/payment-mappers'
import { fullQuoteGroup201, fullQuoteSingle201 } from '../../tests/fixtures/travel/full-quote'

describe('proposal-loader (T6.4 & T6.2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useTravelInsuranceStore.getState().resetAvailForm()
    useFullQuoteResponseStore.getState().resetApiResponse()
  })

  it('hydrates a single resumable quote with partyType and per-traveller selectedAddons', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            state: 'resumable',
            quote: fullQuoteSingle201.data,
          },
        }),
      })
    )

    const result = await loadProposalIntoStore(fullQuoteSingle201.data.proposal_number)
    expect(result).toEqual({ status: 'ok', proposalNo: fullQuoteSingle201.data.proposal_number })

    const state = useTravelInsuranceStore.getState()
    expect(state.travelDetails.partyType).toBe('family')
    expect(state.travelDetails.travellers).toHaveLength(2)
    expect(state.travelDetails.travellers[0].dateOfBirth).toBe('1988-03-12')
    expect(state.travelDetails.travellers[0].isLead).toBe(true)
    expect(state.travelersInfo[0].selectedAddons).toEqual(['covid19'])
    expect(state.travelersInfo[1].selectedAddons).toEqual([])
  })

  it('hydrates a group resumable quote with lead first and group total for payment', async () => {
    // Put member quote first in payload.quotes to verify lead-first sorting
    const reversedQuotes = [...fullQuoteGroup201.data.quotes].reverse()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            state: 'resumable',
            quote: {
              ...fullQuoteGroup201.data,
              quotes: reversedQuotes,
            },
          },
        }),
      })
    )

    const result = await loadProposalIntoStore(fullQuoteGroup201.data.proposal_number)
    expect(result).toEqual({ status: 'ok', proposalNo: fullQuoteGroup201.data.proposal_number })

    const state = useTravelInsuranceStore.getState()
    expect(state.travelDetails.partyType).toBe('individual')
    expect(state.travelDetails.travellers).toHaveLength(2)
    expect(state.travelDetails.travellers[0].isLead).toBe(true)
    expect(state.travelersInfo[0].firstName).toBe('Maria')

    const apiData = useFullQuoteResponseStore.getState().apiResponse.data
    expect(apiData.ProposalNo).toBe('MIC-TMPHPC2-261210-000042')
    expect(apiData.DuePremium).toBe(648)
    expect(apiData.GroupMembers).toHaveLength(2)
    // T6.2: payment request amount uses group total (648.00), never a member's (390.00)
    expect(pesosToDltString(Number(apiData.DuePremium))).toBe('648.00')
  })

  it('returns needs_verification on 404 when X-Resume-Token is missing or expired', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({
          success: false,
          message: 'Verification required',
          data: { state: 'needs_verification' },
        }),
      })
    )

    const result = await loadProposalIntoStore('MIC-TMPHPC2-261210-000042')
    expect(result).toEqual({
      status: 'needs_verification',
      message: 'Verification required',
    })
  })

  it('handles 202 paid by routing to issuance with resumeState paid and no issue-quote call', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({
        success: false,
        message: 'Payment received. The policy can be issued now.',
        data: {
          proposal_number: 'MIC-TMPHPC2-261210-000042',
          state: 'paid',
          resumable: false,
          payment_reference: 'PAY-20261210-88123',
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await loadProposalIntoStore('MIC-TMPHPC2-261210-000042')
    expect(result).toEqual({
      status: 'issued',
      next: 'issuance',
      resumeState: 'paid',
      paymentRef: 'PAY-20261210-88123',
      message: 'Payment received. The policy can be issued now.',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('handles 202 issue_in_progress with stream_path and no issue-quote call', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({
        success: false,
        message: 'The policy is being issued.',
        data: {
          proposal_number: 'MIC-TMPHPC2-261210-000042',
          state: 'issue_in_progress',
          resumable: false,
          stream_path: '/api/v1/travel/issue-quote/123/stream',
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await loadProposalIntoStore('MIC-TMPHPC2-261210-000042')
    expect(result).toEqual({
      status: 'issued',
      next: 'issuance',
      resumeState: 'issue_in_progress',
      paymentRef: undefined,
      streamPath: '/api/v1/travel/issue-quote/123/stream',
      message: 'The policy is being issued.',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('handles 409 completed by hydrating policy from resume data with zero issue-quote calls', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        success: false,
        message: 'Already issued.',
        data: {
          proposal_number: 'MIC-TMPHPC2-261210-000042',
          state: 'completed',
          policy_number: 'POL-2026-0001',
          quote: fullQuoteSingle201.data,
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await loadProposalIntoStore('MIC-TMPHPC2-261210-000042')
    expect(result).toEqual({
      status: 'issued',
      next: 'policy',
      policyNo: 'POL-2026-0001',
      message: 'Already issued.',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const state = useTravelInsuranceStore.getState()
    expect(state.policyNo).toBe('POL-2026-0001')
    expect(state.issueQuoteResponse?.data?.policy_no).toBe('POL-2026-0001')
  })

  it('handles 409 paid_not_issued without calling issue-quote', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        success: false,
        message: 'Issuance failed after payment.',
        data: {
          proposal_number: 'MIC-TMPHPC2-261210-000042',
          state: 'paid_not_issued',
          payment_reference: 'PAY-999',
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await loadProposalIntoStore('MIC-TMPHPC2-261210-000042')
    expect(result).toEqual({
      status: 'issued',
      next: 'issuance',
      resumeState: 'paid_not_issued',
      paymentRef: 'PAY-999',
      message: 'Issuance failed after payment.',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('checkProposalState classifies paid, issue_in_progress, and completed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        status: 202,
        json: async () => ({ data: { state: 'paid', payment_reference: 'PAY-1' } }),
      }).mockResolvedValueOnce({
        status: 202,
        json: async () => ({
          data: { state: 'issue_in_progress', stream_path: '/api/v1/travel/issue-quote/1/stream' },
        }),
      }).mockResolvedValueOnce({
        status: 409,
        json: async () => ({
          data: { state: 'completed', policy_number: 'POL-9' },
        }),
      })
    )

    expect(await checkProposalState('P-1')).toMatchObject({ state: 'paid', paymentRef: 'PAY-1' })
    expect(await checkProposalState('P-1')).toMatchObject({
      state: 'issue_in_progress',
      streamPath: '/api/v1/travel/issue-quote/1/stream',
    })
    const completed = await checkProposalState('P-1')
    expect(completed.state).toBe('completed')
    expect(hydrateCompletedFromResume(completed.rawBody, 'P-1')).toBe('POL-9')
  })

  it('parses and hydrates group issue-quote / completed payloads with lead_proposal_number and quotes[]', () => {
    const groupIssuePayload = {
      success: true,
      message: 'Issued',
      data: {
        party_type: 'individual',
        lead_proposal_number: 'MIC-TMPHPC2-261215-000001',
        status: 'completed',
        quotes: [
          { proposal_number: 'MIC-TMPHPC2-261215-000001', policy_no: 'P0090997' },
          { proposal_number: 'MIC-TMPHPC2-261215-000002', policy_no: 'P0090998' },
        ],
      },
    }

    const parsed = IssueQuoteResponseSchema.safeParse(groupIssuePayload)
    expect(parsed.success).toBe(true)

    const policyNo = hydrateCompletedFromResume(groupIssuePayload, 'MIC-TMPHPC2-261215-000001')
    expect(policyNo).toBe('P0090997')
    const store = useTravelInsuranceStore.getState()
    expect(store.policyNo).toBe('P0090997')
    expect(store.issueQuoteResponse?.data?.proposal_number).toBe('MIC-TMPHPC2-261215-000001')
    expect(store.issueQuoteResponse?.data?.quotes).toHaveLength(2)
  })
})
