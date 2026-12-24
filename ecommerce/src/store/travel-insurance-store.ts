import { addDays } from 'date-fns'
import { create } from 'zustand'

// Module-level singleton — survives component unmount/remount within the same page session.
// File objects cannot be serialized to sessionStorage, so we keep them in memory here.
export const idFilesStore = new Map<number, { frontId: File | null; backId: File | null }>()

// ID images of the non-traveller policy holder (child-only trips), keyed by holder index.
export const holderIdFilesStore = new Map<number, { frontId: File | null; backId: File | null }>()

import { devtools, createJSONStorage, persist } from 'zustand/middleware'
import {
  CoverageOptionFormData,
  PersonalInfoFormData,
  PolicyHolderFormData,
  TravelersInfoFormData,
  TravelInsuranceFormData,
} from '@/types/travel-insurance/travel-insurance-request'
import {
  FullQuoteResponse,
  IssueQuoteResponse,
} from '@/types/travel-insurance/policy-types'
import { TravelInsuranceApiResponse } from '@/types/plan'
import {
  PaymentBrand,
  PaymentSubmitRequest,
  PaymentSubmitResponse,
} from '@/types/payment'
import { CustomFields } from '@/utils/custom-fields-storage'
import { toLocalIsoDate } from '@/utils/travel/age'
import { createEmptyTraveller, MAX_TRAVELLERS } from '@/utils/travel/travellers'
import type { PartyType, TravellerEntry } from '@/types/travel-insurance/travellers'

export type ClientRequest = {
  id?: string | undefined
  status: 'success' | 'fetching' | 'error'
  errorMessage?: string
}

export type QrphPaymentRecord = {
  proposalNo: string
  paymentId: string
  streamPath: string
  amount: string
  currency: string
  expiresAt: string | null
}

export type TravelInsuranceStoreState = {
  step: number
  highestVisitedStep: number
  policyNo?: string
  refCode: string | null
  travelDetails: TravelInsuranceFormData
  clientRequest: ClientRequest
  coverageOption: CoverageOptionFormData
  travelersInfo: TravelersInfoFormData
  policyHolders: PolicyHolderFormData[] // child-only trips only
  isFormModified: boolean // Track if form has been modified since last search
  insurancePlans: TravelInsuranceApiResponse | null
  paymentSubmitResponse: PaymentSubmitResponse | null
  qrphPayment: QrphPaymentRecord | null
  issueQuoteResponse: IssueQuoteResponse | null
  selectedPaymentBrand: PaymentBrand | null
  paymentBillingDetails?: PaymentSubmitRequest | null
  quoteRefetchCount: number
  customFields: CustomFields // Store custom fields for persistence
  isLoadingProposal: boolean // Track if proposal is being loaded from API
}

export type TravelInsuranceStoreActions = {
  nextStep: () => void
  prevStep: () => void
  setStep: (step: number) => void
  updateTravelDetails: (details: Partial<TravelInsuranceFormData>) => void
  setClientRequest: (request: ClientRequest) => void
  updateTravelersInfo: (info: TravelersInfoFormData) => void
  updatePolicyHolders: (holders: PolicyHolderFormData[]) => void
  resetPolicyHolders: () => void
  setPolicyNo: (policyNo: string) => void
  resetForm: () => void
  resetAvailForm: () => void
  updateCoverageOption: (data: Partial<CoverageOptionFormData>) => void
  resetCoverageOption: () => void
  setFormModified: (modified: boolean) => void
  setInsurancePlans: (plans: TravelInsuranceApiResponse | null) => void
  setPaymentSubmitResponse: (response: PaymentSubmitResponse | null) => void
  setQrphPayment: (payment: QrphPaymentRecord | null) => void
  incrementQuoteRefetchCount: () => void
  resetQuoteRefetchCount: () => void
  setIssueQuoteResponse: (response: IssueQuoteResponse | null) => void
  setSelectedPaymentBrand: (brand: PaymentBrand | null) => void
  setPaymentBillingDetails: (details: PaymentSubmitRequest | null) => void
  setRefCode: (refCode: string | null) => void
  updateCustomFields: (fields: Partial<CustomFields>) => void
  setCustomFields: (fields: CustomFields) => void
  resetCustomFields: () => void
  setIsLoadingProposal: (loading: boolean) => void
}

export type TravelInsuranceStore = TravelInsuranceStoreState &
  TravelInsuranceStoreActions

