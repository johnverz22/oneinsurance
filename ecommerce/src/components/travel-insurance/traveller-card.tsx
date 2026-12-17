'use client'

import { useEffect, useMemo, useState } from 'react'
import { format, subYears } from 'date-fns'
import { AlertCircle, CheckCircle2, ChevronDown, Info } from 'lucide-react'
import { idFilesStore } from '@/store/travel-insurance-store'
import {
  PH_ID_TYPES,
  PersonalInfoFormData,
  SuffixEnum,
} from '@/types/travel-insurance/travel-insurance-request'
import type { AgeGroup } from '@/types/travel-insurance/travellers'
import type { InsuranceBenefit } from '@/types/plan'
import { formatBenefitLimit } from '@/utils/travel-benefits'
import { formatFreeTextMoney } from '@/utils/fx'
import { parseLocalIsoDate } from '@/utils/travel/age'
import { formatPHPAmount } from '@/utils/currency'
import { provinces } from '@/constants/phil-prov'
import { citiesMunicipalities } from '@/constants/phil-city-mun'
import { getZipCodeByCityCode } from '@/utils/address-util'
import { setPath, TravellerFieldRules } from '@/utils/traveller-form'
import type { IdOcrResult } from '@/utils/paddle-ocr-types'
import { IdUpload } from '@/components/travel-insurance/id-upload'

export interface TravellerAddonGroup {
  code: string
  name: string
  benefits: InsuranceBenefit[]
}

const addonLimit = (b: InsuranceBenefit) => {
  const limit = formatBenefitLimit(b)
  if (limit !== '—') return limit
  if (b.DefaultLimitDesc && b.DefaultLimitDesc !== '0') return formatFreeTextMoney(b.DefaultLimitDesc)
  const si = Number(b.Silimit)
  return si > 0 ? `Up to ${formatPHPAmount(si)}` : 'Included'
}

const toInput = (d?: Date | null) =>
  d instanceof Date && !isNaN(d.getTime()) ? format(d, 'yyyy-MM-dd') : ''
const fromInput = (v: string) => {
  if (!v) return null
  const [y, m, d] = v.split('-').map(Number)
  return new Date(y, m - 1, d)
}

interface TravellerCardProps {
  index: number
  displayIndex?: number
  ageGroup: AgeGroup | null
  data: PersonalInfoFormData
  errors: Record<string, string>
  showErrors: boolean
  open: boolean
  onToggle: (open: boolean) => void
  onChange: (update: (prev: PersonalInfoFormData) => PersonalInfoFormData) => void
  onOpenAgreement: () => void
  /** Lead traveller (index 0) data for copying address/contact (omit for lead card itself) */
  principalTraveller?: PersonalInfoFormData
  /** Selected insurer's field rules — drive required vs optional marking */
  rules: TravellerFieldRules
  /** Switchable add-on groups for this plan (Oona today) */
  addonGroups?: readonly TravellerAddonGroup[]
  /** Triggered when user clicks "Edit travellers" under the locked DOB */
  onEditTravellers?: () => void
  /**
   * Called when the ID scan lock changes for this traveller.
   * Parent form should disable the submit button while any scan is in-flight.
   */
  onScanningChange?: (scanning: boolean) => void
  /**
   * When true (total travellers === 1), the DOB must be an adult age (≥ 18 on
   * departure). Used to show a proactive warning and restrict the date input max.
   */
  isSingleTraveller?: boolean
  /** Departure date as YYYY-MM-DD — required for child-DOB max calculation. */
  departureIso?: string
  /**
   * True when the selected partial Individual card excludes this traveller
   * (`is_insurable: false`). Renders only DOB (plus email if lead).
   */
  isLeftOut?: boolean
}

/* ── Small helpers ── */
function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <p className="min-w-0 text-xs leading-5 font-semibold uppercase tracking-wider text-[var(--primary)] dark:text-[#d0e3c8]">
        {children}
      </p>
      <div className="h-px flex-1 bg-[var(--border)]" aria-hidden />
    </div>
  )
}

