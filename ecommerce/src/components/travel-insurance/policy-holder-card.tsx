'use client'

import { useMemo } from 'react'
import { format, subYears } from 'date-fns'
import { AlertCircle, CheckCircle2, ChevronDown } from 'lucide-react'
import { BirthDateField } from '@/components/travel-insurance/birth-date-field'
import { SectionHeading } from '@/components/travel-insurance/traveller-card'
import { citiesMunicipalities } from '@/constants/phil-city-mun'
import { provinces } from '@/constants/phil-prov'
import {
  POLICY_HOLDER_RELATIONSHIPS,
  PolicyHolderFormData,
  SuffixEnum,
  PH_ID_TYPES,
  PhilippineIdTypeEnum,
  getIdFormatDescription,
} from '@/types/travel-insurance/travel-insurance-request'
import { getZipCodeByCityCode } from '@/utils/address-util'
import { parseLocalIsoDate } from '@/utils/travel/age'
import { setPath, TravellerFieldRules } from '@/utils/traveller-form'

interface PolicyHolderCardProps {
  index: number
  data: PolicyHolderFormData
  errors: Record<string, string>
  showErrors: boolean
  open: boolean
  onToggle: (open: boolean) => void
  onChange: (update: (prev: PolicyHolderFormData) => PolicyHolderFormData) => void
  onOpenAgreement: () => void
  rules: TravellerFieldRules
  departureIso: string
  onScanningChange?: (scanning: boolean) => void
  /** Optional card heading override (e.g. "Policy holder · Traveller 1"). */
  title?: string
  /** Optional muted subtitle next to the heading (e.g. "Adult · fill this first"). */
  subtitle?: string
}

const toInput = (d?: Date | null) =>
  d instanceof Date && !isNaN(d.getTime()) ? format(d, 'yyyy-MM-dd') : ''

