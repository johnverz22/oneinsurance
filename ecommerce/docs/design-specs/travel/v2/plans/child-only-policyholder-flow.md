# Plan: Child-Only Travel — Policy Holder (Separate from Traveller)

**Status:** Ready for implementation  
**Branch target:** feature/child-only-policyholder  
**Depends on:** `policyholder` field shipped in IGW PR #69 (on stage at `8d5cfeb`); OI PR #96 merged at `68df638`.

---

**Implementation notes (24 Dec 2026)** — these override the sections below:

- **One policy holder per quote, for every party type** (replaces §3, §7.1, §7.6). Individual ×2+ is a single full-quote request answered with `quotes[]`, not one call per child, and the request carries one `policyholder`. Confirm with backend that it applies to every member quote.
- **ID images do not reach the backend yet** (affects §7.3, Q2). The BFF `full-quote` route skips file fields, for adult travellers too.
- **`policyholder` is not in `api_docs_latest/full-quote-fe.md`.** Field names follow this plan.
- The adult-only rule was also removed from the search form birth date limit and the lead picker.

## 1. Goal

Allow a travel insurance quote where **every traveller is a child** (age 1–17 on departure date, per `deriveAgeGroup` / `isInsurableMalayan`). Infants under 1 remain uninsurable — the existing `age < 1` uninsurable guard stays untouched.

When all travellers are children, a separate **policy holder** (an adult) must be collected and sent to IGW as the top-level `policyholder` field (not in `travellers[]`). The policy holder has their own full KYC form but does **not** travel and is **not** insured.

This is a targeted addition to the existing flow. Any trip that contains **at least one adult traveller** continues through the current path unchanged.

---

## 2. Trigger Condition

A boolean derived value:

```ts
// Pure function — place in src/utils/travel/travellers.ts
export function isChildOnlyTrip(
  travellers: readonly TravellerEntry[],
  departureIso: string
): boolean {
  if (travellers.length === 0) return false
  return travellers.every(
    (t) => deriveAgeGroup(t.dateOfBirth, departureIso) === 'child'
  )
}
```

Use this everywhere a decision branches on "all children vs mixed/adult".

---

## 3. Policy Holder Count Rules

| Party type | # of policy holders required |
|---|---|
| `individual` — 1 child | 1 (sole holder for that child) |
| `individual` — N children (quote group) | 1 per child (each child gets their own holder) |
| `family` | 1 (one holder for all travellers) |
| `group` | 1 (one holder for all travellers) |

**Key distinction:** `individual` party type with multiple children creates **multiple separate proposals** (a quote group — one IGW full-quote per child). Each proposal needs its own `policyholder`. Family and group are single proposals; one holder covers all.

---

## 4. Data Model Changes

### 4.1 New `PolicyHolderFormData` type
**File:** `src/types/travel-insurance/travel-insurance-request.ts`

```ts
export const policyHolderSchema = z.object({
  firstName:       z.string().min(1, 'First name is required'),
  middleName:      z.string().nullable().optional(),
  lastName:        z.string().min(1, 'Last name is required'),
  suffix:          SuffixEnum.optional(),
  relationship:    z.string().min(1, 'Relationship is required'),
  dateOfBirth:     z.date({ message: 'Date of birth is required' }),
  gender:          z.enum(['M', 'F']),
  idType:          PhilippineIdType,
  idNumber:        z.string().min(1, 'ID number is required'),
  idFrontUploaded: z.boolean(),   // holder uploads their own ID
  idBackUploaded:  z.boolean(),
  email:           z.string().email('Enter a valid email'),
  mobileNumber:    z.string().regex(/^9\d{9}$/, {
    message: 'Mobile number must start with 9 and be 10 digits long',
  }),
  address: z.object({
    city:     z.string().min(1, 'City is required'),
    province: z.string().min(1, 'Province is required'),
    zipCode:  z.string().min(1, 'ZIP code is required'),
    line1:    z.string().min(1).max(40),
    line2:    z.string().max(40).optional(),
  }),
  is_data_sharing_consent: z.boolean().refine((v) => v === true, {
    message: 'Required *',
  }),
})
.superRefine((data, ctx) => {
  const validator = formatValidators[data.idType]
  if (validator) {
    const result = validator.safeParse(data.idNumber)
    if (!result.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['idNumber'],
        message: result.error.issues[0]?.message ?? `Invalid format for ${data.idType}`,
      })
    }
  }
})

export type PolicyHolderFormData = z.infer<typeof policyHolderSchema>
```

