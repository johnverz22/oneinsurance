'use client'

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Info, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthFetch } from '@/hooks/use-auth-fetch'
import { ActionIcon } from '@/components/ui/action-icon'
import { cn } from '@/lib/utils'
import { btnPrimaryCls, btnSecondaryCls, fieldCls } from '@/lib/ui-classes'
import {
  DEFAULT_COMMISSION_RATES,
  calculateDistribution,
  formatPercentDisplay,
  formatPhp,
  parseDecimal,
  rebalanceCounterpart,
  roundHalfAwayFromZero,
  validateNonNegativeAmount,
  validatePercentage,
  validateVatFactor,
} from '@/lib/commission-calculator'
import type {
  CommissionConfiguration,
  Product,
  VatOption,
} from '@/types/admin/catalog'
import {
  CommissionHelpDrawer,
  VAT_TREATMENT_META,
  type HelpTopicId,
  type HelpValues,
} from './commission-help-drawer'

const VAT_MODES: VatOption[] = ['DEDUCT', 'RETURN', 'VOID', 'WITH_GROSS_VAT']

const SPLIT_FIELD_KEYS = [
  'agentCommission',
  'agentOverrider',
  'agentAdmin',
  'agentAdminOverrider',
  'referralCommission',
  'referralOverrider',
  'referralAdmin',
  'referralAdminOverrider',
] as const

type SplitFieldKey = (typeof SPLIT_FIELD_KEYS)[number]

function todayDateString() {
  return new Date().toISOString().slice(0, 10)
}

function numOrDefault(
  val: string | number | null | undefined,
  fallback: number
): number {
  const parsed = parseDecimal(val)
  return parsed !== null ? parsed : fallback
}

/**
 * Resolve a split pair (recipient + admin) so the pair always adds up to
 * the base rate. The admin rate is derived, never read back from the
 * stored config, because legacy configs may hold an inconsistent pair
 * (e.g. base 30, referral 25, referral admin 10).
 */
function resolveSplitPair(
  config: CommissionConfiguration | null | undefined,
  recipientField: 'agent_commission' | 'referral_commission',
  base: number,
  fallbackRecipient: number
): { recipient: number; admin: number } {
  const recipient = roundHalfAwayFromZero(
    Math.min(Math.max(numOrDefault(config?.[recipientField], fallbackRecipient), 0), base)
  )
  return {
    recipient,
    admin: roundHalfAwayFromZero(base - recipient),
  }
}

function buildRatesPayload(
  config: CommissionConfiguration | null | undefined,
  overrides: Partial<{
    base_commission: number
    vat: number
    witholding_tax: number
    gross_vat: number
    vatOptions: VatOption
    agent_commission: number
    agent_overrider_commission: number
    agent_admin_commission: number
    agent_admin_overrider_commission: number
    referral_commission: number
    referral_overrider_commission: number
    referral_admin_commission: number
    referral_admin_overrider_commission: number
  }>
) {
  return {
    base_commission:
      overrides.base_commission ??
      numOrDefault(config?.base_commission, DEFAULT_COMMISSION_RATES.base_commission),
    agent_commission:
      overrides.agent_commission ??
      numOrDefault(config?.agent_commission, DEFAULT_COMMISSION_RATES.agent_commission),
    agent_overrider_commission:
      overrides.agent_overrider_commission ??
      numOrDefault(
        config?.agent_overrider_commission,
        DEFAULT_COMMISSION_RATES.agent_overrider_commission
      ),
    agent_admin_commission:
      overrides.agent_admin_commission ??
      numOrDefault(
        config?.agent_admin_commission,
        DEFAULT_COMMISSION_RATES.agent_admin_commission
      ),
    agent_admin_overrider_commission:
      overrides.agent_admin_overrider_commission ??
      numOrDefault(
        config?.agent_admin_overrider_commission,
        DEFAULT_COMMISSION_RATES.agent_admin_overrider_commission
      ),
    referral_commission:
      overrides.referral_commission ??
      numOrDefault(
        config?.referral_commission,
        DEFAULT_COMMISSION_RATES.referral_commission
      ),
    referral_overrider_commission:
      overrides.referral_overrider_commission ??
      numOrDefault(
        config?.referral_overrider_commission,
        DEFAULT_COMMISSION_RATES.referral_overrider_commission
      ),
    referral_admin_commission:
      overrides.referral_admin_commission ??
      numOrDefault(
        config?.referral_admin_commission,
        DEFAULT_COMMISSION_RATES.referral_admin_commission
      ),
    referral_admin_overrider_commission:
      overrides.referral_admin_overrider_commission ??
      numOrDefault(
        config?.referral_admin_overrider_commission,
        DEFAULT_COMMISSION_RATES.referral_admin_overrider_commission
      ),
    vat: overrides.vat ?? numOrDefault(config?.vat, DEFAULT_COMMISSION_RATES.vat),
    witholding_tax:
      overrides.witholding_tax ??
      numOrDefault(config?.witholding_tax, DEFAULT_COMMISSION_RATES.witholding_tax),
    gross_vat:
      overrides.gross_vat ??
      numOrDefault(config?.gross_vat, DEFAULT_COMMISSION_RATES.gross_vat),
    vatOptions:
      overrides.vatOptions ??
      config?.vatOptions ??
      DEFAULT_COMMISSION_RATES.vatOptions,
  }
}

function InfoButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-haspopup="dialog"
      aria-controls="commission-calculator-help"
      className="inline-flex size-6 items-center justify-center rounded-full text-[var(--text-sub)] transition-colors hover:bg-[#f8efd8] hover:text-[#006838] focus-visible:outline-2 focus-visible:outline-[#006838] dark:hover:bg-[#38483b] dark:hover:text-[#d0e3c8]"
    >
      <Info className="size-4" aria-hidden="true" />
    </button>
  )
}

export function ProductCommissionCard({ product }: { product: Product }) {
  const authFetch = useAuthFetch()
  const queryClient = useQueryClient()
  const config = product.active_commission_configuration ?? null

  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null)

  // 1. Commission rate editor state
  const [rateEditing, setRateEditing] = useState(false)
  const [rateInput, setRateInput] = useState(
    config?.base_commission ? String(Number(config.base_commission)) : ''
  )
  const [rateError, setRateError] = useState<string | null>(null)
  const [savingRate, setSavingRate] = useState(false)

  // 2. Taxation state
  const [vatInput, setVatInput] = useState(
    config ? String(Number(config.vat)) : String(DEFAULT_COMMISSION_RATES.vat)
  )
  const [whtInput, setWhtInput] = useState(
    config
      ? String(Number(config.witholding_tax))
      : String(DEFAULT_COMMISSION_RATES.witholding_tax)
  )
  const [vatMode, setVatMode] = useState<VatOption>(
    config?.vatOptions ?? DEFAULT_COMMISSION_RATES.vatOptions
  )
  const [vatFactorInput, setVatFactorInput] = useState(
    config && Number(config.gross_vat) > 0
      ? String(Number(config.gross_vat))
      : '1.12'
  )
  const [savingTax, setSavingTax] = useState(false)
  const [taxTouched, setTaxTouched] = useState(false)

  // 3. Commission split state (shared with the sample distribution)
  const activeBaseRate = useMemo(() => {
    const parsed = parseDecimal(config?.base_commission)
    return parsed !== null ? parsed : 20
  }, [config?.base_commission])

  const [agentRate, setAgentRate] = useState(() => {
    const pair = resolveSplitPair(config, 'agent_commission', activeBaseRate, activeBaseRate / 2)
    return String(pair.recipient)
  })
  const [agentAdminRate, setAgentAdminRate] = useState(() => {
    const pair = resolveSplitPair(config, 'agent_commission', activeBaseRate, activeBaseRate / 2)
    return String(pair.admin)
  })
  const [agentOverrider, setAgentOverrider] = useState(() =>
    String(numOrDefault(config?.agent_overrider_commission, 7))
  )
  const [agentAdminOverrider, setAgentAdminOverrider] = useState(() =>
    String(numOrDefault(config?.agent_admin_overrider_commission, 7))
  )

  const [referralRate, setReferralRate] = useState(() => {
    const pair = resolveSplitPair(
      config,
      'referral_commission',
      activeBaseRate,
      Math.min(activeBaseRate, activeBaseRate * 0.25)
    )
    return String(pair.recipient)
  })
  const [referralAdminRate, setReferralAdminRate] = useState(() => {
    const pair = resolveSplitPair(
      config,
      'referral_commission',
      activeBaseRate,
      Math.min(activeBaseRate, activeBaseRate * 0.25)
    )
    return String(pair.admin)
  })
  const [referralOverrider, setReferralOverrider] = useState(() =>
    String(numOrDefault(config?.referral_overrider_commission, 5))
  )
  const [referralAdminOverrider, setReferralAdminOverrider] = useState(() =>
    String(numOrDefault(config?.referral_admin_overrider_commission, 5))
  )
  const [savingSplit, setSavingSplit] = useState(false)

  const splitFieldRefs = useRef<Record<SplitFieldKey, RefObject<HTMLInputElement | null>>>({
    agentCommission: useRef<HTMLInputElement>(null),
    agentOverrider: useRef<HTMLInputElement>(null),
    agentAdmin: useRef<HTMLInputElement>(null),
    agentAdminOverrider: useRef<HTMLInputElement>(null),
    referralCommission: useRef<HTMLInputElement>(null),
    referralOverrider: useRef<HTMLInputElement>(null),
    referralAdmin: useRef<HTMLInputElement>(null),
    referralAdminOverrider: useRef<HTMLInputElement>(null),
  })

  // 4. Sample distribution state (client-side only)
  const [samplePremium, setSamplePremium] = useState('100')

  // Sync form state when server config updates (e.g. after Save split/rate/taxation)
  useEffect(() => {
    setRateInput(
      config?.base_commission ? String(Number(config.base_commission)) : ''
    )
    setVatInput(
      config ? String(Number(config.vat)) : String(DEFAULT_COMMISSION_RATES.vat)
    )
    setWhtInput(
      config
        ? String(Number(config.witholding_tax))
        : String(DEFAULT_COMMISSION_RATES.witholding_tax)
    )
    setVatMode(config?.vatOptions ?? DEFAULT_COMMISSION_RATES.vatOptions)
    setVatFactorInput(
      config && Number(config.gross_vat) > 0
        ? String(Number(config.gross_vat))
        : '1.12'
    )
    setTaxTouched(false)

    const base = parseDecimal(config?.base_commission) ?? 20
    const agentPair = resolveSplitPair(
      config,
      'agent_commission',
      base,
      base / 2
    )
    setAgentRate(String(agentPair.recipient))
    setAgentAdminRate(String(agentPair.admin))
    setAgentOverrider(String(numOrDefault(config?.agent_overrider_commission, 7)))
    setAgentAdminOverrider(
      String(numOrDefault(config?.agent_admin_overrider_commission, 7))
    )
    const referralPair = resolveSplitPair(
      config,
      'referral_commission',
      base,
      Math.min(base, base * 0.25)
    )
    setReferralRate(String(referralPair.recipient))
    setReferralAdminRate(String(referralPair.admin))
    setReferralOverrider(
      String(numOrDefault(config?.referral_overrider_commission, 5))
    )
    setReferralAdminOverrider(
      String(numOrDefault(config?.referral_admin_overrider_commission, 5))
    )
  }, [config])

  // Cap recipient rates & recalculate admin rates when base rate changes
  useEffect(() => {
    const curAgent = parseDecimal(agentRate) ?? 0
    const nextAgent = Math.min(curAgent, activeBaseRate)
    setAgentRate(String(roundHalfAwayFromZero(nextAgent)))
    setAgentAdminRate(String(rebalanceCounterpart(activeBaseRate, nextAgent)))

    const curRef = parseDecimal(referralRate) ?? 0
    const nextRef = Math.min(curRef, activeBaseRate)
    setReferralRate(String(roundHalfAwayFromZero(nextRef)))
    setReferralAdminRate(String(rebalanceCounterpart(activeBaseRate, nextRef)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBaseRate])

  /**
   * Persist the on-screen split with every commission save so a legacy
   * inconsistent pair is not copied forward. Recipient rates are kept where
   * they fit within the base and capped otherwise; admin rates are derived.
   */
  function balancedSplitOverrides(base: number) {
    const agentRecipient = Math.min(
      Math.max(parseDecimal(agentRate) ?? base / 2, 0),
      base
    )
    const referralRecipient = Math.min(
      Math.max(parseDecimal(referralRate) ?? Math.min(base, base * 0.25), 0),
      base
    )
    const overrider = (raw: string, fallback: number) =>
      Math.max(parseDecimal(raw) ?? fallback, 0)
    return {
      agent_commission: roundHalfAwayFromZero(agentRecipient),
      agent_overrider_commission: overrider(agentOverrider, 7),
      agent_admin_commission: roundHalfAwayFromZero(base - agentRecipient),
      agent_admin_overrider_commission: overrider(agentAdminOverrider, 7),
      referral_commission: roundHalfAwayFromZero(referralRecipient),
      referral_overrider_commission: overrider(referralOverrider, 5),
      referral_admin_commission: roundHalfAwayFromZero(base - referralRecipient),
      referral_admin_overrider_commission: overrider(referralAdminOverrider, 5),
    }
  }

  async function invalidateProduct() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-product', String(product.id)] }),
      queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
    ])
  }

  async function handleSaveRate(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = rateInput.trim()

    if (!trimmed) {
      if (!config) {
        setRateEditing(false)
        setRateError(null)
        return
      }
      setSavingRate(true)
      try {
        const res = await authFetch(
          `/api/admin/commission-configurations/${config.id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'inactive' }),
          }
        )
        const json = await res.json().catch(() => null)
        if (!res.ok || json?.success === false) {
          throw new Error(json?.message ?? 'Failed to clear commission rate')
        }
        toast.success('Commission rate cleared')
        setRateEditing(false)
        setRateError(null)
        await invalidateProduct()
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Failed to clear commission rate'
        )
      } finally {
        setSavingRate(false)
      }
      return
    }

    const err = validatePercentage(trimmed, 'Commission rate')
    if (err) {
      setRateError(err)
      return
    }
    setRateError(null)

    const nextBase = Number(trimmed)
    const payload = {
      product_id: Number(product.id),
      effectivity_date: todayDateString(),
      status: 'active',
      ...buildRatesPayload(config, {
        base_commission: nextBase,
        ...balancedSplitOverrides(nextBase),
      }),
    }

    setSavingRate(true)
    try {
      const res = await authFetch('/api/admin/commission-configurations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message ?? 'Failed to save commission rate')
      }
      toast.success('Commission rate updated')
      setRateEditing(false)
      await invalidateProduct()
    } catch (e2) {
      toast.error(
        e2 instanceof Error ? e2.message : 'Failed to save commission rate'
      )
    } finally {
      setSavingRate(false)
    }
  }

  const vatError = vatMode === 'VOID' ? null : validatePercentage(vatInput, 'VAT')
  const whtError = validatePercentage(whtInput, 'Withholding tax')
  const factorError =
    vatMode === 'WITH_GROSS_VAT' ? validateVatFactor(vatFactorInput) : null

  async function handleSaveTaxation(e: React.FormEvent) {
    e.preventDefault()
    setTaxTouched(true)
    if (vatError || whtError || factorError) {
      toast.error(vatError ?? whtError ?? factorError ?? 'Fix validation errors')
      return
    }
    if (!config) {
      toast.error('Set a base commission rate first before saving taxation.')
      return
    }

    const vatVal =
      vatMode === 'VOID' ? numOrDefault(config.vat, 12) : Number(vatInput.trim())
    const whtVal = Number(whtInput.trim())
    const factorVal =
      vatMode === 'WITH_GROSS_VAT' ? Number(vatFactorInput.trim()) : 0

    const payload = {
      product_id: Number(product.id),
      effectivity_date: todayDateString(),
      status: 'active',
      ...buildRatesPayload(config, {
        vat: vatVal,
        witholding_tax: whtVal,
        gross_vat: factorVal,
        vatOptions: vatMode,
        ...balancedSplitOverrides(activeBaseRate),
      }),
    }

    setSavingTax(true)
    try {
      const res = await authFetch('/api/admin/commission-configurations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message ?? 'Failed to save taxation settings')
      }
      toast.success('Taxation settings saved')
      await invalidateProduct()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to save taxation settings'
      )
    } finally {
      setSavingTax(false)
    }
  }

  // Commission split validations
  const splitValues: Record<SplitFieldKey, string> = {
    agentCommission: agentRate,
    agentOverrider: agentOverrider,
    agentAdmin: agentAdminRate,
    agentAdminOverrider: agentAdminOverrider,
    referralCommission: referralRate,
    referralOverrider: referralOverrider,
    referralAdmin: referralAdminRate,
    referralAdminOverrider: referralAdminOverrider,
  }

  const splitErrors: Record<SplitFieldKey, string | null> = {
    agentCommission: validatePercentage(agentRate, 'Agent commission'),
    agentOverrider: validatePercentage(agentOverrider, 'Agent overrider'),
    agentAdmin: validatePercentage(agentAdminRate, 'Admin commission'),
    agentAdminOverrider: validatePercentage(
      agentAdminOverrider,
      'Admin overrider'
    ),
    referralCommission: validatePercentage(referralRate, 'Referral commission'),
    referralOverrider: validatePercentage(referralOverrider, 'Overrider'),
    referralAdmin: validatePercentage(referralAdminRate, 'Admin commission'),
    referralAdminOverrider: validatePercentage(
      referralAdminOverrider,
      'Admin overrider'
    ),
  }

  // Each pair of commission rates must add up to the base rate.
  function sumError(recipient: string, admin: string, label: string): string | null {
    const r = parseDecimal(recipient)
    const a = parseDecimal(admin)
    if (r === null || a === null) return null
    if (Math.abs(r + a - activeBaseRate) > 0.005) {
      return `${label} commission rates must add up to the base rate (${formatPercentDisplay(activeBaseRate)}).`
    }
    return null
  }

  const agentSumError = sumError(agentRate, agentAdminRate, 'Agent and admin')
  const referralSumError = sumError(referralRate, referralAdminRate, 'Referral and admin')
  if (agentSumError && !splitErrors.agentAdmin) splitErrors.agentAdmin = agentSumError
  if (referralSumError && !splitErrors.referralAdmin) {
    splitErrors.referralAdmin = referralSumError
  }

  async function handleSaveSplit(e: React.FormEvent) {
    e.preventDefault()

    // Keep entered values; focus the first invalid input.
    const firstInvalid = SPLIT_FIELD_KEYS.find((key) => splitErrors[key])
    if (firstInvalid) {
      splitFieldRefs.current[firstInvalid].current?.focus()
      toast.error(splitErrors[firstInvalid] ?? 'Fix the split fields first.')
      return
    }

    if (!config) {
      toast.error('Set a base commission rate first before saving the split.')
      return
    }

    const payload = {
      product_id: Number(product.id),
      effectivity_date: todayDateString(),
      status: 'active',
      ...buildRatesPayload(config, {
        agent_commission: Number(agentRate.trim()),
        agent_overrider_commission: Number(agentOverrider.trim()),
        agent_admin_commission: Number(agentAdminRate.trim()),
        agent_admin_overrider_commission: Number(agentAdminOverrider.trim()),
        referral_commission: Number(referralRate.trim()),
        referral_overrider_commission: Number(referralOverrider.trim()),
        referral_admin_commission: Number(referralAdminRate.trim()),
        referral_admin_overrider_commission: Number(
          referralAdminOverrider.trim()
        ),
      }),
    }

    setSavingSplit(true)
    try {
      const res = await authFetch('/api/admin/commission-configurations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message ?? 'Failed to save commission split')
      }
      toast.success('Commission split saved')
      await invalidateProduct()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to save commission split'
      )
    } finally {
      setSavingSplit(false)
    }
  }

  // Sample distribution validation
  const premiumError = validateNonNegativeAmount(samplePremium, 'Net premium')

  const taxValid = !vatError && !whtError && !factorError
  const splitValid = SPLIT_FIELD_KEYS.every((key) => !splitErrors[key])
  const agentValid = !premiumError && taxValid && splitValid
  const referralValid = agentValid

  const parsedVat = vatMode === 'VOID' ? 0 : (parseDecimal(vatInput) ?? 0)
  const parsedWht = parseDecimal(whtInput) ?? 0
  const parsedFactor = parseDecimal(vatFactorInput) ?? 1.12
  const parsedPremium = parseDecimal(samplePremium) ?? 0

  const agentEstimate = agentValid
    ? calculateDistribution({
        netPremium: parsedPremium,
        baseRate: activeBaseRate,
        recipientRate: parseDecimal(agentRate) ?? 0,
        recipientOverriderRate: parseDecimal(agentOverrider) ?? 0,
        adminRate: parseDecimal(agentAdminRate) ?? 0,
        adminOverriderRate: parseDecimal(agentAdminOverrider) ?? 0,
        vatRate: parsedVat,
        withholdingRate: parsedWht,
        vatMode,
        vatFactor: parsedFactor,
      })
    : null

  const referralEstimate = referralValid
    ? calculateDistribution({
        netPremium: parsedPremium,
        baseRate: activeBaseRate,
        recipientRate: parseDecimal(referralRate) ?? 0,
        recipientOverriderRate: parseDecimal(referralOverrider) ?? 0,
        adminRate: parseDecimal(referralAdminRate) ?? 0,
        adminOverriderRate: parseDecimal(referralAdminOverrider) ?? 0,
        vatRate: parsedVat,
        withholdingRate: parsedWht,
        vatMode,
        vatFactor: parsedFactor,
      })
    : null

  // Live taxation values for the help drawer's worked examples.
  const helpValues: HelpValues = {
    vatRate: parseDecimal(vatInput) ?? 12,
    whtRate: parseDecimal(whtInput) ?? 15,
    vatFactor: parsedFactor > 0 ? parsedFactor : 1.12,
  }

  const treatmentMeta = VAT_TREATMENT_META[vatMode]

  return (
    <>
      <section
        id="product-commission-settings"
        aria-labelledby="commission-calculator-title"
        className="rounded-lg border border-[var(--border)] bg-white dark:bg-[var(--card)]"
      >
        <div className="flex min-h-[76px] items-center justify-between gap-4 border-b border-[var(--border)] px-5 py-4 sm:px-7">
          <h2
            id="commission-calculator-title"
            className="text-xl font-semibold leading-6 text-[#006838] dark:text-[#d0e3c8]"
          >
            Commission
          </h2>
        </div>

        <div className="flex flex-col gap-7 p-5 sm:p-7">
          {/* 1. Commission rate */}
          <section className="agent-dashboard__panel p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-[var(--text-main)]">
                  Commission rate
                </h3>
                {!rateEditing && (
                  <ActionIcon
                    label="Edit commission settings"
                    hint="Edit commission rate"
                    onClick={() => {
                      setRateInput(
                        config?.base_commission
                          ? String(Number(config.base_commission))
                          : ''
                      )
                      setRateError(null)
                      setRateEditing(true)
                    }}
                  >
                    <Pencil aria-hidden="true" />
                  </ActionIcon>
                )}
              </div>
              <span className="text-lg font-semibold tabular-nums text-[var(--text-main)]">
                {formatPercentDisplay(config?.base_commission)}
              </span>
            </div>

            {rateEditing && (
              <form
                id="product-commission-editor"
                onSubmit={handleSaveRate}
                className="mt-4 max-w-md space-y-3 border-t border-[var(--border)] pt-4"
              >
                <div>
                  <label
                    htmlFor="commission-rate"
                    className="text-sm font-semibold text-[var(--text-main)]"
                  >
                    Commission rate (%)
                  </label>
                  <input
                    id="commission-rate"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    aria-invalid={!!rateError}
                    className={fieldCls}
                    value={rateInput}
                    onChange={(e) => {
                      setRateInput(e.target.value)
                      setRateError(null)
                    }}
                  />
                  {rateError ? (
                    <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                      {rateError}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-sm text-[var(--text-sub)]">
                      Enter a percentage from 0 to 100, or leave it blank to clear the rate.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRateEditing(false)
                      setRateError(null)
                    }}
                    disabled={savingRate}
                    className={btnSecondaryCls}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRate}
                    className={btnPrimaryCls}
                  >
                    {savingRate ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* 2. Taxation */}
          <section
            aria-labelledby="calculator-tax-settings"
            className="agent-dashboard__panel space-y-5 p-5 sm:p-6"
          >
            <h3
              id="calculator-tax-settings"
              className="text-lg font-semibold text-[var(--text-main)]"
            >
              Taxation
            </h3>

            <form onSubmit={handleSaveTaxation} className="space-y-5">
              <div className="grid max-w-xl gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="calculator-vat-rate"
                      className="text-sm font-semibold text-[var(--text-main)]"
                    >
                      Value-added tax (VAT) (%)
                    </label>
                    <InfoButton
                      label="About Value-added tax (VAT)"
                      onClick={() => setHelpTopic('field:vat')}
                    />
                  </div>
                  <input
                    id="calculator-vat-rate"
                    type="text"
                    inputMode="decimal"
                    disabled={vatMode === 'VOID'}
                    aria-invalid={vatMode !== 'VOID' && !!vatError}
                    className={cn(fieldCls, 'disabled:opacity-50')}
                    value={vatInput}
                    onChange={(e) => {
                      setVatInput(e.target.value)
                      setTaxTouched(true)
                    }}
                  />
                  {(taxTouched || vatInput !== '') && vatError && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                      {vatError}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="calculator-withholding-rate"
                      className="text-sm font-semibold text-[var(--text-main)]"
                    >
                      Withholding tax (WHT) (%)
                    </label>
                    <InfoButton
                      label="About Withholding tax (WHT)"
                      onClick={() => setHelpTopic('field:withholding')}
                    />
                  </div>
                  <input
                    id="calculator-withholding-rate"
                    type="text"
                    inputMode="decimal"
                    aria-invalid={!!whtError}
                    className={fieldCls}
                    value={whtInput}
                    onChange={(e) => {
                      setWhtInput(e.target.value)
                      setTaxTouched(true)
                    }}
                  />
                  {(taxTouched || whtInput !== '') && whtError && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                      {whtError}
                    </p>
                  )}
                </div>
              </div>

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-[var(--text-main)]">
                  VAT treatment
                </legend>
                <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:gap-6">
                  {VAT_MODES.map((mode) => (
                    <label
                      key={mode}
                      className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--text-main)]"
                    >
                      <input
                        type="radio"
                        name="calculator-vat-mode"
                        value={mode}
                        checked={vatMode === mode}
                        onChange={() => setVatMode(mode)}
                        className="size-4 accent-[#006838]"
                      />
                      {VAT_TREATMENT_META[mode].label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {vatMode === 'WITH_GROSS_VAT' && (
                <div className="max-w-xs">
                  <label
                    htmlFor="calculator-vat-factor"
                    className="text-sm font-semibold text-[var(--text-main)]"
                  >
                    VAT factor (×)
                  </label>
                  <input
                    id="calculator-vat-factor"
                    type="text"
                    inputMode="decimal"
                    aria-invalid={!!factorError}
                    className={fieldCls}
                    value={vatFactorInput}
                    onChange={(e) => {
                      setVatFactorInput(e.target.value)
                      setTaxTouched(true)
                    }}
                  />
                  {factorError && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                      {factorError}
                    </p>
                  )}
                </div>
              )}

              <div
                aria-live="polite"
                className="rounded-md border border-[var(--border)] bg-[var(--subtle)] px-4 py-3"
              >
                <h4 className="text-sm font-semibold text-[var(--text-main)]">
                  {treatmentMeta.label}
                </h4>
                <p className="mt-1 text-sm text-[var(--text-sub)]">
                  {treatmentMeta.summary}
                </p>
                <button
                  type="button"
                  onClick={() => setHelpTopic(`vat:${vatMode}`)}
                  aria-haspopup="dialog"
                  aria-controls="commission-calculator-help"
                  className="mt-2 text-sm font-semibold text-[#006838] hover:underline dark:text-[#d0e3c8]"
                >
                  Read more…
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={savingTax}
                  className={btnPrimaryCls}
                >
                  {savingTax ? 'Saving…' : 'Save taxation'}
                </button>
              </div>
            </form>
          </section>

          {/* 3. Commission split */}
          <section
            aria-labelledby="calculator-split"
            className="agent-dashboard__panel space-y-5 p-5 sm:p-6"
          >
            <div>
              <h3
                id="calculator-split"
                className="text-lg font-semibold text-[var(--text-main)]"
              >
                Commission split
              </h3>
              <p className="mt-1 text-sm text-[var(--text-sub)]">
                Each pair of commission rates adds up to the base rate of{' '}
                {formatPercentDisplay(activeBaseRate)}. Editing a commission
                rate updates its counterpart. Each overrider applies to its own
                corresponding gross commission.
              </p>
            </div>

            <form onSubmit={handleSaveSplit} className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                <SplitGroup
                  title="Agent-based"
                  helper="The agent and admin commission rates add up to the base rate."
                  idPrefix="agent"
                  commission={agentRate}
                  overrider={agentOverrider}
                  adminCommission={agentAdminRate}
                  adminOverrider={agentAdminOverrider}
                  recipientLabel="Commission (%)"
                  overriderHelper="% of the agent's commission"
                  adminOverriderHelper="% of the admin's commission"
                  refs={{
                    commission: splitFieldRefs.current.agentCommission,
                    overrider: splitFieldRefs.current.agentOverrider,
                    adminCommission: splitFieldRefs.current.agentAdmin,
                    adminOverrider: splitFieldRefs.current.agentAdminOverrider,
                  }}
                  errors={{
                    commission: splitErrors.agentCommission,
                    overrider: splitErrors.agentOverrider,
                    adminCommission: splitErrors.agentAdmin,
                    adminOverrider: splitErrors.agentAdminOverrider,
                  }}
                  onCommissionChange={(val) => {
                    setAgentRate(val)
                    const parsed = parseDecimal(val)
                    if (parsed !== null && parsed >= 0 && parsed <= activeBaseRate) {
                      setAgentAdminRate(
                        String(rebalanceCounterpart(activeBaseRate, parsed))
                      )
                    }
                  }}
                  onAdminCommissionChange={(val) => {
                    setAgentAdminRate(val)
                    const parsed = parseDecimal(val)
                    if (parsed !== null && parsed >= 0 && parsed <= activeBaseRate) {
                      setAgentRate(
                        String(rebalanceCounterpart(activeBaseRate, parsed))
                      )
                    }
                  }}
                  onOverriderChange={setAgentOverrider}
                  onAdminOverriderChange={setAgentAdminOverrider}
                />

                <SplitGroup
                  title="Referral-based"
                  helper="The referral and admin commission rates add up to the base rate."
                  idPrefix="referral"
                  commission={referralRate}
                  overrider={referralOverrider}
                  adminCommission={referralAdminRate}
                  adminOverrider={referralAdminOverrider}
                  recipientLabel="Commission (%)"
                  overriderHelper="% of the referral's commission"
                  adminOverriderHelper="% of the admin's commission"
                  refs={{
                    commission: splitFieldRefs.current.referralCommission,
                    overrider: splitFieldRefs.current.referralOverrider,
                    adminCommission: splitFieldRefs.current.referralAdmin,
                    adminOverrider: splitFieldRefs.current.referralAdminOverrider,
                  }}
                  errors={{
                    commission: splitErrors.referralCommission,
                    overrider: splitErrors.referralOverrider,
                    adminCommission: splitErrors.referralAdmin,
                    adminOverrider: splitErrors.referralAdminOverrider,
                  }}
                  onCommissionChange={(val) => {
                    setReferralRate(val)
                    const parsed = parseDecimal(val)
                    if (parsed !== null && parsed >= 0 && parsed <= activeBaseRate) {
                      setReferralAdminRate(
                        String(rebalanceCounterpart(activeBaseRate, parsed))
                      )
                    }
                  }}
                  onAdminCommissionChange={(val) => {
                    setReferralAdminRate(val)
                    const parsed = parseDecimal(val)
                    if (parsed !== null && parsed >= 0 && parsed <= activeBaseRate) {
                      setReferralRate(
                        String(rebalanceCounterpart(activeBaseRate, parsed))
                      )
                    }
                  }}
                  onOverriderChange={setReferralOverrider}
                  onAdminOverriderChange={setReferralAdminOverrider}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={savingSplit}
                  className={btnPrimaryCls}
                >
                  {savingSplit ? 'Saving…' : 'Save split'}
                </button>
              </div>
            </form>
          </section>

          {/* 4. Sample distribution */}
          <section
            aria-labelledby="calculator-sample-distribution"
            className="agent-dashboard__panel flex flex-col gap-5 p-5 sm:gap-6 sm:p-6"
          >
            <div>
              <h3
                id="calculator-sample-distribution"
                className="text-lg font-semibold text-[var(--text-main)]"
              >
                Sample distribution
              </h3>
              <p className="mt-1 text-sm text-[var(--text-sub)]">
                Enter a sample premium to estimate agent and referral earnings
                after taxes using the split and taxation above.
              </p>
            </div>

            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="calculator-premium"
                    className="text-sm font-semibold text-[var(--text-main)]"
                  >
                    Net premium (₱)
                  </label>
                  <InfoButton
                    label="About Net premium"
                    onClick={() => setHelpTopic('field:premium')}
                  />
                </div>
                <input
                  id="calculator-premium"
                  type="text"
                  inputMode="decimal"
                  aria-invalid={!!premiumError}
                  className={fieldCls}
                  value={samplePremium}
                  onChange={(e) => setSamplePremium(e.target.value)}
                />
                {premiumError && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                    {premiumError}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="calculator-base-rate"
                    className="text-sm font-semibold text-[var(--text-main)]"
                  >
                    Base commission (%)
                  </label>
                  <InfoButton
                    label="About Base commission"
                    onClick={() => setHelpTopic('field:base')}
                  />
                </div>
                <input
                  id="calculator-base-rate"
                  type="text"
                  disabled
                  className={cn(fieldCls, 'disabled:opacity-60')}
                  value={String(activeBaseRate)}
                />
              </div>
            </div>

            <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
              {/* Agent-based */}
              <DistributionCard
                title="Agent-based"
                helper="The agent and admin commission rates add up to the base rate."
                baseRate={activeBaseRate}
                recipientRate={agentRate}
                overriderRate={agentOverrider}
                adminRate={agentAdminRate}
                adminOverriderRate={agentAdminOverrider}
                estimate={agentEstimate}
                vatMode={vatMode}
                vatRate={parsedVat}
                whtRate={parsedWht}
              />

              {/* Referral-based */}
              <DistributionCard
                title="Referral-based"
                helper="The referral and admin commission rates add up to the base rate."
                baseRate={activeBaseRate}
                recipientRate={referralRate}
                overriderRate={referralOverrider}
                adminRate={referralAdminRate}
                adminOverriderRate={referralAdminOverrider}
                estimate={referralEstimate}
                vatMode={vatMode}
                vatRate={parsedVat}
                whtRate={parsedWht}
              />
            </div>
          </section>
        </div>
      </section>

      <CommissionHelpDrawer
        topic={helpTopic}
        values={helpValues}
        onClose={() => setHelpTopic(null)}
      />
    </>
  )
}

function SplitGroup({
  title,
  helper,
  idPrefix,
  commission,
  overrider,
  adminCommission,
  adminOverrider,
  recipientLabel,
  overriderHelper,
  adminOverriderHelper,
  refs,
  errors,
  onCommissionChange,
  onAdminCommissionChange,
  onOverriderChange,
  onAdminOverriderChange,
}: {
  title: string
  helper: string
  idPrefix: string
  commission: string
  overrider: string
  adminCommission: string
  adminOverrider: string
  recipientLabel: string
  overriderHelper: string
  adminOverriderHelper: string
  refs: {
    commission: RefObject<HTMLInputElement | null>
    overrider: RefObject<HTMLInputElement | null>
    adminCommission: RefObject<HTMLInputElement | null>
    adminOverrider: RefObject<HTMLInputElement | null>
  }
  errors: {
    commission: string | null
    overrider: string | null
    adminCommission: string | null
    adminOverrider: string | null
  }
  onCommissionChange: (val: string) => void
  onAdminCommissionChange: (val: string) => void
  onOverriderChange: (val: string) => void
  onAdminOverriderChange: (val: string) => void
}) {
  return (
    <fieldset className="min-w-0 space-y-4 rounded-lg border border-[var(--border)] bg-[var(--subtle)] p-4 sm:p-5">
      <div>
        <legend className="text-base font-semibold text-[var(--text-main)]">
          {title}
        </legend>
        <p className="text-sm text-[var(--text-sub)]">{helper}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`calculator-split-${idPrefix}-commission`}
            className="text-sm font-semibold text-[var(--text-main)]"
          >
            {recipientLabel}
          </label>
          <input
            id={`calculator-split-${idPrefix}-commission`}
            ref={refs.commission}
            type="text"
            inputMode="decimal"
            aria-invalid={!!errors.commission}
            className={fieldCls}
            value={commission}
            onChange={(e) => onCommissionChange(e.target.value)}
          />
          {errors.commission && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              {errors.commission}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`calculator-split-${idPrefix}-overrider`}
            className="text-sm font-semibold text-[var(--text-main)]"
          >
            Overrider (%)
          </label>
          <input
            id={`calculator-split-${idPrefix}-overrider`}
            ref={refs.overrider}
            type="text"
            inputMode="decimal"
            aria-invalid={!!errors.overrider}
            className={fieldCls}
            value={overrider}
            onChange={(e) => onOverriderChange(e.target.value)}
          />
          <p className="mt-1 text-xs text-[var(--text-sub)]">{overriderHelper}</p>
          {errors.overrider && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              {errors.overrider}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`calculator-split-${idPrefix}-admin-commission`}
            className="text-sm font-semibold text-[var(--text-main)]"
          >
            Admin commission (%)
          </label>
          <input
            id={`calculator-split-${idPrefix}-admin-commission`}
            ref={refs.adminCommission}
            type="text"
            inputMode="decimal"
            aria-invalid={!!errors.adminCommission}
            className={fieldCls}
            value={adminCommission}
            onChange={(e) => onAdminCommissionChange(e.target.value)}
          />
          {errors.adminCommission && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              {errors.adminCommission}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`calculator-split-${idPrefix}-admin-overrider`}
            className="text-sm font-semibold text-[var(--text-main)]"
          >
            Admin overrider (%)
          </label>
          <input
            id={`calculator-split-${idPrefix}-admin-overrider`}
            ref={refs.adminOverrider}
            type="text"
            inputMode="decimal"
            aria-invalid={!!errors.adminOverrider}
            className={fieldCls}
            value={adminOverrider}
            onChange={(e) => onAdminOverriderChange(e.target.value)}
          />
          <p className="mt-1 text-xs text-[var(--text-sub)]">
            {adminOverriderHelper}
          </p>
          {errors.adminOverrider && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
              {errors.adminOverrider}
            </p>
          )}
        </div>
      </div>
    </fieldset>
  )
}

function DistributionCard({
  title,
  helper,
  baseRate,
  recipientRate,
  overriderRate,
  adminRate,
  adminOverriderRate,
  estimate,
  vatMode,
  vatRate,
  whtRate,
}: {
  title: string
  helper: string
  baseRate: number
  recipientRate: string
  overriderRate: string
  adminRate: string
  adminOverriderRate: string
  estimate: ReturnType<typeof calculateDistribution> | null
  vatMode: VatOption
  vatRate: number
  whtRate: number
}) {
  return (
    <section className="min-w-0 space-y-4 rounded-lg border border-[var(--border)] bg-[var(--subtle)] p-4 sm:p-5">
      <h4 className="text-base font-semibold text-[var(--text-main)]">{title}</h4>
      <p className="text-sm text-[var(--text-sub)]">{helper}</p>

      <div className="border-t border-[var(--border)] pt-4">
        <h5 className="text-sm font-semibold text-[var(--text-main)]">Estimate</h5>
        {!estimate ? (
          <p className="mt-2 text-sm text-[var(--text-sub)]">
            Fix invalid inputs above to view the estimated breakdown.
          </p>
        ) : (
          <dl className="mt-3 space-y-2.5 text-sm tabular-nums sm:text-base">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[var(--text-sub)]">
                Base commission ({baseRate}%)
              </dt>
              <dd className="font-medium text-[var(--text-main)]">
                {formatPhp(estimate.baseCommission)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[var(--text-sub)]">
                Commission ({recipientRate}%)
              </dt>
              <dd className="font-medium text-[var(--text-main)]">
                {formatPhp(estimate.recipientCommission)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 ps-3">
              <dt className="text-[var(--text-sub)]">
                Overrider ({overriderRate}%)
              </dt>
              <dd className="font-medium text-[var(--text-main)]">
                {formatPhp(estimate.recipientOverrider)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[var(--text-sub)]">
                Admin commission ({adminRate}%)
              </dt>
              <dd className="font-medium text-[var(--text-main)]">
                {formatPhp(estimate.adminCommission)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 ps-3">
              <dt className="text-[var(--text-sub)]">
                Admin overrider ({adminOverriderRate}%)
              </dt>
              <dd className="font-medium text-[var(--text-main)]">
                {formatPhp(estimate.adminOverrider)}
              </dd>
            </div>

            <div className="border-t border-[var(--border)] pt-2.5">
              {vatMode === 'VOID' ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[var(--text-sub)]">VAT not applied</dt>
                  <dd className="font-medium text-[var(--text-sub)]">₱0.00</dd>
                </div>
              ) : vatMode === 'WITH_GROSS_VAT' ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[var(--text-sub)]">
                    VAT portion ({vatRate}%)
                  </dt>
                  <dd className="font-medium text-[var(--text-main)]">
                    {formatPhp(estimate.vatAmount)}
                  </dd>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[var(--text-sub)]">VAT ({vatRate}%)</dt>
                  <dd
                    className={cn(
                      'font-medium',
                      vatMode === 'DEDUCT'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-[#006838] dark:text-[#d0e3c8]'
                    )}
                  >
                    {vatMode === 'DEDUCT'
                      ? `-${formatPhp(estimate.vatAmount)}`
                      : `+${formatPhp(estimate.vatAmount)}`}
                  </dd>
                </div>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-4">
                <dt className="text-[var(--text-sub)]">
                  Withholding tax ({whtRate}%)
                </dt>
                <dd className="font-medium text-red-700 dark:text-red-400">
                  -{formatPhp(estimate.withholdingAmount)}
                </dd>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-3">
              <dt className="font-semibold text-[var(--text-main)]">
                Net commission
              </dt>
              <dd className="text-xl font-semibold text-[#006838] dark:text-[#d0e3c8]">
                {formatPhp(estimate.netCommission)}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  )
}