export function PolicyHolderCard({
  index,
  data,
  errors,
  showErrors,
  open,
  onToggle,
  onChange,
  onOpenAgreement,
  rules,
  departureIso,
  onScanningChange,
  title = 'Policy holder',
  subtitle,
}: PolicyHolderCardProps) {
  const prefix = `holder-${index}`
  const key = (path: string) => `holder.${index}.${path}`
  const err = (path: string) => (showErrors ? errors[key(path)] : undefined)
  const missingCount = Object.keys(errors).filter((k) => k.startsWith(`holder.${index}.`)).length
  const fullName = [data.firstName, data.lastName].map((s) => s.trim()).filter(Boolean).join(' ')
  const set = (path: string, value: unknown) => onChange((d) => setPath(d, path, value))

  const cities = useMemo(
    () => citiesMunicipalities.filter((c) => c.provCode === data.address.province),
    [data.address.province]
  )

  const departure = parseLocalIsoDate(departureIso)
  const maxDob = format(subYears(departure ?? new Date(), 18), 'yyyy-MM-dd')

  const field = (path: string, optional?: boolean) => ({
    id: `${prefix}-${path}`,
    'data-field': key(path),
    required: optional ? undefined : true,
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

  const textInput = (path: string, label: string, value: string, maxLength: number, optional?: boolean) => (
    <div>
      {lbl(path, label, optional)}
      <input
        {...field(path, optional)}
        maxLength={maxLength}
        autoComplete="off"
        value={value}
        onChange={(e) => set(path, e.target.value)}
      />
      {errText(path)}
    </div>
  )

  return (
    <div className="travel-applicant-card travel-kyc-disclosure">
      <button
        type="button"
        onClick={() => onToggle(!open)}
        aria-expanded={open}
        aria-controls={`${prefix}-body`}
        className="flex w-full min-h-11 cursor-pointer items-center justify-between gap-4 text-left"
      >
        <h3 className="min-w-0 flex flex-wrap items-center gap-2 text-base font-semibold">
          <span>{title}</span>
          {subtitle && <span className="font-normal text-[var(--text-muted)]">· {subtitle}</span>}
        </h3>
        <span className="flex shrink-0 items-center gap-3">
          {!open ? (
            missingCount === 0 ? (
              <span className="flex items-center gap-1 rounded-full bg-[#e2eddb] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)] dark:bg-[#1c3020] dark:text-[#d0e3c8]">
                <CheckCircle2 className="size-3.5" aria-hidden />
                {fullName ? `${fullName} · Complete` : 'Complete'}
              </span>
            ) : (
              <span
                className={
                  showErrors
                    ? 'flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-900/20 dark:text-red-300'
                    : 'rounded-full bg-[var(--subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-sub)]'
                }
              >
                {showErrors && <AlertCircle className="size-3.5" aria-hidden />}
                {fullName ? `${fullName} · ` : ''}
                {missingCount} {missingCount === 1 ? 'field' : 'fields'} left
              </span>
            )
          ) : (
            showErrors &&
            (missingCount > 0 ? (
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-900/20 dark:text-red-300">
                {missingCount} field{missingCount === 1 ? '' : 's'} incomplete
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded-full bg-[#e2eddb] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)] dark:bg-[#1c3020] dark:text-[#d0e3c8]">
                <CheckCircle2 className="size-3.5" aria-hidden />
                Complete
              </span>
            ))
          )}
          <ChevronDown
            className={`size-5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </span>
      </button>

      <div id={`${prefix}-body`} hidden={!open} className="pt-6">
        <fieldset>
          <legend className="sr-only">Policy holder details</legend>

          <div className="sm:max-w-xs">
            {lbl('relationship', 'Relationship to traveller(s)')}
            <select {...field('relationship')} value={data.relationship} onChange={(e) => set('relationship', e.target.value)}>
              <option value="" disabled>Select relationship</option>
              {POLICY_HOLDER_RELATIONSHIPS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            {errText('relationship')}
          </div>

          <div className="mt-6">
            <SectionHeading>1 &middot; Personal details</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-3">
              {textInput('firstName', 'First name', data.firstName, 100)}
              {textInput('middleName', 'Middle name', data.middleName ?? '', 100, true)}
              {textInput('lastName', 'Last name', data.lastName, 100)}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                {lbl('suffix', 'Suffix', true)}
                <select {...field('suffix', true)} value={data.suffix ?? 'No Suffix'} onChange={(e) => set('suffix', e.target.value)}>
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
                <BirthDateField
                  id={`${prefix}-dateOfBirth`}
                  value={toInput(data.dateOfBirth)}
                  onChange={(iso) => set('dateOfBirth', iso ? parseLocalIsoDate(iso) : null)}
                  error={Boolean(err('dateOfBirth'))}
                  describedBy={err('dateOfBirth') ? `${prefix}-dateOfBirth-error` : undefined}
                  required
                  maxDate={maxDob}
                />
                {errText('dateOfBirth')}
              </div>
            </div>
          </div>

          <div className="mt-6">
            <SectionHeading>2 &middot; ID</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                {lbl('idType', 'ID type')}
                <select
                  {...field('idType')}
                  value={data.idType}
                  onChange={(e) => {
                    set('idType', e.target.value as PhilippineIdTypeEnum)
                    set('idNumber', '')
                  }}
                >
                  {Object.entries(PH_ID_TYPES).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
                {errText('idType')}
              </div>
              <div>
                {lbl('idNumber', 'ID number')}
                <input
                  {...field('idNumber')}
                  type="text"
                  autoComplete="off"
                  maxLength={100}
                  placeholder={data.idType ? getIdFormatDescription(data.idType as PhilippineIdTypeEnum) : ''}
                  value={data.idNumber}
                  onChange={(e) => set('idNumber', e.target.value)}
                />
                {data.idType && (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {getIdFormatDescription(data.idType as PhilippineIdTypeEnum)}
                  </p>
                )}
                {errText('idNumber')}
              </div>
            </div>
          </div>

          <div className="mt-6">
            <SectionHeading>3 &middot; Contact</SectionHeading>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                {lbl('email', 'Email')}
                <input {...field('email')} type="email" autoComplete="off" value={data.email} onChange={(e) => set('email', e.target.value)} />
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
                    onChange={(e) => set('mobileNumber', e.target.value.replace(/\D/g, '').replace(/^0/, ''))}
                  />
                </div>
                {errText('mobileNumber')}
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <SectionHeading>4 &middot; Address</SectionHeading>
            <div className="grid gap-4 lg:grid-cols-2">
              {textInput('address.line1', 'Address line 1', data.address.line1, 40)}
              {textInput('address.line2', 'Address line 2', data.address.line2 ?? '', 40, !rules.requiresAddressLine2)}
            </div>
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
              {textInput('address.zipCode', 'ZIP code', data.address.zipCode, 12)}
            </div>
          </div>

          <label className="mt-6 flex min-h-11 min-w-0 cursor-pointer items-start gap-3 py-2 text-sm leading-6">
            <input
              data-field={key('is_data_sharing_consent')}
              type="checkbox"
              required
              checked={data.is_data_sharing_consent}
              aria-invalid={err('is_data_sharing_consent') ? true : undefined}
              onChange={(e) => set('is_data_sharing_consent', e.target.checked)}
              className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
            />
            <span>
              I agree to the Data sharing agreement. <span aria-hidden className="text-red-600">*</span>{' '}
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); onOpenAgreement() }}
                aria-haspopup="dialog"
                className="font-semibold text-[var(--primary)] underline underline-offset-4 hover:no-underline dark:text-[#d0e3c8]"
              >
                Read agreement
              </button>
            </span>
          </label>
          {errText('is_data_sharing_consent')}
        </fieldset>
      </div>
    </div>
  )
}
