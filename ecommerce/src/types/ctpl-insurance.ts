import { z } from 'zod'

// ---------------------------------------------------------------------------
// Vehicle classes — matches the backend ProductType values for CTPL
// ---------------------------------------------------------------------------

export const CtplVehicleClassSchema = z.enum([
  'PRIVATECAR',
  'MOTORCYCLE',
  'LMT',
  'ACTC',
  'TPMB',
  'PTB',
  'HTPB',
])

export type CtplVehicleClass = z.infer<typeof CtplVehicleClassSchema>

// ---------------------------------------------------------------------------
// Benefit — a single line in a plan's MainBenefits array
// ---------------------------------------------------------------------------

export const CtplBenefitSchema = z.object({
  BenefitDesc: z.string(),
  Silimit: z.string(),
  DefaultLimitDesc: z.string(),
})

export type CtplBenefit = z.infer<typeof CtplBenefitSchema>

// ---------------------------------------------------------------------------
// Plan — a single CTPL plan returned from the compare-quote endpoint
// ---------------------------------------------------------------------------

export const CtplPlanSchema = z.object({
  CarrierCode: z.string(),
  CarrierPlanCode: z.string(),
  CarrierProductCode: z.string(),
  CarrierProductName: z.string(),
  CarrierPlanDesc: z.string(),
  /** Gross premium (may be absent while the backend rolls out unified fields). */
  DuePremium: z.number().optional(),
  GrossPremium: z.number().optional(),
  BeforeVatPremium: z.number().optional(),
  /** Alias used by some older backend responses. */
  Premium: z.number().optional(),
  MainBenefits: z.array(CtplBenefitSchema),
})

export type CtplPlan = z.infer<typeof CtplPlanSchema>

// ---------------------------------------------------------------------------
// Init response — POST /api/ctpl-insurance/compare-quote → 202
// ---------------------------------------------------------------------------

export const CtplCompareInitResponseSchema = z.object({
  ClientRequestId: z.string(),
  /** Websocket channel name; falls back to ClientRequestId when absent. */
  channel: z.string().optional(),
  SupportedCarrier: z.array(z.string()).optional(),
})

export type CtplCompareInitResponse = z.infer<typeof CtplCompareInitResponseSchema>

// ---------------------------------------------------------------------------
// WebSocket event — fired by `.insurance.plan.received` on the Echo channel
// ---------------------------------------------------------------------------

export const CtplPlanEventSchema = z.object({
  /** BFF fetches /api/ctpl-insurance/plans?cacheKey=<cache_key> to retrieve the plan. */
  cache_key: z.string(),
})

export type CtplPlanEvent = z.infer<typeof CtplPlanEventSchema>