No beneficiary, no `selectedAddons`, no `hasBeneficiary` — holders are not insured travellers.

### 4.2 Zustand store
**File:** `src/store/travel-insurance-store.ts`

Add to store state:
```ts
policyHolders: PolicyHolderFormData[]   // index-aligned with travellers for individual, single-element for family/group
```

Add actions:
```ts
updatePolicyHolders: (holders: PolicyHolderFormData[]) => void
resetPolicyHolders: () => void
```

Persist to `sessionStorage` alongside `travelersInfo`. Reset `policyHolders` when `resetAvailForm()` or `resetCoverageOption()` is called — same point where `travelersInfo` resets.

### 4.3 `IgwFullQuoteRequest` extension
**File:** `src/utils/mappers/travel-insurance/full-quote.ts`

```ts
export interface IgwPolicyHolder {
  first_name:   string
  middle_name:  string | null
  last_name:    string
  suffix:       string | null
  date_of_birth: string    // YYYY-MM-DD
  gender:       'male' | 'female'
  id_type:      string
  id_number:    string
  email:        string
  mobile:       string
  address: {
    line1:         string
    line2:         string | null
    city:          string
    province:      string
    city_code:     string
    province_code: string
    postal_code:   string
    country:       string  // always 'PH'
  }
}

export interface IgwFullQuoteRequest {
  client_request_id: string
  agent_code:        string
  insurer_code:      string
  product_code:      string
  plan_code:         string
  travellers:        IgwFullQuoteTravellerPayload[]
  policyholder?:     IgwPolicyHolder | null   // ← NEW; omit when not child-only
  custom_field:      { plan_name: string }
}
```

`IgwPolicyHolder` matches the `policyholder` field IGW PR #69 accepts. It is the same structure as `IgwFullQuoteTraveller` but without `is_principal_applicant`, `selected_addons`, `has_beneficiary`, and `beneficiary`.

### 4.4 Mapper update — `mapToIgwFullQuoteRequest`
**File:** `src/utils/mappers/travel-insurance/full-quote.ts`

Add a `policyHolder?: PolicyHolderFormData | null` to the input context. When present:
- Populate `policyholder` on the request.
- The principal traveller (index 0, `is_principal_applicant: true`) remains a traveller — the holder is separate.
- For `individual` quote groups, `mapToIgwFullQuoteRequest` is called once per child with its corresponding holder passed in.

```ts
export function mapToIgwFullQuoteRequest(
  state: {
    travelDetails: TravelInsuranceFormData
    coverageOption: CoverageOptionFormData
    travelersInfo: TravelersInfoFormData
    policyHolder?: PolicyHolderFormData | null    // ← NEW
  },
  clientRequestId: string,
  agentCode: string
): IgwFullQuoteRequest {
  // ... existing travellers mapping unchanged ...

  const policyholder: IgwPolicyHolder | undefined = state.policyHolder
    ? {
        first_name:    state.policyHolder.firstName,
        middle_name:   state.policyHolder.middleName || null,
        last_name:     state.policyHolder.lastName,
        suffix:        state.policyHolder.suffix && state.policyHolder.suffix !== 'No Suffix'
                         ? state.policyHolder.suffix : null,
        date_of_birth: formatLocalDate(toDate(state.policyHolder.dateOfBirth)),
        gender:        state.policyHolder.gender === 'F' ? 'female' : 'male',
        id_type:       state.policyHolder.idType,
        id_number:     state.policyHolder.idNumber,
        email:         state.policyHolder.email,
        mobile:        state.policyHolder.mobileNumber,
        address: {
          line1:         state.policyHolder.address.line1,
          line2:         state.policyHolder.address.line2 || null,
          city:          state.policyHolder.address.city,
          province:      state.policyHolder.address.province,
          city_code:     state.policyHolder.address.city,
          province_code: state.policyHolder.address.province,
          postal_code:   state.policyHolder.address.zipCode,
          country:       'PH',
        },
      }
    : undefined

  return {
    client_request_id: clientRequestId,
    agent_code:        agentCode,
    insurer_code:      plan.InsurerCode ?? '',
    product_code:      plan.CarrierProductCode,
    plan_code:         plan.CarrierPlanCode,
    travellers,
    ...(policyholder ? { policyholder } : {}),
    custom_field: { plan_name: plan.CarrierPlanDesc },
  }
}
```