const createEmptyPersonalInfo = (): PersonalInfoFormData => ({
  idType: 'PAS' as const,
  idNumber: '',
  idFrontUploaded: false,
  idBackUploaded: false,
  firstName: '',
  lastName: '',
  dateOfBirth: new Date('1990-01-01'),
  suffix: 'No Suffix',
  email: '',
  mobileNumber: '',
  gender: 'M',
  address: {
    city: '',
    province: '',
    zipCode: '',
    line1: '',
    line2: '',
  },
  selectedAddons: [],
  isCovidVaccinated: false,
  is_data_sharing_consent: false,
  hasBeneficiary: false,
  beneficiary: {
    firstName: '',
    middleName: '',
    lastName: '',
    dateOfBirth: null,
    relationship: '',
  },
})

const initialState = {
  step: 1,
  highestVisitedStep: 1,
  travelDetails: {
    partyType: 'individual' as PartyType,
    travellers: [
      {
        id: 'lead-1',
        dateOfBirth: '',
        isLead: true,
        displayIndex: 1,
      },
    ],
    travelDetailList: [
      {
        DisplaySequence: 1,
        TravelCountry: '',
        PlaceOfOrgin: 'PHILIPPINES',
        TravelCoverageArea: 'APAC',
      },
    ],
    departureDate: new Date(),
    returnDate: addDays(new Date(), 7),
    isAnnualMultiTrip: false,
    agreedToTerms: true,
  },
  clientRequest: {
    id: undefined,
    status: 'fetching',
  },
  coverageOption: {
    selectedPlan: undefined,
    carrierCode: '',
  },
  travelersInfo: [createEmptyPersonalInfo()],
  policyHolders: [],
  isFormModified: false,
  insurancePlans: null,
  paymentSubmitResponse: null,
  qrphPayment: null,
  issueQuoteResponse: null,
  selectedPaymentBrand: null,
  paymentBillingDetails: null,
  quoteRefetchCount: 0,
  refCode: null,
  customFields: {}, // Initialize empty custom fields
  isLoadingProposal: false, // Initialize loading state
} satisfies TravelInsuranceStoreState

type LegacyV1TravelDetails = Partial<TravelInsuranceFormData> & {
  travelType?: 'INDIVIDUAL' | 'FAMILY'
  dateOfBirth?: Date | string
  noOfAdults?: number
  noOfChildren?: number
}

function toDobIso(raw: Date | string | undefined): string {
  if (!raw) return ''
  if (raw instanceof Date) return toLocalIsoDate(raw)
  if (typeof raw === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
    const parsed = new Date(raw)
    return Number.isNaN(parsed.getTime()) ? '' : toLocalIsoDate(parsed)
  }
  return ''
}

export function migrateTravelStoreState(
  persistedState: unknown,
  version: number
): TravelInsuranceStoreState {
  if (!persistedState || typeof persistedState !== 'object') {
    return initialState
  }

  const state = persistedState as Record<string, unknown>
  if (version >= 2) {
    return state as unknown as TravelInsuranceStoreState
  }

  const v1Details = (state.travelDetails ?? {}) as LegacyV1TravelDetails
  const v1Travelers = Array.isArray(state.travelersInfo)
    ? (state.travelersInfo as Array<Record<string, unknown>>)
    : []

  const hasPopulatedTravelers = v1Travelers.some(
    (t) =>
      Boolean(t?.firstName) ||
      Boolean(t?.lastName) ||
      Boolean(t?.idNumber) ||
      Boolean(t?.email)
  )

  const v1Count = Math.max(
    1,
    Math.min(
      MAX_TRAVELLERS,
      (Number(v1Details.noOfAdults) || 1) + (Number(v1Details.noOfChildren) || 0)
    )
  )

  let partyType: PartyType = 'individual'
  let travellers: TravellerEntry[] = [createEmptyTraveller(true)]

  if (hasPopulatedTravelers) {
    partyType =
      v1Details.travelType === 'FAMILY' && v1Count >= 2 ? 'family' : 'individual'
    const leadDob = toDobIso(v1Details.dateOfBirth)
    travellers = Array.from({ length: v1Count }, (_, idx) => ({
      id: idx === 0 ? 'lead-1' : `migrated-${idx}`,
      dateOfBirth: idx === 0 ? leadDob : '',
      isLead: idx === 0,
    }))
  }

  const {
    travelType: _t,
    dateOfBirth: _d,
    noOfAdults: _a,
    noOfChildren: _c,
    ...restDetails
  } = v1Details

  const v1Coverage = (state.coverageOption ?? {}) as Record<string, unknown>
  const { selectedAddonBenefits: _sab, ...restCoverage } = v1Coverage

  const migratedTravelersInfo = hasPopulatedTravelers
    ? v1Travelers.map((t) => ({
        ...t,
        selectedAddons: Array.isArray(t.selectedAddons) ? t.selectedAddons : [],
      }))
    : [createEmptyPersonalInfo()]

  return {
    ...(state as unknown as TravelInsuranceStoreState),
    travelDetails: {
      ...initialState.travelDetails,
      ...restDetails,
      partyType,
      travellers,
    },
    coverageOption: {
      ...initialState.coverageOption,
      ...restCoverage,
    } as CoverageOptionFormData,
    travelersInfo: migratedTravelersInfo as TravelersInfoFormData,
  }
}