export function TravellerCard({
  index,
  displayIndex,
  ageGroup,
  data,
  errors,
  showErrors,
  open,
  onToggle,
  onChange,
  onOpenAgreement,
  principalTraveller,
  rules,
  addonGroups = [],
  onEditTravellers,
  onScanningChange,
  isSingleTraveller = false,
  departureIso,
  isLeftOut = false,
}: TravellerCardProps) {
  const prefix = `traveller-${index}`
  const isLead = index === 0
  const displayNumber = displayIndex ?? index + 1

  const err = (path: string) => (showErrors ? errors[`${index}.${path}`] : undefined)
  const missingCount = Object.keys(errors).filter((k) => k.startsWith(`${index}.`)).length

  const set = (path: string, value: unknown) => onChange((d) => setPath(d, path, value))

  /* same-address / same-contact toggles (only for T2+) */
  const [sameAddress, setSameAddress] = useState(false)
  const [sameContact, setSameContact] = useState(false)

  const cities = useMemo(
    () => citiesMunicipalities.filter((c) => c.provCode === data.address.province),
    [data.address.province]
  )

  /* ── field / label / error helpers ── */
  const field = (path: string, opts?: { optional?: boolean }) => ({
    id: `${prefix}-${path}`,
    'data-field': `${index}.${path}`,
    required: opts?.optional ? undefined : true,
    'aria-invalid': err(path) ? (true as const) : undefined,
    'aria-describedby': err(path) ? `${prefix}-${path}-error` : undefined,
    className: `ui-form-field mt-1.5 block min-h-11 w-full text-base sm:text-sm${err(path) ? ' border-red-600 outline-red-600' : ''}`,
  })

  const lbl = (path: string, text: string, optional?: boolean) => (
    <label htmlFor={`${prefix}-${path}`} className="block text-sm font-medium">
      {text}{' '}
      {optional ? (
        <span className="text-xs font-normal text-[var(--text-muted)]">(optional)</span>
      ) : (
        <span aria-hidden className="text-red-600">*</span>
      )}
    </label>
  )

  const errText = (path: string) =>
    err(path) ? (
      <p
        id={`${prefix}-${path}-error`}
        role="alert"
        className="mt-1 flex min-w-0 items-start gap-1 text-xs leading-5 text-red-700 dark:text-red-300"
      >
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 wrap-anywhere">{err(path)}</span>
      </p>
    ) : null

  /* ── OCR apply (DOB stays locked to Step 1 search) ── */
  const applyOcr = (r: IdOcrResult) =>
    onChange((d) => {
      let next = d
      if (r.first_name) next = setPath(next, 'firstName', r.first_name)
      if (r.middle_name) next = setPath(next, 'middleName', r.middle_name)
      if (r.last_name) next = setPath(next, 'lastName', r.last_name)
      if (r.id_number) next = setPath(next, 'idNumber', r.id_number)
      if (r.id_type && r.id_type in PH_ID_TYPES) next = setPath(next, 'idType', r.id_type)
      return next
    })

  const onIdChange = (front: File | null, back: File | null) => {
    idFilesStore.set(index, { frontId: front, backId: back })
    onChange((d) => ({ ...d, idFrontUploaded: !!front, idBackUploaded: !!back }))
  }

  const type = ageGroup === 'child' ? 'Child' : 'Adult'

  /* ── Copy helpers for same-as-T1 ── */
  const copySameAddress = (on: boolean) => {
    setSameAddress(on)
    if (on && principalTraveller) {
      onChange((d) => ({ ...d, address: { ...principalTraveller.address } }))
    }
  }

  const copySameContact = (on: boolean) => {
    setSameContact(on)
    if (on && principalTraveller) {
      onChange((d) => ({ ...d, email: principalTraveller.email, mobileNumber: principalTraveller.mobileNumber }))
    }
  }

  // Keep synced with the lead traveller when "Same contact/address" is checked
  // before the user fills in the lead traveller's card (e.g. when a non-lead
  // Traveller 1 is rendered above Lead Traveller 2).
  useEffect(() => {
    if (!sameContact || !principalTraveller) return
    if (
      data.email === principalTraveller.email &&
      data.mobileNumber === principalTraveller.mobileNumber
    ) {
      return
    }
    onChange((d) => ({
      ...d,
      email: principalTraveller.email,
      mobileNumber: principalTraveller.mobileNumber,
    }))
  }, [
    sameContact,
    principalTraveller,
    data.email,
    data.mobileNumber,
    onChange,
  ])

  useEffect(() => {
    if (!sameAddress || !principalTraveller) return
    const pa = principalTraveller.address
    const da = data.address
    if (
      da.line1 === pa.line1 &&
      da.line2 === pa.line2 &&
      da.province === pa.province &&
      da.city === pa.city &&
      da.zipCode === pa.zipCode
    ) {
      return
    }
    onChange((d) => ({ ...d, address: { ...pa } }))
  }, [sameAddress, principalTraveller, data.address, onChange])

  /* ── Status chip label ── */
  const chipLabel =
    !showErrors
      ? null
      : isLeftOut && !isLead
      ? null
      : missingCount > 0
      ? `${missingCount} field${missingCount === 1 ? '' : 's'} incomplete`
      : 'Complete'

  return (
    <div
      className="travel-applicant-card travel-kyc-disclosure"
      data-applicant-index={index}
    >
      {/* ── Accordion header (button for a11y) ── */}
      <button
        type="button"
        onClick={() => onToggle(!open)}
        aria-expanded={open}
        aria-controls={`${prefix}-body`}
        className="grid w-full min-h-11 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 text-left sm:flex sm:justify-between"
      >
        <h3 className="min-w-0 flex flex-wrap items-center gap-2 text-base font-semibold">
          <span>Traveller {displayNumber}</span>
          {isLead && (
            <span className="rounded-full bg-[#e2eddb] px-2 py-0.5 text-xs font-semibold text-[#006838] dark:bg-[#1c3020] dark:text-[#d0e3c8]">
              Lead
            </span>
          )}
          {isLeftOut && (
            <span className="rounded-full bg-[var(--warn-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--warn-text)]">
              Not covered
            </span>
          )}
          <span className="font-normal text-[var(--text-muted)]">· {type}</span>
        </h3>
        {showErrors && chipLabel && (
          missingCount > 0 ? (
            <span className="order-last col-span-2 flex min-w-0 max-w-full items-start gap-1 justify-self-start rounded-full bg-red-50 px-2.5 py-1 text-xs leading-5 font-semibold text-red-700 sm:order-none sm:py-0.5 dark:bg-red-900/20 dark:text-red-300">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 wrap-anywhere">{chipLabel}</span>
            </span>
          ) : (
            <span className="order-last col-span-2 flex items-center gap-1 justify-self-start rounded-full bg-[#e2eddb] px-2.5 py-1 text-xs leading-5 font-semibold text-[var(--primary)] sm:order-none sm:py-0.5 dark:bg-[#1c3020] dark:text-[#d0e3c8]">
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
              Complete
            </span>
          )
        )}
        <span className="flex shrink-0 items-center gap-3">
          <ChevronDown
            className={`size-5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </span>
      </button>

      {/* ── Collapsible body ── */}
      <div
        id={`${prefix}-body`}
        hidden={!open}
        className="pt-6"
      >
        <fieldset>
          <legend className="sr-only">
            Details for Traveller {displayNumber} ({type})
          </legend>

          {isLeftOut ? (
            <div className="space-y-5">
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-md border border-[var(--warn-border)] bg-[var(--warn-surface)] px-4 py-3 text-sm text-[var(--warn-text)]"
              >
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p className="leading-5">
                  {isLead
                    ? 'Not covered by this plan — you won’t be included in the policy, so no personal details or ID upload are needed. As the lead contact, please enter your email address for policy updates and retrieval codes.'
                    : 'Not covered by this plan — this traveller won’t be included in the policy, so no personal details or ID upload are needed.'}
                </p>
              </div>

              <div className={`grid gap-4 ${isLead ? 'sm:grid-cols-2' : 'sm:max-w-xs'}`}>
                <div>
                  {lbl('dateOfBirth', 'Date of birth')}
                  <input
                    {...field('dateOfBirth')}
                    type="date"
                    readOnly
                    aria-readonly="true"
                    aria-describedby={`${prefix}-dateOfBirth-hint${err('dateOfBirth') ? ` ${prefix}-dateOfBirth-error` : ''}`}
                    value={toInput(data.dateOfBirth)}
                    className={`ui-form-field mt-1.5 block min-h-11 w-full cursor-not-allowed bg-[var(--subtle)] text-base text-[var(--text-sub)] sm:text-sm${err('dateOfBirth') ? ' border-red-600 outline-red-600' : ''}`}
                  />
                  <p id={`${prefix}-dateOfBirth-hint`} className="mt-1 text-xs leading-5">
                    {onEditTravellers ? (
                      <button
                        type="button"
                        onClick={onEditTravellers}
                        className="font-semibold text-[var(--primary)] underline underline-offset-4 hover:no-underline dark:text-[#d0e3c8]"
                      >
                        Edit
                      </button>
                    ) : (
                      <span className="text-[var(--text-muted)]">From your search</span>
                    )}
                  </p>
                  {errText('dateOfBirth')}
                </div>

                {isLead && (
                  <div>
                    {lbl('email', 'Email')}
                    <input
                      {...field('email')}
                      type="email"
                      autoComplete="off"
                      placeholder="traveller@example.com"
                      value={data.email}
                      onChange={(e) => set('email', e.target.value)}
                    />
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Used for covered travellers without an email and for quote retrieval.
                    </p>
                    {errText('email')}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
          {/* ──────────────────── Section 1: ID ──────────────────── */}
          <SectionHeading>1 &middot; ID</SectionHeading>

          <IdUpload
            label={`ID images for traveller ${displayNumber}`}
            required={rules.requiresIdFront}
            backRequired={rules.requiresIdBack}
            initialFront={idFilesStore.get(index)?.frontId ?? null}
            initialBack={idFilesStore.get(index)?.backId ?? null}
            onChange={onIdChange}
            onOcrResult={applyOcr}
            onScanningChange={onScanningChange}
          />
          {showErrors && err('idFrontUploaded') && (
            <p
              role="alert"
              data-field={`${index}.idFrontUploaded`}
              tabIndex={-1}
              className="mt-1.5 flex min-w-0 items-start gap-1 text-xs leading-5 text-red-700 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 wrap-anywhere">{err('idFrontUploaded')}</span>
            </p>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              {lbl('idType', 'ID type')}
              <select {...field('idType')} value={data.idType} onChange={(e) => set('idType', e.target.value)}>
                {Object.entries(PH_ID_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {errText('idType')}
            </div>
            <div>
              {lbl('idNumber', 'ID number')}
              <input {...field('idNumber')} maxLength={50} autoComplete="off" value={data.idNumber} onChange={(e) => set('idNumber', e.target.value)} />
              {errText('idNumber')}
            </div>
          </div>

          {/* ──────────────────── Section 2: Personal details ──────────────────── */}
          <div className="mt-6">
            <SectionHeading>2 &middot; Personal details</SectionHeading>

            {/* First / Middle / Last — 3 cols on desktop */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                {lbl('firstName', 'First name')}
                <input {...field('firstName')} value={data.firstName} maxLength={100} autoComplete="off" onChange={(e) => set('firstName', e.target.value)} />
                {errText('firstName')}
              </div>
              <div>
                {lbl('middleName', 'Middle name', true)}
                <input {...field('middleName', { optional: true })} value={data.middleName ?? ''} maxLength={100} autoComplete="off" onChange={(e) => set('middleName', e.target.value)} />
              </div>
              <div>
                {lbl('lastName', 'Last name')}
                <input {...field('lastName')} value={data.lastName} maxLength={100} autoComplete="off" onChange={(e) => set('lastName', e.target.value)} />
                {errText('lastName')}
              </div>
            </div>

            {/* Suffix / Gender / DOB */}
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                {lbl('suffix', 'Suffix', true)}
                <select {...field('suffix', { optional: true })} value={data.suffix ?? 'No Suffix'} onChange={(e) => set('suffix', e.target.value)}>
                  {SuffixEnum.options.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                {lbl('gender', 'Gender')}
                <select {...field('gender')} value={data.gender} onChange={(e) => set('gender', e.target.value)}>
                  <option value="" disabled>Select gender</option>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                </select>
                {errText('gender')}
              </div>
              <div className="col-span-2 sm:col-span-1">
                {lbl('dateOfBirth', 'Date of birth')}
                {(() => {
                  // Max adult DOB = departure date minus 18 years.
                  const departureParsed = departureIso ? parseLocalIsoDate(departureIso) : null
                  const maxAdultDob = departureParsed ? format(subYears(departureParsed, 18), 'yyyy-MM-dd') : undefined
                  const isChildDob = isSingleTraveller && ageGroup === 'child'
                  return (
                    <>
                      <input
                        {...field('dateOfBirth')}
                        type="date"
                        readOnly
                        aria-readonly="true"
                        max={isSingleTraveller ? maxAdultDob : undefined}
                        aria-describedby={`${prefix}-dateOfBirth-hint${err('dateOfBirth') ? ` ${prefix}-dateOfBirth-error` : ''}`}
                        value={toInput(data.dateOfBirth)}
                        className={`ui-form-field mt-1.5 block min-h-11 w-full cursor-not-allowed bg-[var(--subtle)] text-base text-[var(--text-sub)] sm:text-sm${err('dateOfBirth') || isChildDob ? ' border-red-600 outline-red-600' : ''}`}
                      />
                      <p id={`${prefix}-dateOfBirth-hint`} className="mt-1 text-xs leading-5">
                        {onEditTravellers ? (
                          isChildDob ? (
                            <span className="text-red-700 dark:text-red-300">
                              A solo traveller must be 18 or older.{' '}
                              <button
                                type="button"
                                onClick={onEditTravellers}
                                className="font-semibold underline underline-offset-4 hover:no-underline"
                              >
                                Edit travellers
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={onEditTravellers}
                              className="font-semibold text-[var(--primary)] underline underline-offset-4 hover:no-underline dark:text-[#d0e3c8]"
                            >
                              Edit
                            </button>
                          )
                        ) : (
                          <span className="text-[var(--text-muted)]">From your search</span>
                        )}
                      </p>
                    </>
                  )
                })()}
                {errText('dateOfBirth')}
              </div>
            </div>
          </div>

          {/* ──────────────────── Section 3: Contact ──────────────────── */}
          <div className="mt-6">
            <SectionHeading>3 &middot; Contact</SectionHeading>

            {/* Same-contact toggle for T2+ */}
            {index > 0 && principalTraveller && (
              <label className="mb-4 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={sameContact}
                  onChange={(e) => copySameContact(e.target.checked)}
                  className="size-4 accent-[var(--primary)]"
                />
                Same contact details as primary traveller
              </label>
            )}

            {!sameContact && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  {lbl('email', 'Email', !isLead)}
                  <input
                    {...field('email', { optional: !isLead })}
                    type="email"
                    autoComplete="off"
                    placeholder="traveller@example.com"
                    value={data.email}
                    onChange={(e) => set('email', e.target.value)}
                  />
                  {!isLead && (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Optional. We&apos;ll use the lead&apos;s email.
                    </p>
                  )}
                  {errText('email')}
                </div>
                <div>
                  {lbl('mobileNumber', 'Mobile number')}
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 select-none text-sm text-[var(--text-muted)]">+63</span>
                    <input
                      {...field('mobileNumber')}
                      className={`ui-form-field mt-1.5 block min-h-11 w-full pl-12 text-base sm:text-sm${err('mobileNumber') ? ' border-red-600 outline-red-600' : ''}`}
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9171234567"
                      value={data.mobileNumber}
                      onChange={(e) => {
                        let v = e.target.value.replace(/\D/g, '')
                        // Strip the Philippine trunk prefix '0' automatically.
                        // Typing 09171234567 is the same as +63 9171234567 —
                        // remove the leading 0 so the stored value matches the
                        // field's +63 prefix and the 9XXXXXXXXX validation.
                        if (v.startsWith('0')) v = v.slice(1)
                        set('mobileNumber', v)
                      }}
                    />
                  </div>
                  {errText('mobileNumber')}
                </div>
              </div>
            )}
          </div>

          {/* ──────────────────── Section 4: Address ──────────────────── */}
          <div className="mt-6">
            <SectionHeading>4 &middot; Address</SectionHeading>

            {/* Same-address toggle for T2+ */}
            {index > 0 && principalTraveller && (
              <label className="mb-4 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={sameAddress}
                  onChange={(e) => copySameAddress(e.target.checked)}
                  className="size-4 accent-[var(--primary)]"
                />
                Same address as primary traveller
              </label>
            )}

            {!sameAddress && (
              <div className="space-y-4">
                {/* Line 1 + Line 2 — each full-width on mobile, side-by-side at lg */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    {lbl('address.line1', 'Address line 1')}
                    <input {...field('address.line1')} maxLength={40} placeholder="House / Unit / Street" value={data.address.line1} onChange={(e) => set('address.line1', e.target.value)} />
                    {errText('address.line1')}
                  </div>
                  <div>
                    {lbl('address.line2', 'Address line 2', !rules.requiresAddressLine2)}
                    <input {...field('address.line2', { optional: !rules.requiresAddressLine2 })} maxLength={40} placeholder="Barangay / Subdivision / Details" value={data.address.line2 ?? ''} onChange={(e) => set('address.line2', e.target.value)} />
                    {errText('address.line2')}
                  </div>
                </div>

                {/* Province / City / ZIP — single row */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    {lbl('address.province', 'Province')}
                    <select
                      {...field('address.province')}
                      value={data.address.province}
                      onChange={(e) =>
                        onChange((d) => ({
                          ...d,
                          address: { ...d.address, province: e.target.value, city: '', zipCode: '' },
                        }))
                      }
                    >
                      <option value="">Select province</option>
                      {provinces.map((p) => (
                        <option key={p.code} value={p.code}>{p.province}</option>
                      ))}
                    </select>
                    {errText('address.province')}
                  </div>

                  <div>
                    {lbl('address.city', 'City / Municipality')}
                    <select
                      {...field('address.city')}
                      value={data.address.city}
                      disabled={!data.address.province}
                      onChange={(e) => {
                        const zip = getZipCodeByCityCode(e.target.value)
                        onChange((d) => ({
                          ...d,
                          address: { ...d.address, city: e.target.value, zipCode: zip ? String(zip) : '' },
                        }))
                      }}
                    >
                      <option value="">Select city</option>
                      {cities.map((c, i) => (
                        <option key={`${c.cityCode}-${i}`} value={c.cityCode}>{c.city}</option>
                      ))}
                    </select>
                    {errText('address.city')}
                  </div>

                  <div>
                    {lbl('address.zipCode', 'ZIP code')}
                    <input {...field('address.zipCode')} maxLength={12} value={data.address.zipCode} onChange={(e) => set('address.zipCode', e.target.value)} />
                    {errText('address.zipCode')}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ──────────────────── Section 5: Consent & Beneficiary ──────────────────── */}
          <div className="mt-6">
            <SectionHeading>5 &middot; Consent &amp; beneficiary</SectionHeading>

            {/* COVID vaccination checkbox */}
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-6">
              <input
                type="checkbox"
                checked={!!data.isCovidVaccinated}
                onChange={(e) => set('isCovidVaccinated', e.target.checked)}
                className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                I am fully vaccinated against <span className="whitespace-nowrap">COVID-19</span>{' '}
                <span className="whitespace-nowrap text-xs font-normal text-[var(--text-muted)]">(optional)</span>
              </span>
            </label>

            {/* Data sharing consent */}
            <label className="mt-1 flex min-h-11 min-w-0 cursor-pointer items-start gap-3 py-2 text-sm leading-6">
              <input
                data-field={`${index}.is_data_sharing_consent`}
                type="checkbox"
                required
                checked={data.is_data_sharing_consent}
                aria-invalid={err('is_data_sharing_consent') ? true : undefined}
                aria-describedby={err('is_data_sharing_consent') ? `${prefix}-is_data_sharing_consent-error` : undefined}
                onChange={(e) => set('is_data_sharing_consent', e.target.checked)}
                className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
              />
              <span>
                I agree to the Data sharing agreement.{' '}
                <span aria-hidden className="text-red-600">*</span>{' '}
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); onOpenAgreement() }}
                  aria-haspopup="dialog"
                  className="font-semibold text-[var(--primary)] underline underline-offset-4 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)] dark:text-[#d0e3c8]"
                >
                  Read agreement
                </button>
              </span>
            </label>
            {errText('is_data_sharing_consent')}

            {/* Beneficiary toggle (switch row) */}
            <div className="mt-4 flex min-h-11 items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Add a beneficiary</p>
                <p className="text-xs text-[var(--text-muted)]">Optional — designate someone to receive the benefit</p>
              </div>
              {/* Toggle switch */}
              <button
                type="button"
                role="switch"
                aria-checked={data.hasBeneficiary}
                onClick={() => {
                  const next = !data.hasBeneficiary
                  onChange((d) => ({
                    ...d,
                    hasBeneficiary: next,
                    beneficiary: next
                      ? d.beneficiary
                      : { firstName: '', middleName: '', lastName: '', dateOfBirth: null, relationship: '' },
                  }))
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                  data.hasBeneficiary ? 'bg-[var(--primary)]' : 'bg-[var(--border)]'
                }`}
              >
                <span className="sr-only">{data.hasBeneficiary ? 'Remove beneficiary' : 'Add beneficiary'}</span>
                <span
                  aria-hidden
                  className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform ${
                    data.hasBeneficiary ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Beneficiary fields — revealed inline */}
            {data.hasBeneficiary && (
              <div id={`${prefix}-beneficiary`} className="mt-4 rounded-lg border border-[var(--border)] p-4">
                <div className="flex items-center gap-2 mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <Info className="size-3.5" aria-hidden />
                  Beneficiary details
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor={`${prefix}-beneficiary.firstName`} className="block text-sm font-medium">First name <span aria-hidden className="text-red-600">*</span></label>
                    <input {...field('beneficiary.firstName')} maxLength={100} value={data.beneficiary.firstName ?? ''} onChange={(e) => set('beneficiary.firstName', e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor={`${prefix}-beneficiary.middleName`} className="block text-sm font-medium">
                      Middle name <span className="text-xs font-normal text-[var(--text-muted)]">(optional)</span>
                    </label>
                    <input {...field('beneficiary.middleName', { optional: true })} maxLength={100} value={data.beneficiary.middleName ?? ''} onChange={(e) => set('beneficiary.middleName', e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor={`${prefix}-beneficiary.lastName`} className="block text-sm font-medium">Last name <span aria-hidden className="text-red-600">*</span></label>
                    <input {...field('beneficiary.lastName')} maxLength={100} value={data.beneficiary.lastName ?? ''} onChange={(e) => set('beneficiary.lastName', e.target.value)} />
                  </div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${prefix}-beneficiary.dateOfBirth`} className="block text-sm font-medium">Date of birth <span aria-hidden className="text-red-600">*</span></label>
                    <input {...field('beneficiary.dateOfBirth')} type="date" max={toInput(new Date())} value={toInput(data.beneficiary.dateOfBirth)} onChange={(e) => set('beneficiary.dateOfBirth', fromInput(e.target.value))} />
                  </div>
                  <div>
                    <label htmlFor={`${prefix}-beneficiary.relationship`} className="block text-sm font-medium">Relationship to the applicant <span aria-hidden className="text-red-600">*</span></label>
                    <input {...field('beneficiary.relationship')} placeholder="e.g. Spouse, Parent, Child" value={data.beneficiary.relationship ?? ''} onChange={(e) => set('beneficiary.relationship', e.target.value)} />
                  </div>
                </div>
                {err('beneficiary') && (
                  <p role="alert" data-field={`${index}.beneficiary`} tabIndex={-1} className="mt-3 flex min-w-0 items-start gap-1 text-xs leading-5 text-red-700 dark:text-red-300">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 wrap-anywhere">{err('beneficiary')}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ──────────────────── Section 6: Optional add-ons (per traveller) ──────────────────── */}
          {addonGroups.length > 0 && (
            <div className="mt-6" data-field={`${index}.selectedAddons`}>
              <SectionHeading>6 &middot; Optional add-ons</SectionHeading>
              <p className="mb-3 text-xs text-[var(--text-muted)]">
                Priced when your quote is created.
              </p>
              <div className="space-y-2.5">
                {addonGroups.map((addon) => {
                  const selectedAddons = data.selectedAddons ?? []
                  const selected = selectedAddons.includes(addon.code)
                  return (
                    <label key={addon.code} className={`travel-addon${selected ? ' is-selected' : ''}`}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...selectedAddons, addon.code]
                            : selectedAddons.filter((c) => c !== addon.code)
                          set('selectedAddons', next)
                        }}
                        className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="travel-addon-title block font-semibold">{addon.name}</span>
                        <span className="travel-addon-copy mt-1.5 block space-y-1 text-sm leading-5">
                          {addon.benefits.map((b, bi) => (
                            <span key={`${b.BenefitCode}-${bi}`} className="flex justify-between gap-3">
                              <span className="min-w-0">{b.BenefitDesc}</span>
                              <span className="shrink-0 font-medium">{addonLimit(b)}</span>
                            </span>
                          ))}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
              {errText('selectedAddons')}
            </div>
          )}
            </>
          )}
        </fieldset>
      </div>
    </div>
  )
}
