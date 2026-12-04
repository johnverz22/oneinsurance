import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { CtplVehicleClass, CtplPlan } from '@/types/ctpl-insurance'

// ---------------------------------------------------------------------------
// State shape
// ---------------------------------------------------------------------------

export interface CtplInsuranceStoreState {
  /** Vehicle class the user is currently comparing or has selected. */
  selectedVehicleClass: CtplVehicleClass | null
  /** Returned by the compare-quote init; used to resume the WebSocket channel. */
  clientRequestId: string | null
  /** The plan the user clicked "Select plan" on. */
  selectedPlan: CtplPlan | null
  /** Internal carrier code associated with the selected plan. */
  carrierCode: string | null
  /**
   * Coverage window for the selected plan.
   * Stored as ISO-8601 strings (no Date objects — sessionStorage safe).
   */
  duration: { effectiveDate: string; expiryDate: string } | null
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export interface CtplInsuranceStoreActions {
  /**
   * Persist the user's selected plan after they click "Select plan".
   * Does NOT reset existing state on every landing page visit — only when
   * the user actively chooses a new plan.
   */
  selectPlan: (
    plan: CtplPlan,
    carrierCode: string,
    vehicleClass: CtplVehicleClass,
    clientRequestId: string,
    duration: { effectiveDate: string; expiryDate: string }
  ) => void
  /** Select vehicle class without committing a plan (used by the compare form). */
  setVehicleClass: (vehicleClass: CtplVehicleClass | null) => void
  /** Full reset — clears all selection state. */
  reset: () => void
}

export type CtplInsuranceStore = CtplInsuranceStoreState & CtplInsuranceStoreActions

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

const initialState: CtplInsuranceStoreState = {
  selectedVehicleClass: null,
  clientRequestId: null,
  selectedPlan: null,
  carrierCode: null,
  duration: null,
}

// ---------------------------------------------------------------------------
// Store
//
// Storage key: ctpl-insurance-storage-v2
//   Using -v2 avoids hydrating stale sessions from any legacy -v1 key.
//   version: 1 means Zustand persist will call migrate() when it reads a
//   stored payload with a lower version number.
// ---------------------------------------------------------------------------

export const useCtplInsuranceStore = create<CtplInsuranceStore>()(
  persist(
    (set) => ({
      ...initialState,

      selectPlan: (plan, carrierCode, vehicleClass, clientRequestId, duration) =>
        set({
          selectedPlan: plan,
          carrierCode,
          selectedVehicleClass: vehicleClass,
          clientRequestId,
          duration,
        }),

      setVehicleClass: (vehicleClass) =>
        set({ selectedVehicleClass: vehicleClass }),

      reset: () => set(initialState),
    }),
    {
      name: 'ctpl-insurance-storage-v2',
      version: 1,
      storage: createJSONStorage(() => sessionStorage),
      /**
       * Migrate stale persisted state.
       * Any payload persisted with version < 1 (or no version) is wiped and
       * replaced with initialState to avoid type mismatches.
       */
      migrate: (_persistedState, fromVersion) => {
        if (fromVersion < 1) {
          // Discard whatever was stored; start fresh.
          return initialState
        }
        return _persistedState as CtplInsuranceStoreState
      },
      /**
       * Only persist the selection state; skip transient UI state if added later.
       */
      partialize: (state) => ({
        selectedVehicleClass: state.selectedVehicleClass,
        clientRequestId: state.clientRequestId,
        selectedPlan: state.selectedPlan,
        carrierCode: state.carrierCode,
        duration: state.duration,
      }),
    }
  )
)