export const useTravelInsuranceStore = create<TravelInsuranceStore>()(
  persist(
    (set, get) => ({
      ...initialState,
      nextStep: () =>
        set((state) => ({
          step: state.step + 1,
          highestVisitedStep: Math.max(
            state.highestVisitedStep,
            state.step + 1
          ),
        })),
      prevStep: () => set((state) => ({ step: state.step - 1 })),
      setStep: (step) =>
        set((state) => ({
          step: step,
          highestVisitedStep: Math.max(
            state.highestVisitedStep,
            step,
            state.step
          ),
        })),
      updateTravelDetails: (details) =>
        set((state) => ({
          travelDetails: { ...state.travelDetails, ...details },
        })),

      setClientRequest: (value) =>
        set((state) => ({
          clientRequest: { ...state.clientRequest, ...value },
        })),

      updateTravelersInfo: (info) =>
        set((state) => ({
          travelersInfo: info,
        })),

      updatePolicyHolders: (policyHolders) => set({ policyHolders }),
      resetPolicyHolders: () => {
        holderIdFilesStore.clear()
        set({ policyHolders: [] })
      },

      setPolicyNo: (policyNo) => set({ policyNo }),

      resetForm: () => {
        idFilesStore.clear()
        holderIdFilesStore.clear()
        // Preserve issueQuoteResponse across resets — it's post-purchase data
        // that the /policy page depends on. Clearing it here means a page
        // refresh on /policy would lose the policy and show the error screen.
        const { issueQuoteResponse } = get()
        return set({ ...initialState, issueQuoteResponse })
      },
      resetAvailForm: () => {
        idFilesStore.clear()
        holderIdFilesStore.clear()
        return set({
          step: initialState.step,
          highestVisitedStep: initialState.highestVisitedStep,
          coverageOption: initialState.coverageOption,
          travelersInfo: [createEmptyPersonalInfo()],
          policyHolders: [],
          paymentSubmitResponse: initialState.paymentSubmitResponse,
          qrphPayment: initialState.qrphPayment,
          clientRequest: initialState.clientRequest,
          insurancePlans: initialState.insurancePlans,
        })
      },

      updateCoverageOption: (data) =>
        set((state) => ({
          coverageOption: { ...state.coverageOption, ...data },
        })),
      resetCoverageOption: () => {
        holderIdFilesStore.clear()
        set({ coverageOption: initialState.coverageOption, policyHolders: [] })
      },

      setFormModified: (modified) => set({ isFormModified: modified }),
      setInsurancePlans: (plans) => set({ insurancePlans: plans }),
      setPaymentSubmitResponse: (response) =>
        set({ paymentSubmitResponse: response }),
      setQrphPayment: (payment) => set({ qrphPayment: payment }),
      incrementQuoteRefetchCount: () =>
        set((state) => ({ quoteRefetchCount: state.quoteRefetchCount + 1 })),
      resetQuoteRefetchCount: () => set({ quoteRefetchCount: 0 }),
      setIssueQuoteResponse: (response) =>
        set({ issueQuoteResponse: response }),
      setSelectedPaymentBrand: (brand) => set({ selectedPaymentBrand: brand }),
      setPaymentBillingDetails: (details) =>
        set({ paymentBillingDetails: details }),
      setRefCode: (refCode) => set({ refCode }),
      updateCustomFields: (fields) =>
        set((state) => ({
          customFields: { ...state.customFields, ...fields },
        })),
      setCustomFields: (fields) => set({ customFields: fields }),
      resetCustomFields: () => set({ customFields: {} }),
      setIsLoadingProposal: (loading) => set({ isLoadingProposal: loading }),
    }),
    {
      name: 'travel-insurance-form',
      version: 2,
      migrate: migrateTravelStoreState,
      storage: createJSONStorage(() => sessionStorage, {
        reviver: (key, value) => {
          // Convert trip date strings back to Date objects.
          // Never revive `dateOfBirth` here because travelDetails.travellers[].dateOfBirth
          // is stored as a YYYY-MM-DD string; travelersInfo[].dateOfBirth is handled in onRehydrateStorage.
          if (key === 'departureDate' || key === 'returnDate') {
            return value && typeof value === 'string' ? new Date(value) : value
          }
          return value
        },
        replacer: (key, value) => {
          // Convert Date objects to ISO strings for storage
          if (value instanceof Date) {
            return value.toISOString()
          }
          return value
        },
      }),
      onRehydrateStorage: () => (state) => {
        // Additional processing after rehydration to ensure dates are Date objects
        if (state) {
          if (
            state.travelDetails.departureDate &&
            typeof state.travelDetails.departureDate === 'string'
          ) {
            state.travelDetails.departureDate = new Date(
              state.travelDetails.departureDate
            )
          }
          if (
            state.travelDetails.returnDate &&
            typeof state.travelDetails.returnDate === 'string'
          ) {
            state.travelDetails.returnDate = new Date(
              state.travelDetails.returnDate
            )
          }

          state.policyHolders?.forEach((holder) => {
            if (typeof holder.dateOfBirth === 'string') {
              holder.dateOfBirth = new Date(holder.dateOfBirth)
            }
          })

          // Also handle travelersInfo dates (KYC forms use Date)
          if (state.travelersInfo && Array.isArray(state.travelersInfo)) {
            state.travelersInfo.forEach((traveller) => {
              if (
                traveller.dateOfBirth &&
                typeof traveller.dateOfBirth === 'string'
              ) {
                traveller.dateOfBirth = new Date(traveller.dateOfBirth)
              }
              if (
                traveller.beneficiary?.dateOfBirth &&
                typeof traveller.beneficiary.dateOfBirth === 'string'
              ) {
                traveller.beneficiary.dateOfBirth = new Date(
                  traveller.beneficiary.dateOfBirth
                )
              }
            })
          }
        }
      },
    }
  )
)

