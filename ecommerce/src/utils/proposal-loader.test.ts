import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadProposalIntoStore } from './proposal-loader'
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
})
