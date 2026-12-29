'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileSearch, Mail, X } from 'lucide-react'
import {
  ProposalRetrieveForm,
  ResumeOtpPanel,
  type RetrieveNotice,
  type VerifiedConfirmPayload,
} from '@/components/travel-insurance/proposal-retrieve'
import { sendVerify } from '@/utils/proposal-loader'

interface VerificationState {
  reference: string
  sentTo: string
  expiresInSeconds: number
}

/**
 * Landing-page retrieval modal. Calls `POST /api/travel-insurance/verify`
 * with either a proposal number or a cover note number, shows the 6-digit OTP
 * panel on 202, and routes to `/policy` or `/review` after `confirmVerify`.
 */
export function ProposalRetrieveDialog({
  open,
  onClose,
  agentCode,
}: {
  open: boolean
  onClose: () => void
  agentCode: string
}) {
  const router = useRouter()
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [reference, setReference] = useState('')
  const [notice, setNotice] = useState<RetrieveNotice>(null)
  const [loading, setLoading] = useState(false)
  const [verification, setVerification] = useState<VerificationState | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (open) return
    setReference('')
    setNotice(null)
    setLoading(false)
    setVerification(null)
  }, [open])

  const startNewQuote = () => {
    onClose()
    router.push(`/${agentCode}/travel-insurance`)
  }

  const search = async (ref: string) => {
    if (loading) return
    const clean = ref.trim()
    setReference(clean)
    setNotice(null)
    setLoading(true)
    const result = await sendVerify(clean)
    setLoading(false)

    if (result.status === 'sent') {
      setVerification({
        reference: clean,
        sentTo: result.sentTo,
        expiresInSeconds: result.expiresInSeconds,
      })
      return
    }

    if (result.status === 'expired') {
      setNotice({ kind: 'expired', message: result.message })
      return
    }

    if (result.status === 'being_issued' || result.status === 'paid_not_issued') {
      setNotice({ kind: 'issued', message: result.message })
      return
    }

    if (result.status === 'unavailable') {
      setNotice({ kind: 'unavailable', message: result.message })
      return
    }

    if (result.status === 'rate_limited') {
      setNotice({
        kind: 'unavailable',
        message: `Please wait ${result.retryAfterSeconds} seconds before trying again.`,
      })
      return
    }

    setNotice({ kind: 'error', message: result.message })
  }

  const verified = (result: VerifiedConfirmPayload) => {
    onClose()
    if (result.next === 'policy_page') {
      router.push(`/${agentCode}/travel-insurance/policy`)
      return
    }
    const proposalNo =
      result.data.proposal_number || result.data.lead_proposal_number || verification?.reference || reference
    router.push(
      `/${agentCode}/travel-insurance/review?proposal=${encodeURIComponent(proposalNo)}`
    )
  }

  return (
    <dialog
      ref={dialogRef}
      id="retrieve-modal"
      aria-labelledby="retrieve-dialog-title"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose()
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-[#dfe7df] bg-white p-0 text-[var(--text-main)] shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs dark:border-[#3d4140] dark:bg-[#262828] dark:text-[var(--text-main)]"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-5">
          <div className="flex items-start gap-3">
            {verification ? (
              <Mail className="mt-1 size-6 shrink-0 text-[#006838] dark:text-[#d0e3c8]" aria-hidden />
            ) : (
              <FileSearch className="mt-1 size-6 shrink-0 text-[#006838] dark:text-[#d0e3c8]" aria-hidden />
            )}
            <div>
              <h2 id="retrieve-dialog-title" className="text-2xl font-bold tracking-tight text-[#006838] dark:text-[#d0e3c8]">
                {verification ? 'Verify your email' : 'Retrieve your proposal or cover note'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proposal retrieval"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[#f1f2f0] hover:text-[var(--text-main)] focus-visible:outline-2 focus-visible:outline-[#006838] dark:hover:bg-[#303232] dark:hover:text-white"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {verification ? (
          <ResumeOtpPanel
            reference={verification.reference}
            sentTo={verification.sentTo}
            expiresInSeconds={verification.expiresInSeconds}
            onVerified={verified}
            onCancel={() => setVerification(null)}
            onNewQuote={startNewQuote}
          />
        ) : (
          <>
            <p className="mt-3 text-base leading-6 text-[var(--text-sub)]">
              Enter your proposal reference to review your saved quote and continue to payment. If your policy has been
              issued, you can view your cover note.
            </p>
            <ProposalRetrieveForm
              initialValue={reference}
              notice={notice}
              loading={loading}
              onSearch={(no) => void search(no)}
              onNewQuote={startNewQuote}
              onRetry={() => void search(reference)}
            />
          </>
        )}
      </div>
    </dialog>
  )
}
