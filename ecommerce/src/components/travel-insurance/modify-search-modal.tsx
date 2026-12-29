'use client'

import { TripDetailsForm } from '@/components/travel-insurance/trip-details-form'

interface ModifySearchModalProps {
  agentCode: string
  open: boolean
  onClose: () => void
  onSubmitted: () => void
}

/**
 * Thin wrapper: the modal chrome (sticky header, scrollable body, static
 * footer) is owned by ScrollableModal, rendered from the modal variant of
 * TripDetailsForm so the footer submit button can bind to the form's
 * submitting state.
 */
export function ModifySearchModal({ agentCode, open, onClose, onSubmitted }: ModifySearchModalProps) {
  return (
    <TripDetailsForm
      agentCode={agentCode}
      variant="modal"
      modalOpen={open}
      onModalClose={onClose}
      onSubmitted={onSubmitted}
    />
  )
}