### 4.5 `igwFullQuoteToPolicyData` — KYC path
**File:** `src/utils/mappers/travel-insurance/full-quote.ts`

The existing `ctx.kycProfile` path in `igwFullQuoteToPolicyData` already builds a `PolicyCustomerList` entry with `IsPolicyHolder: 'Y'` for a non-traveller holder. Extend context to also accept `PolicyHolderFormData`:

```ts
// In igwFullQuoteToPolicyData ctx parameter:
policyHolder?: PolicyHolderFormData | null
```

When `ctx.policyHolder` is set, synthesize the `PolicyCustomerList[0]` entry from `PolicyHolderFormData` instead of from `KycProfile`. Both result in `IsPolicyHolder: 'Y'` and all travellers get `IsPolicyHolder: 'N'`. This keeps the downstream payment page pre-fill (`PolicyCustomerList[0]`) working without changes.

---

## 5. Validation Changes

### 5.1 `validateTravellerSet` — remove adult-required guard for child-only trips
**File:** `src/utils/travel/travellers.ts`

The current check:
```ts
if (!hasAdult) {
  errors['travellers.adult'] = 'At least one traveller must be 18 or older...'
}
```
...and the companion lead-must-be-adult check:
```ts
errors['travellers.lead'] = 'Principal traveller must be 18 or older...'
```

