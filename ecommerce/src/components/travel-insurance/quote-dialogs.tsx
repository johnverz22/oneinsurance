'use client'

import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Loader2 } from 'lucide-react'
import { PH_ID_TYPES, PersonalInfoFormData, PolicyHolderFormData } from '@/types/travel-insurance/travel-insurance-request'
import type { TravellerView } from '@/types/travel-insurance/travellers'
import { getCityNameByCityCode, getProvinceNameByProvCode } from '@/utils/address-util'
import { titleCase } from '@/utils/trip-summary'
import { ScrollableModal } from '@/components/ui/scrollable-modal'
import { sortByDisplayIndex } from '@/utils/travel/travellers'

const outlineBtn =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-[#006838] px-4 py-2 text-sm font-semibold text-[#006838] hover:bg-[#f1f2f0] dark:border-[#707873] dark:text-[var(--text-main)] dark:hover:bg-[#303232]'

export function DataSharingDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ScrollableModal
      open={open}
      onClose={onClose}
      title="Data sharing agreement"
      titleId="data-sharing-title"
      descriptionId="data-sharing-intro"
      maxWidth="max-w-4xl"
      closeLabel="Close data sharing agreement"
    >
      <p id="data-sharing-intro" className="text-base leading-6">
        By agreeing, you authorise the use and sharing of the information provided for this insurance application,
        subject to the following:
      </p>
      <ol className="mt-5 list-decimal space-y-4 pl-5 text-base leading-6">
        <li><strong>Purpose.</strong> Information may be used to assess the application, verify identity, administer cover and process claims.</li>
        <li><strong>Recipients.</strong> Relevant information may be shared with the selected insurer and authorised service providers only as needed for these purposes or as required by law.</li>
        <li><strong>Protection.</strong> Information should be handled securely and retained only for the applicable service and legal requirements.</li>
        <li><strong>Your choices.</strong> You may request access or corrections, or ask about withdrawing consent, by contacting One Insurance. Withdrawal may affect the services that can be provided.</li>
        <li><strong>Other travellers.</strong> When providing information for another person, you confirm that you have their authority or are authorised to act for a minor.</li>
      </ol>
      <div className="mt-6 flex justify-end sm:justify-start">
        <button type="button" onClick={onClose} className={outlineBtn}>
          Close
        </button>
      </div>
    </ScrollableModal>
  )
}

interface EditTravellersDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
}

export function EditTravellersDialog({ open, onClose, onConfirm }: EditTravellersDialogProps) {
  return (
    <ScrollableModal
      open={open}
      onClose={onClose}
      title="Edit travellers?"
      titleId="edit-travellers-title"
      maxWidth="max-w-md"
      closeLabel="Close edit travellers dialog"
    >
      <p className="text-base leading-6 text-[var(--text-sub)]">
        You&apos;ll go back to Step 1 to change your search and compare plans again.
        All traveller details you&apos;ve entered will be lost.
      </p>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className={outlineBtn}>
          Keep editing
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="btn-primary inline-flex min-h-11 items-center justify-center px-5 py-3 text-base font-semibold"
        >
          Go back &amp; compare
        </button>
      </div>
    </ScrollableModal>
  )
}

export interface ReviewTrip {
  route: string
  dates: string
  duration: string
  travellers: string
  tripType: string
  planType: string
}

interface ReviewDialogProps {
  open: boolean
  onClose: () => void
  onSubmit: () => void
  submitting: boolean
  error: { message: string; details: string[] } | null
  trip: ReviewTrip
  travellers: PersonalInfoFormData[]
  adults: number
  insurer: string
  planName: string
  addons: string[]
  travellerViews?: readonly TravellerView[]
  /** Set on child-only trips. */
  policyHolder?: PolicyHolderFormData | null
}

const Row = ({ label, value, wide }: { label: string; value?: string | null; wide?: boolean }) => (
  <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
    <dt className="text-sm text-[var(--text-muted)] dark:text-[var(--text-sub)]">{label}</dt>
    <dd className="mt-1 break-words text-base font-medium text-[var(--text-main)] dark:text-[var(--text-main)]">{value || 'Not provided'}</dd>
  </div>
)

