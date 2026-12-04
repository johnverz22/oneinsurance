import type { CtplVehicleClass } from '@/types/ctpl-insurance'

// ---------------------------------------------------------------------------
// Manila-aware date helpers
// Using Intl.DateTimeFormat avoids the classic UTC-offset bug where
// `new Date().toISOString().slice(0, 10)` returns yesterday for UTC+8 users
// after midnight UTC.
// ---------------------------------------------------------------------------

function getManilaDateString(): string {
  // Returns YYYY-MM-DD in Asia/Manila local time (UTC+8).
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date())
}

function addOneYear(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Payload shape — matches the backend CTPL compare-quote contract (PascalCase).
// TODO CT-00-2: confirm whether snake_case is required; switch here if so.
// ---------------------------------------------------------------------------

export interface CtplCompareQuotePayload {
  Duration: '1'
  EffectiveDate: string
  ExpiryDate: string
  IsCTPL: 'Y'
  PolicyLobList: [
    {
      ProductCode: 'MOTOR'
      PolicyRiskList: [{ ProductElementCode: 'R00004'; IsPlateNoAvailable: 'Y' }]
    },
  ]
  ProductCode: 'MOTOR'
  /** Vehicle class — sent to the backend as ProductType. */
  ProductType: CtplVehicleClass
  ProductVersion: '1.0'
  AgentCode: string
  /**
   * Product slug used by the backend for attribution.
   * Default: 'ctpl-insurance'. Update when CT-00-2 confirms the correct value.
   */
  Slug: string
}

// ---------------------------------------------------------------------------
// Builder — pure function, no side effects, unit-testable.
// ---------------------------------------------------------------------------

export function buildCtplComparePayload(
  vehicleClass: CtplVehicleClass,
  agentCode: string
): CtplCompareQuotePayload {
  const effectiveDate = getManilaDateString()
  const expiryDate = addOneYear(effectiveDate)

  return {
    Duration: '1',
    EffectiveDate: effectiveDate,
    ExpiryDate: expiryDate,
    IsCTPL: 'Y',
    PolicyLobList: [
      {
        ProductCode: 'MOTOR',
        PolicyRiskList: [{ ProductElementCode: 'R00004', IsPlateNoAvailable: 'Y' }],
      },
    ],
    ProductCode: 'MOTOR',
    ProductType: vehicleClass,
    ProductVersion: '1.0',
    AgentCode: agentCode,
    // TODO CT-00-2: confirm correct slug with backend team.
    Slug: 'ctpl-insurance',
  }
}