Change these to pass when `isChildOnlyTrip` is true. The condition becomes: "adult required unless all travellers are children" (i.e. mixed trips must have an adult; pure-child trips don't).

```ts
const childOnly = travellers.every(
  (t) => t.dateOfBirth && deriveAgeGroup(t.dateOfBirth, departureIso) === 'child'
)

if (!hasAdult && !childOnly) {
  errors['travellers.adult'] = 'At least one traveller must be 18 or older on the departure date.'
}

// Lead: for child-only trips any child can be lead (backend just needs is_lead: true)
if (leads.length !== 1) {
  errors['travellers.lead'] = 'Exactly one traveller must be the principal.'
} else if (hasDeparture && !childOnly && deriveAgeGroup(leads[0].dateOfBirth, departureIso) !== 'adult') {
  errors['travellers.lead'] = 'Principal traveller must be 18 or older on the departure date.'
}
```

### 5.2 `travelInsuranceSchema` superRefine
**File:** `src/types/travel-insurance/travel-insurance-request.ts`

Same pair of guards exist here. Apply the same `childOnly` exception.

### 5.3 `ensureLead`
**File:** `src/utils/travel/travellers.ts`

Currently auto-reassigns principal to first adult. For child-only trips (all children), keep the existing lead or default to index 0 — no adult to reassign to.

```ts
if (hasDeparture && firstAdultIdx >= 0) {
  // Only reassign when there IS an adult to reassign to
  const currentLeadValid = currentLeadIdx >= 0 && isAdultAt(travellers[currentLeadIdx])
  if (!currentLeadValid) {
    targetLeadIdx = firstAdultIdx
    reassignedToIndex = firstAdultIdx
  }
}
// If no adults exist at all, keep currentLeadIdx (or 0) — child-only trip
```

### 5.4 `validateTravellers` (quote page)
**File:** `src/utils/traveller-form.ts`

The solo-traveller adult guard:
```ts
if (isSingleTraveller && departureIso) {
  const age = ageOn(toLocalIsoDate(t.dateOfBirth), departureIso)
  if (age !== null && age < 18) {
    add(`${i}.dateOfBirth`, 'A solo traveller must be 18 or older...')
  }
}
```
Remove this check — a solo child is now valid (they'll have a holder).

### 5.5 New `validatePolicyHolders`
**File:** `src/utils/traveller-form.ts`

```ts
export function validatePolicyHolders(
  holders: PolicyHolderFormData[],
  rules: TravellerFieldRules,
  departureIso: string
): Record<string, string> {
  const errors: Record<string, string> = {}
  const add = (key: string, msg: string) => { if (!(key in errors)) errors[key] = msg }

  holders.forEach((h, i) => {
    const prefix = `holder.${i}`

    const result = policyHolderSchema.safeParse(h)
    if (!result.success) {
      for (const issue of result.error.issues) {
        add(`${prefix}.${issue.path.join('.')}`, issue.message)
      }
    }

    // Holder must be adult on departure
    if (h.dateOfBirth instanceof Date && !isNaN(h.dateOfBirth.getTime())) {
      const age = ageOn(toLocalIsoDate(h.dateOfBirth), departureIso)
      if (age !== null && age < 18) {
        add(`${prefix}.dateOfBirth`, 'Policy holder must be 18 or older on the departure date.')
      }
    } else {
      add(`${prefix}.dateOfBirth`, 'Date of birth is required')
    }

    // ID upload — driven by carrier fieldRules, same as travellers
    if (rules.requiresIdFront && !h.idFrontUploaded) {
      add(`${prefix}.idFrontUploaded`, 'Front ID upload is required')
    }
    if (rules.requiresIdBack && !h.idBackUploaded) {
      add(`${prefix}.idBackUploaded`, 'Back ID upload is required')
    }
  })

  return errors
}
```

Error keys use `holder.<holderIndex>.<field>` to stay distinct from traveller keys (`<travellerIndex>.<field>`).

---

## 6. Travellers Setup Page (`/travelers`)

**File:** `src/app/[agent-code]/travel-insurance/travelers/page.tsx`

Changes are minimal — the page already allows any DOB. The only guards to remove/adjust:

1. `validateTravellerSet` changes in §5.1 flow through here automatically.
2. `ensureLead` changes in §5.3 mean the page no longer auto-reassigns away from a child lead when all are children.
3. Add an **informational banner** when `isChildOnlyTrip` is true:

```tsx
{isChildOnly && (
  <div role="note" className="...info-banner-classes...">
    <Info className="..." />
    <p>
      All travellers are children. You&apos;ll be asked for a policy holder&apos;s details
      on the next step.
    </p>
  </div>
)}
```

4. The `/travelers` page does **not** collect policy holder info. That happens on `/quote`.

---

## 7. Quote Page (`/quote`) — Form Restructure

**File:** `src/app/[agent-code]/travel-insurance/quote/page.tsx`

This is the main implementation surface.

### 7.1 Derive `isChildOnly` and `holderCount`

```ts
const isChildOnly = useMemo(
  () => isChildOnlyTrip(travelDetails.travellers, departureIso),
  [travelDetails.travellers, departureIso]
)

// individual: one holder per child; family/group: one holder total
const holderCount = useMemo(() => {
  if (!isChildOnly) return 0
  return travelDetails.partyType === 'individual'
    ? coveredTravellerViews.length
    : 1
}, [isChildOnly, travelDetails.partyType, coveredTravellerViews])
```

### 7.2 Policy holder state

```ts
const emptyHolder = (): PolicyHolderFormData => ({
  firstName: '', middleName: '', lastName: '', suffix: 'No Suffix',
  relationship: '',
  gender: '' as 'M' | 'F', email: '', mobileNumber: '',
  idType: 'PAS', idNumber: '',
  idFrontUploaded: false, idBackUploaded: false,
  dateOfBirth: null as unknown as Date,
  address: { province: '', city: '', zipCode: '', line1: '', line2: '' },
  is_data_sharing_consent: false,
})

const [policyHolders, setPolicyHolders] = useState<PolicyHolderFormData[]>(() => {
  const saved = useTravelInsuranceStore.getState().policyHolders
  if (saved.length === holderCount && holderCount > 0) return saved
  return Array.from({ length: holderCount }, (_, i) => saved[i] ?? emptyHolder())
})
```

Sync back to store via `updatePolicyHolders(policyHolders)` in a `useEffect` mirroring the existing `updateTravelersInfo` pattern.

### 7.3 ID upload — policy holder only; children have no upload

Children's `TravellerCard` components must hide their ID upload section when `isChildOnly` is true. Pass `isChildOnlyTrip?: boolean` to `TravellerCard`; when `true`, omit `<IdUpload>` entirely and force upload rules off:

```ts
const fieldRules = useMemo(
  () => isChildOnly
    ? { ...fieldRulesForCarrier(carrierCode), requiresIdFront: false, requiresIdBack: false }
    : fieldRulesForCarrier(carrierCode),
  [isChildOnly, carrierCode]
)
```

The policy holder **does** upload their ID, and their images travel through the existing `custom_field.id_images` mechanism — the same multipart path the principal traveller uses today. Because there are no traveller images in a child-only trip, `custom_field.id_images[0]` is exclusively the holder's images. For `individual` with N children (N separate full-quote calls), each call sends the corresponding holder's images at index `0`.

`idFilesStore` is **not** repurposed. Add a new `holderIdFilesStore` with the same shape (`Map<number, { frontId: File | null; backId: File | null }>`), keyed by holder index (0-based). The existing `idFilesStore` retains its traveller semantics and remains untouched on the child-only path.

### 7.4 Form section order (child-only layout)

When `isChildOnly`, render sections in this order:

```
1. Coverage & benefits (unchanged)
2. Traveller information section header
   ↳ Child TravellerCard × N  (no ID upload, no email required on non-leads)
3. Policy holder section  ← NEW
   ↳ For individual: PolicyHolderCard for Holder 1 (for Child 1), Holder 2 (for Child 2), …
   ↳ For family/group: single PolicyHolderCard labelled "Policy holder"
4. ProposalNotice
5. CTA row
```

When NOT `isChildOnly` (current behaviour), layout is unchanged.

The "Traveller N is the Principal and policyholder" copy in the form header must be suppressed for child-only trips. Replace it with:

```tsx
{isChildOnly ? (
  <p className="mt-1.5 text-base leading-6 text-[var(--text-muted)]">
    {travelDetails.partyType === 'individual' && holderCount > 1
      ? 'Each child traveller requires a separate policy holder.'
      : 'A policy holder is required for child travellers.'}
  </p>
) : coveredTotal > 1 && coveredLeadView ? (
  <p ...>Traveller {coveredLeadView.displayIndex} is the Principal...</p>
) : null}
```

### 7.5 Policy holder validation integration

```ts
const holderErrors = useMemo(
  () => isChildOnly
    ? validatePolicyHolders(policyHolders, fieldRules, departureIso)
    : {},
  [isChildOnly, policyHolders, fieldRules, departureIso]
)

const errors = useMemo(
  () => ({ ...serverErrors, ...clientErrors, ...holderErrors }),
  [serverErrors, clientErrors, holderErrors]
)
```

`handleReview` checks `Object.keys(errors).length` as before — holder errors block progression naturally.

### 7.6 Submit path — child-only individual (quote group)

For `individual` with N children, N separate IGW full-quote calls are needed (one per child). For child-only individual, loop:

```ts
if (isChildOnly && travelDetails.partyType === 'individual') {
  const responses = await Promise.all(
    coveredTravellerViews.map((tv, pos) => {
      const holder = policyHolders[pos] ?? policyHolders[0]
      const request = mapToIgwFullQuoteRequest(
        {
          travelDetails: { ...travelDetails, travellers: [travelDetails.travellers[tv.index]] },
          coverageOption,
          travelersInfo: [travellers[tv.index]],
          policyHolder: holder,
        },
        clientRequest.id ?? '',
        agentCode
      )
      // Holder images go into custom_field.id_images[0] for each individual call
      const holderFiles = holderIdFilesStore.get(pos)
      return requestFullQuote({
        fullQuoteRequest: request,
        idImages: holderFiles?.frontId && holderFiles?.backId
          ? [{
              fileName: `${holder.firstName.toLowerCase()}-${holder.lastName.toLowerCase()}`,
              frontId: holderFiles.frontId,
              backId: holderFiles.backId,
            }]
          : [],
      })
    })
  )
  // Build grouped policyData: first (lead child) response is primary;
  // others become group members. Surface first error if any call fails.
} else {
  // Family/group child-only: single call, holder images at index 0
  const holder = policyHolders[0] ?? null
  const holderFiles = holder ? holderIdFilesStore.get(0) : null
  const request = mapToIgwFullQuoteRequest(
    { travelDetails, coverageOption, travelersInfo: travellers, policyHolder: holder },
    clientRequest.id ?? '',
    agentCode
  )
  return requestFullQuote({
    fullQuoteRequest: request,
    idImages: holderFiles?.frontId && holderFiles?.backId && holder
      ? [{
          fileName: `${holder.firstName.toLowerCase()}-${holder.lastName.toLowerCase()}`,
          frontId: holderFiles.frontId,
          backId: holderFiles.backId,
        }]
      : [],
  })
}
```

### 7.7 `holderIdFilesStore`

Add alongside `idFilesStore` in `src/store/travel-insurance-store.ts`:

```ts
// Keyed by holder index (0-based). Same shape as idFilesStore.
export const holderIdFilesStore = new Map<number, { frontId: File | null; backId: File | null }>()
```

`holderIdFilesStore` is cleared when `resetAvailForm()` or `resetCoverageOption()` is called (same lifecycle as `idFilesStore`). It is only populated and read on the child-only path; it is never touched in the adult/mixed path.

---

## 8. `PolicyHolderCard` Component

**New file:** `src/components/travel-insurance/policy-holder-card.tsx`

Reuses the same accordion/card shell as `TravellerCard` but with:

- Header label: `"Policy holder"` (family/group) or `"Policy holder — Traveller N"` (individual).
- No age group badge.
- No add-on section.
- No beneficiary section.
- **Includes `<IdUpload>`** — holder's images go into `custom_field.id_images[0]` via `holderIdFilesStore`.
- Includes data sharing consent checkbox.
- Fields: relationship, first name, middle name, last name, suffix, DOB (adult required), gender, ID type, ID number, ID front upload, ID back upload (if carrier requires), email, mobile, address.
- Error keys: `holder.<holderIndex>.<field>` — must carry `data-field="holder.<i>.<field>"` attributes for `focusFirstError` to work.

Props:
```ts
interface PolicyHolderCardProps {
  index: number                     // 0-based holder index
  forTravellerDisplayIndex?: number // shown for individual, e.g. "— Traveller 2"
  data: PolicyHolderFormData
  errors: Record<string, string>
  showErrors: boolean
  open: boolean
  onToggle: (open: boolean) => void
  onChange: (update: (prev: PolicyHolderFormData) => PolicyHolderFormData) => void
  onOpenAgreement: () => void
  rules: TravellerFieldRules        // requiresIdFront/Back drive upload requirements
  departureIso: string
}
```

Internally reuse the same `Field`, `SectionHeading`, province/city dropdowns, `IdUpload`, and consent checkbox already present in `TravellerCard`.

---

## 9. Resume / Review / Payment Impact

### Resume (`proposal-loader.ts`)
The IGW resume response now returns `policyholder` (with token: 12 known keys; without token: name + relationship only). After resuming, populate `policyHolders` in the store from the response's `policyholder`. Without a token only name fields arrive — the holder form will be pre-filled partially and the user can re-enter the rest.

### Review page (`/review`)
No structural change needed. The review page renders `PolicyCustomerList[0]` as the policy holder, which `igwFullQuoteToPolicyData` already builds correctly when `ctx.policyHolder` is set.

Add a "Policy holder" section to the read-only review display showing the holder's name and relationship to the child travellers if the trip is child-only.

### Payment page (`/payment`)
`PolicyCustomerList[0]` is used to pre-fill the DLT payer form. When the holder is not a traveller, `PolicyCustomerList[0]` is the holder (built from `ctx.policyHolder`). The pre-fill logic at `payment/page.tsx` line 237 already reads `[0]` generically — this works without change.

---

## 10. Files to Create / Modify

| File | Change |
|---|---|
| `src/types/travel-insurance/travel-insurance-request.ts` | Add `policyHolderSchema`, `PolicyHolderFormData` |
| `src/utils/travel/travellers.ts` | Add `isChildOnlyTrip`; relax `validateTravellerSet` and `ensureLead` for child-only |
| `src/utils/traveller-form.ts` | Add `validatePolicyHolders`; remove solo-child adult guard from `validateTravellers` |
| `src/utils/mappers/travel-insurance/full-quote.ts` | Add `IgwPolicyHolder`, extend `IgwFullQuoteRequest` and `mapToIgwFullQuoteRequest`, extend `igwFullQuoteToPolicyData` context |
| `src/store/travel-insurance-store.ts` | Add `policyHolders` state + `updatePolicyHolders` + `resetPolicyHolders`; reset on `resetAvailForm` |
| `src/app/[agent-code]/travel-insurance/travelers/page.tsx` | Remove child-lead blocking; add child-only info banner |
| `src/app/[agent-code]/travel-insurance/quote/page.tsx` | Derive `isChildOnly`/`holderCount`; add holder state; adjust `fieldRules`; restructure form sections; wire `PolicyHolderCard`; handle multi-call submit for individual child-only |
| `src/components/travel-insurance/policy-holder-card.tsx` | **New** — full KYC form for a non-traveller holder |
| `src/components/travel-insurance/traveller-card.tsx` | Accept `isChildOnlyTrip` prop; hide ID upload block when true |
| `src/utils/mappers/travel-insurance/full-quote.test.ts` | Add child-only test cases |
| `src/utils/traveller-form.test.ts` | Add `validatePolicyHolders` tests |
| `src/utils/travel/travellers.test.ts` | Add `isChildOnlyTrip` tests; update `validateTravellerSet` tests |

---

## 11. What Does NOT Change

- The age-1 lower bound for children is already enforced by `isInsurableMalayan` (age ≥ 1). No change.
- The upper bound for children (age 17) is already `deriveAgeGroup` returning `'child'` for ages < 18. No change.
- The 75-year adult upper bound (`isInsurableMalayan`) is unchanged.
- All adult-traveller flows (any trip with at least one adult) are completely unaffected.
- `party_type` logic and the existing multi-proposal (quote group) path for `individual` with multiple covered travellers are reused as-is for the child-only multi-call path.
- The DLT payment API shape is unchanged — `PolicyCustomerList[0]` already pre-fills the payer form.
- Steps 4–7 (review, payment, issuance, policy) require no structural changes.

---

## 12. Resolved Decisions

The three questions from the first draft are now answered.

### Q1 — Oona and Malayan both

Implement for both insurers from the start. The `isChildOnly` path is insurer-agnostic. Field rule differences (Oona requires `province_code`, `city_code`, `postal_code`, `mobile`; Malayan does not) already flow through `fieldRulesForCarrier` and the existing Oona address code path in `mapToIgwFullQuoteRequest`. The `policyholder` object uses the same address shape as travellers, so the same Oona-vs-Malayan branching applies to the holder's address fields:

```ts
// In mapper — Oona needs codes, Malayan city/province name suffices
address: {
  line1:         h.address.line1,
  line2:         h.address.line2 || null,
  city:          h.address.city,
  province:      h.address.province,
  city_code:     h.address.city,          // used by Oona
  province_code: h.address.province,      // used by Oona
  postal_code:   h.address.zipCode,       // used by Oona
  country:       'PH',
}
```

The holder's `mobile` is always collected (same as the principal traveller rule applied to the holder).

### Q2 — `custom_field.id_images` is repurposed for the policy holder; children send no images

The `full-quote-fe.md` spec (`custom_field.id_images[n]`) uses a numeric index with no semantic tie to a specific traveller — it is just a list of image sets attached to the quote. Because child-only trips collect no traveller ID images, this slot is free to carry the **policy holder's** ID images instead.

**Convention adopted:** `custom_field.id_images[0]` always holds the holder's front and back ID images. No traveller images are sent. This is consistent with index `n` being an arbitrary position in the array, not a traveller array index.

**Consequence for `PolicyHolderFormData`:** add `idFrontUploaded` and `idBackUploaded` back (they were removed in an earlier draft). The holder **does** have an `<IdUpload>` component in `PolicyHolderCard`.

```ts
export const policyHolderSchema = z.object({
  // ... name, relationship, dob, gender, id fields ...
  idFrontUploaded: z.boolean(),
  idBackUploaded:  z.boolean(),
  // ... email, mobile, address, consent ...
})
```

`validatePolicyHolders` checks `idFrontUploaded`/`idBackUploaded` using the carrier's `fieldRules` (same `requiresIdFront`/`requiresIdBack` flags used for travellers). For Malayan today `requiresIdFront: true`, `requiresIdBack: false` by default.

A new `holderIdFilesStore` (see §7.7) holds the actual `File` objects; the `idFrontUploaded`/`idBackUploaded` booleans on `PolicyHolderFormData` are set when the user picks a file, mirroring the traveller pattern.

For `individual` child-only with N children (N separate full-quote calls), each call sends **its own holder's** images at `custom_field.id_images[0]`.

Children's `TravellerCard` components have no upload widget in this mode (`isChildOnlyTrip` prop hides it and `fieldRules` has upload flags forced off). `idFilesStore` (the traveller store) is never written to on the child-only path.

### Q3 — Collect `relationship`; send it to IGW

The IGW resume response includes `relationship` on the `policyholder` object (returned without a token: name + relationship only). This confirms it is a first-class field on the `policyholder` schema.

Add `relationship` to both `PolicyHolderFormData` (above) and `IgwPolicyHolder`:

```ts
export interface IgwPolicyHolder {
  first_name:   string
  middle_name:  string | null
  last_name:    string
  suffix:       string | null
  relationship: string           // e.g. "Parent", "Guardian", "Grandparent"
  date_of_birth: string
  gender:       'male' | 'female'
  id_type:      string
  id_number:    string
  email:        string
  mobile:       string
  address: {
    line1:         string
    line2:         string | null
    city:          string
    province:      string
    city_code:     string
    province_code: string
    postal_code:   string
    country:       string
  }
}
```

Relationship options for the form select:

```ts
export const POLICY_HOLDER_RELATIONSHIPS = [
  'Parent',
  'Guardian',
  'Grandparent',
  'Sibling',
  'Aunt/Uncle',
  'Other',
] as const

export type PolicyHolderRelationship = (typeof POLICY_HOLDER_RELATIONSHIPS)[number]
```

Render as a `<select>` in `PolicyHolderCard` with the label "Relationship to traveller(s)". Required field.

Mapper — add to `policyholder` output:

```ts
relationship: state.policyHolder.relationship,
```

Resume restoration — when resuming without a token the response returns `{ first_name, middle_name, last_name, suffix, relationship }` and all other keys null. Populate the name and relationship fields from these; leave the rest blank for re-entry.

---

## 13. Updated `PolicyHolderCard` Spec (after resolutions)

Fields in render order:

1. Relationship to traveller(s) — `<select>` from `POLICY_HOLDER_RELATIONSHIPS`
2. First name
3. Middle name (optional)
4. Last name
5. Suffix (optional)
6. Date of birth — adult required (≥ 18 on departure)
7. Gender
8. ID type — `<select>` from `PH_ID_TYPES`
9. ID number — format-validated against `formatValidators[idType]`
10. **ID front upload** — required per carrier `requiresIdFront` rule (Malayan: required)
11. **ID back upload** — required per carrier `requiresIdBack` rule (Malayan: not required by default)
12. Email
13. Mobile number
14. Address — province, city, ZIP, line 1, line 2 (line 2 optional unless Oona `requiresAddressLine2`)
15. Data sharing consent checkbox

**Includes `<IdUpload>`** — the holder is the ID-verified person for this quote. Their images are submitted via `custom_field.id_images[0]` (see §7.7). The card uses the same accordion/card shell as `TravellerCard`. Header label:
- Individual party type: `"Policy holder — Traveller N"` (e.g. "Policy holder — Traveller 2")
- Family / group: `"Policy holder"`