function ApprovalForm({
  onClose,
  onSubmit,
  submitting,
  error,
}: Pick<ReviewDialogProps, 'onClose' | 'onSubmit' | 'submitting' | 'error'>) {
  const [approved, setApproved] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!submitting) return
    const t = setTimeout(() => setSlow(true), 10_000)
    return () => {
      clearTimeout(t)
      setSlow(false)
    }
  }, [submitting])
  return (
    <form
      className="mt-6 border-t border-[#dfe7df] pt-6 dark:border-[#3d4140]"
      onSubmit={(e) => {
        e.preventDefault()
        if (approved && !submitting) onSubmit()
      }}
    >
      <label className="flex items-start gap-3 text-base leading-6">
        <input
          type="checkbox"
          checked={approved}
          onChange={(e) => setApproved(e.target.checked)}
          className="mt-1 size-4 shrink-0 accent-[#006838]"
        />
        <span>I have reviewed the details above and approve this application for submission.</span>
      </label>
      <p className="mt-3 text-xs leading-5 text-[var(--text-muted)] dark:text-[var(--text-sub)]">
        Generated proposals cannot be edited. Changes after submission require cancellation and a new quote.
      </p>
      <p role="status" className="mt-3 text-sm text-[var(--text-muted)] dark:text-[var(--text-sub)]">
        {submitting
          ? slow
            ? 'This is taking longer than usual. Please keep this page open — we will stop and let you retry after 60 seconds.'
            : 'Verifying your details and generating your quote…'
          : ''}
      </p>
      {error && !submitting && (
        <div role="alert" className="mt-3 min-w-0 wrap-anywhere text-base leading-6 text-red-700 dark:text-red-300">
          <p>{error.message}</p>
          {error.details.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {error.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={submitting} className={outlineBtn}>
          Back to edit
        </button>
        <button
          type="submit"
          disabled={!approved || submitting}
          className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Generating quote…
            </>
          ) : (
            error ? 'Try again →' : 'Approve and submit →'
          )}
        </button>
      </div>
    </form>
  )
}

const sectionTitle = 'text-lg font-semibold text-[#006838] dark:text-[#d0e3c8]'

export function ReviewDialog({
  open,
  onClose,
  onSubmit,
  submitting,
  error,
  trip,
  travellers,
  adults,
  insurer,
  planName,
  addons,
  travellerViews,
  policyHolder,
}: ReviewDialogProps) {
  // Prevent backdrop-click dismissal while a submission is in flight
  const handleClose = () => !submitting && onClose()

  return (
    <ScrollableModal
      open={open}
      onClose={handleClose}
      title="Review your application"
      titleId="application-review-title"
      closeLabel="Close application review"
    >
      <p className="text-base leading-6 text-[var(--text-muted)] dark:text-[var(--text-sub)]">
        Check the travel, identity and plan details below before approving and submitting your application.
      </p>

      <div className="mt-6 space-y-6">
        <section aria-labelledby="review-trip-title">
          <h3 id="review-trip-title" className={sectionTitle}>Travel details</h3>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <Row label="Route" value={trip.route} />
            <Row label="Travel dates" value={trip.dates} />
            <Row label="Duration" value={trip.duration} />
            <Row label="Travellers" value={trip.travellers} />
            <Row label="Trip type" value={trip.tripType} />
            <Row label="Plan type" value={trip.planType} />
          </dl>
        </section>

        {policyHolder && (
          <section aria-labelledby="review-holder-title" className="border-t border-[#dfe7df] pt-6 dark:border-[#3d4140]">
            <h3 id="review-holder-title" className={sectionTitle}>Policy holder</h3>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <Row
                label="Full name"
                value={[policyHolder.firstName, policyHolder.middleName, policyHolder.lastName, policyHolder.suffix !== 'No Suffix' ? policyHolder.suffix : ''].filter(Boolean).join(' ')}
              />
              <Row label="Relationship" value={policyHolder.relationship} />
              <Row label="Date of birth" value={policyHolder.dateOfBirth ? format(policyHolder.dateOfBirth, 'MMM d, yyyy') : ''} />
              <Row label="Email" value={policyHolder.email} />
              <Row label="Mobile" value={policyHolder.mobileNumber ? `+63 ${policyHolder.mobileNumber}` : ''} />
              <Row label="ID" value={`${PH_ID_TYPES[policyHolder.idType]} · ${policyHolder.idNumber}`} />
              <Row
                label="Address"
                wide
                value={[
                  policyHolder.address.line1,
                  policyHolder.address.line2,
                  titleCase(getCityNameByCityCode(policyHolder.address.city) ?? ''),
                  titleCase(getProvinceNameByProvCode(policyHolder.address.province) ?? ''),
                  policyHolder.address.zipCode,
                ].filter(Boolean).join(', ')}
              />
              <Row label="Front of ID" value={policyHolder.idFrontUploaded ? 'Uploaded' : ''} />
            </dl>
          </section>
        )}

        <section aria-labelledby="review-kyc-title" className="border-t border-[#dfe7df] pt-6 dark:border-[#3d4140]">
          <h3 id="review-kyc-title" className={sectionTitle}>Traveller KYC details</h3>
          <div className="mt-4 space-y-4">
            {sortByDisplayIndex(
              travellers.map((t, pos) => {
                const view = travellerViews?.[pos]
                return { t, i: view?.index ?? pos, displayIndex: t.displayIndex ?? view?.displayIndex ?? pos + 1, view }
              })
            ).map(({ t, i, displayIndex, view }) => {
              const ageLabel = view?.ageGroup
                ? view.ageGroup === 'child'
                  ? 'Child'
                  : 'Adult'
                : i < adults
                  ? 'Adult'
                  : 'Child'
              const name = [t.firstName, t.middleName, t.lastName, t.suffix && t.suffix !== 'No Suffix' ? t.suffix : '']
                .filter(Boolean)
                .join(' ')
              const address = [
                t.address.line1,
                t.address.line2,
                titleCase(getCityNameByCityCode(t.address.city) ?? ''),
                titleCase(getProvinceNameByProvCode(t.address.province) ?? ''),
                t.address.zipCode,
              ]
                .filter(Boolean)
                .join(', ')
              return (
                <div key={i} className="rounded-md border border-[#dfe7df] bg-[#f1f2f0] p-4 dark:border-[#3d4140] dark:bg-[#303232]">
                  <h4 className="font-semibold">
                    Traveller {displayIndex} · {ageLabel}
                  </h4>
                  <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
                    <Row label="Full name" value={name} />
                    <Row label="Gender" value={t.gender === 'M' ? 'Male' : 'Female'} />
                    <Row label="Date of birth" value={t.dateOfBirth ? format(t.dateOfBirth, 'MMM d, yyyy') : ''} />
                    <Row label="Email" value={t.email} />
                    <Row label="Mobile" value={t.mobileNumber ? `+63 ${t.mobileNumber}` : ''} />
                    <Row label="ID type" value={PH_ID_TYPES[t.idType]} />
                    <Row label="ID number" value={t.idNumber} />
                    <Row label="Address" value={address} wide />
                    {!policyHolder && (
                      <>
                        <Row label="Front of ID" value={t.idFrontUploaded ? 'Uploaded' : ''} />
                        <Row label="Back of ID" value={t.idBackUploaded ? 'Uploaded' : 'Not provided (optional)'} />
                      </>
                    )}
                    <Row label="Fully vaccinated against COVID-19" value={t.isCovidVaccinated ? 'Yes' : 'No'} />
                    <Row label="Data sharing agreement" value={t.is_data_sharing_consent ? 'Agreed' : 'Not agreed'} />
                    {t.hasBeneficiary && (
                      <>
                        <Row
                          label="Beneficiary"
                          value={[t.beneficiary.firstName, t.beneficiary.middleName, t.beneficiary.lastName].filter(Boolean).join(' ')}
                        />
                        <Row label="Relationship" value={t.beneficiary.relationship} />
                      </>
                    )}
                  </dl>
                </div>
              )
            })}
          </div>
        </section>

        <section aria-labelledby="review-plan-title" className="border-t border-[#dfe7df] pt-6 dark:border-[#3d4140]">
          <h3 id="review-plan-title" className={sectionTitle}>Plan details</h3>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <Row label="Insurer" value={insurer} />
            <Row label="Selected plan" value={planName} />
          </dl>
          <div className="mt-5">
            <h4 className="font-semibold">Selected add-ons</h4>
            {addons.length ? (
              <ul className="mt-3 list-disc space-y-2 pl-5 text-base text-[var(--text-main)] dark:text-[var(--text-main)]">
                {addons.map((a) => (
                  <li key={a} className="font-medium">{a}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-base text-[var(--text-muted)] dark:text-[var(--text-sub)]">No add-ons added</p>
            )}
            {addons.length > 0 && (
              <p className="mt-3 text-xs text-[var(--text-muted)] dark:text-[var(--text-sub)]">
                Add-ons are priced when your quote is generated.
              </p>
            )}
          </div>
        </section>
      </div>

      <ApprovalForm onClose={handleClose} onSubmit={onSubmit} submitting={submitting} error={error} />
    </ScrollableModal>
  )
}