const defaultApiResponse: FullQuoteResponse = {
  success: false,
  message: '',
  data: {
    Age: 0,
    AnnualPremium: 0,
    AutoUwResultCode: '',
    BeforeVatPremium: 0,
    BusinessCateCode: '',
    BusinessObjectId: 0,
    CarrierCode: '',
    CarrierPlanCode: '',
    CarrierProductCode: '',
    DataEntryUserId: 0,
    DataEntryUserRealName: '',
    DuePremium: 0,
    EffectiveDate: '',
    ExpiryDate: '',
    FirstDataEntryDate: '',
    GrossPremium: 0,
    IsAgent: '',
    IsPremiumCalcSuccess: '',
    IsRenewable: '',
    IsTakeUpPolicy: '',
    LGT: 0,
    NoOfAdults: 0,
    NoOfChildren: 0,
    NoOfTravellers: 0,
    OrgCode: '',
    PlanCode: '',
    PolicyCustomerList: [],
    PolicyElementId: 0,
    PolicyId: '',
    PolicyLobList: [],
    PolicyStatus: 0,
    PolicyStatusForDisplay: 0,
    PolicyType: '',
    Portal: '',
    PremCalcFactorHash: '',
    PremCalcResultHash: '',
    ProductCode: '',
    ProductId: 0,
    ProductVersion: '',
    PromoCodeList: [],
    ProposalDate: '',
    ProposalNo: '',
    ProposalStatus: '',
    QuotationDate: '',
    SchemaVersion: 0,
    SumInsured: 0,
    TechProductCode: '',
    TechProductId: 0,
    TravelDays: 0,
    TravelDetailList: [],
    TravelType: '',
    TripType: '',
    VersionSeq: 0,
  },
}

interface FullQuoteResponseState {
  apiResponse: FullQuoteResponse
}

interface FullQuoteResponseActions {
  setApiResponse: (response: FullQuoteResponse) => void
  updateApiResponse: (updates: Partial<FullQuoteResponse>) => void
  resetApiResponse: () => void
}

type FullQuoteResponseStore = FullQuoteResponseState & FullQuoteResponseActions

export const useFullQuoteResponseStore = create<FullQuoteResponseStore>()(
  devtools(
    persist(
      (set) => ({
        // Initial state
        apiResponse: defaultApiResponse,

        // Actions
        setApiResponse: (response: FullQuoteResponse) =>
          set({ apiResponse: response }),

        updateApiResponse: (updates: Partial<FullQuoteResponse>) =>
          set((state) => ({
            apiResponse: { ...state.apiResponse, ...updates },
          })),

        resetApiResponse: () => set({ apiResponse: defaultApiResponse }),
      }),
      {
        name: 'policy-storage',
        storage: createJSONStorage(() => sessionStorage),
      }
    ),
    {
      name: 'policy-store',
    }
  )
)

// Export types
export type {
  FullQuoteResponseStore,
  FullQuoteResponseState,
  FullQuoteResponseActions,
}
