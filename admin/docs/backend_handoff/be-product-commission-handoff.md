# Backend Handoff: Products and Commission Configuration

**Date:** December 4, 2026
**Target:** Frontend team (Admin, product catalog and commission configuration screens)
**Answers:** `BACKEND-API-REQUIREMENTS-PRODUCT-COMMISSION.md`
**Backend changes:**
- PR #60: commission configuration bug fixes.
- PR #61: product endpoints.

Both PRs are merged into `main`. Check with the backend team that staging has been deployed before testing.

---

## Summary

| Your request | Answer |
|---|---|
| 1.1 Commission rate in the product list | **Done.** Each product has `active_commission_configuration` (or `null`). |
| 1.1 `date_from` / `date_to` on products | **Done.** |
| 1.2 Product detail with line of business and commission | **Done.** |
| 1.2 Update product fields | **Done.** Every field is optional now, including `carrier_product_code`. |
| 2.1 Look up the configuration for one product | **Already supported**, but use `active_commission_configuration` from 1.1 instead. See section 2. |
| 3.1 Partial updates | **Already supported.** `base_commission: null` is **not** supported. |
| 3.2 `PUT` vs `POST` | Use `POST` for rate and tax changes, and `PUT` for corrections. |
| 3.2 Future-dated `effectivity_date` | **Fixed** (it was a bug). |
| 3.2 Defaults on first create | Confirmed in section 3. |
| 4.1 Validation | Mostly as you described. Three differences are listed in section 4. |
| 4.2 Split sum constraint | **None.** The overriders are calculated differently from what the document assumes. |
| 4.3 Canonical field names | **Confirmed.** No legacy aliases are returned. |

---

## 1. Product catalog

### 1.1 List: `GET /api/v1/admin/products`

New query parameters:

| Param | Rule |
|---|---|
| `date_from`, `date_to` | `YYYY-MM-DD`, on `created_at`, both days included. `date_to` must not be before `date_from`. A bad value returns `422`. |

The existing `provider_id`, `lob_id`, `status`, `name`, `sort_by`, `sort_order` and `per_page` are unchanged.

Each product now includes `active_commission_configuration`:

```json
{
  "id": 3,
  "name": "Travel Master",
  "description": null,
  "carrier_product_code": "TMPHPC2",
  "provider_id": 1,
  "lob_id": 2,
  "status": "active",
  "created_at": "2026-11-06T10:00:00.000000Z",
  "updated_at": "2026-11-06T10:00:00.000000Z",
  "deleted_at": null,
  "provider": { "id": 1, "name": "Malayan Insurance", "...": "..." },
  "line_of_business": { "id": 2, "name": "Travel Insurance", "...": "..." },
  "active_commission_configuration": {
    "id": 14,
    "product_id": 3,
    "base_commission": "12.50",
    "agent_commission": "10.00",
    "...": "all configuration fields (section 4.3)",
    "effectivity_date": "2026-11-01T00:00:00.000000Z",
    "status": "active"
  }
}
```

**What "active" means here:** the configuration a sale of this product earns **today**. It is active, effective today or earlier, and the newest such one. The backend uses exactly this rule when it calculates commission.

It is `null` when nothing is in effect:
- the product has no configuration;
- all its configurations are inactive;
- its only configuration is dated in the future.

Show `null` as "Not configured". To show "Starts on …" for a future configuration, use section 2.

### 1.2 Detail: `GET /api/v1/admin/products/{id}`

It returns the same fields as a list item: `provider`, `line_of_business` and `active_commission_configuration`. An unknown id returns `404` with `{"success": false, "message": "Product not found"}`.

### 1.2 Update: `PUT /api/v1/admin/products/{id}`

Send only the fields you change:

```json
{ "name": "Travel Master Asia" }
```

| Field | Rule |
|---|---|
| `name` | string, max 255 |
| `description` | string or `null` |
| `carrier_product_code` | when sent: required, string, max 255, unique among products |
| `provider_id` | an existing provider |
| `lob_id` | an existing line of business |
| `status` | `active`, `inactive` or `pending` |

`carrier_product_code` used to be required on every update; it isn't any more. The response is the updated product in the detail shape above.

---

## 2. Configuration for one product

`GET /api/v1/admin/commission-configurations?product_id={id}&status=active` already works. It is paginated and newest `effectivity_date` first, and it also accepts `effectivity_date_from`, `effectivity_date_to`, `search` and `per_page`.

**But `status=active` isn't the same as "in effect":**
- it also returns an active configuration dated in the future;
- after a future-dated configuration takes effect, the one it replaced can still read `active` until the product's next `POST`.

So:
- **To show the current rate:** use `active_commission_configuration` from the product (section 1).
- **To show the history or what's scheduled:** use `?product_id={id}` without `status`, and compare each `effectivity_date` with today.

---

## 3. Create and update

### 3.1 Partial updates: `PUT /api/v1/admin/commission-configurations/{id}`

Every field is optional. Send only what changes.

**Rate only:**

```json
{ "base_commission": 12.5 }
```

**Taxation only:**

```json
{ "vatOptions": "WITH_GROSS_VAT", "gross_vat": 1.12, "vat": 12, "witholding_tax": 10 }
```

Notes:
- **`base_commission: null` is refused (`422`).** A product can't have a configuration without a rate. To unconfigure a product, send `{ "status": "inactive" }`; the product's `active_commission_configuration` then becomes `null`.
- **`WITH_GROSS_VAT` needs a `gross_vat` above 0,** and the check uses the values the configuration ends up with. Sending only `{ "vatOptions": "WITH_GROSS_VAT" }` to a configuration whose stored `gross_vat` is 0 is refused, and so is `{ "gross_vat": 0 }` on a `WITH_GROSS_VAT` configuration. Both return:

```json
{ "success": false, "message": "Gross VAT must not be 0 or null when VAT option is WITH_GROSS_VAT." }
```

Before PR #60, `PUT` allowed this, and it made every later sale of that product fail.
- **Don't send `status: "active"` through `PUT`** to switch configurations. It doesn't deactivate the others. Create a new one with `POST` instead.

### 3.2 `PUT` or `POST`?

| Change | Use | Why |
|---|---|---|
| New rate or new taxation | `POST`, a new version | Keeps the history. Past commission logs keep their amounts either way. |
| Rate or tax change from a future date | `POST` with that `effectivity_date` | The current configuration keeps earning until then. |
| Typo in the current configuration | `PUT` | Changes it in place, with no history. |
| Stop commission for a product | `PUT` with `{ "status": "inactive" }` | |

**Future-dated `effectivity_date` (fixed in PR #60).** `POST` used to deactivate the current configuration immediately, so sales between then and the new date earned **no commission**. Now:

| `POST` | Effect on the product's other configurations |
|---|---|
| active, effective today or earlier | the active ones dated on or before it become inactive; one dated later stays active |
| active, dated in the future | nothing changes; the current one keeps earning, and the new one takes over on its date by itself |
| `status: "inactive"` | nothing changes |

### 3.2 First configuration: `POST /api/v1/admin/commission-configurations`

**Required:**
- `product_id`
- `effectivity_date`
- `base_commission`
- all eight split rates: `agent_commission`, `agent_overrider_commission`, `agent_admin_commission`, `agent_admin_overrider_commission`, `referral_commission`, `referral_overrider_commission`, `referral_admin_commission`, `referral_admin_overrider_commission`

**Defaults when a field is left out or sent as `null`:**

| Field | Default |
|---|---|
| `vat` | `12` |
| `witholding_tax` | `12` |
| `gross_vat` | `0` |
| `vatOptions` | `DEDUCT` |
| `status` | `active` |

So a first configuration with `vatOptions: "WITH_GROSS_VAT"` must also send a `gross_vat` above 0. The response is `201` with the configuration and its `product`.

---

## 4. Validation and contract

### 4.1 Field rules

| Field | Rule | Difference from your table |
|---|---|---|
| `base_commission` and the 8 split rates | numeric, 0–100 | Decimal places aren't checked. The database stores 2 and rounds the rest, so limit input to 2 decimals on your side. |
| `vat`, `witholding_tax` | numeric, 0–100 | same as above |
| `vatOptions` | `DEDUCT`, `RETURN`, `VOID`, `WITH_GROSS_VAT` | none |
| `gross_vat` | numeric, 0–999999.99, at most 2 decimals; above 0 when `WITH_GROSS_VAT` | It's a **divisor**, not a multiplier (see below). |
| `effectivity_date` | a date | none |
| `status` | `active`, `inactive` | none |

**`vat` with `VOID`:** it's ignored, and you can hide it.

**`witholding_tax`:** it applies in all four modes.

**How `vatOptions` works**, where X is a commission amount and `W` is the withholding rate:

| `vatOptions` | Net amount |
|---|---|
| `DEDUCT` | X − VAT − withholding |
| `RETURN` | X + VAT − withholding |
| `VOID` | X − withholding (no VAT) |
| `WITH_GROSS_VAT` | X − W% of (X − (X ÷ `gross_vat`) × VAT%) |

So for `WITH_GROSS_VAT`, `gross_vat` is typically `1.12` (1 + 12%). It's what the gross amount is divided by, so label it as a factor, not a percent.

### 4.2 Split constraint

**No sum is enforced.** The rates aren't all applied to the same amount:

| Share | Calculated as |
|---|---|
| `base_commission`, `agent_commission`, `agent_admin_commission`, `referral_commission`, `referral_admin_commission` | each one is that percent of the sale's net premium, independently |
| `agent_overrider_commission` | that percent **of the agent amount**, not of the net premium |
| `agent_admin_overrider_commission` | that percent of the agent admin amount |
| `referral_overrider_commission` | that percent of the referral amount |
| `referral_admin_overrider_commission` | that percent of the referral admin amount |

**Taxes** (`vat`, `witholding_tax`) apply only to the base, agent and referral amounts. Admin and overrider amounts aren't taxed.

So for overrider fields, use helper text such as "% of the agent's commission", not "% of premium".

### 4.3 Field names

Responses use only the canonical names. The old columns (`agent_overriders_commission`, `ifrc_admin`, `ifrc_overrider_commission`, `ifrc_digitech`, `digitech_referral`, `digitech_overriders`) were dropped from the database and aren't returned.

```
id, product_id,
base_commission,
agent_commission, agent_overrider_commission,
agent_admin_commission, agent_admin_overrider_commission,
referral_commission, referral_overrider_commission,
referral_admin_commission, referral_admin_overrider_commission,
vat, witholding_tax, gross_vat, vatOptions,
effectivity_date, status,
created_at, updated_at, deleted_at
```

The configuration endpoints also embed `product`. `active_commission_configuration` on a product doesn't.

**Value formats:**
- **Rates and amounts** are **strings with 2 decimals**: `"12.50"`, `"0.00"`. Parse them before comparing or doing arithmetic.
- **`effectivity_date`** is a **full UTC timestamp**: `"2026-11-01T00:00:00.000000Z"`. Use only the date part (`slice(0, 10)`). Don't pass it through a local-time `Date`, or it can show the previous day.
- **Field spellings:** `vatOptions` is camelCase, and `witholding_tax` has one `l`. Send them exactly like that.

---

## Checklist

- [ ] Product list: show the rate from `active_commission_configuration.base_commission`, with `null` shown as "Not configured"
- [ ] Product list: date filter with `date_from` / `date_to`
- [ ] Product detail: line of business and current configuration from the detail response
- [ ] Product edit: send only changed fields
- [ ] Rate or tax change: `POST` a new configuration (with a future `effectivity_date` if scheduled); `PUT` only for corrections or `status: "inactive"`
- [ ] Schedule display: list `?product_id={id}` and compare `effectivity_date` with today
- [ ] `WITH_GROSS_VAT`: require a gross VAT factor above 0, labelled as a factor (e.g. 1.12)
- [ ] Overrider fields: helper text "% of the agent's / referral's commission"
- [ ] Parse decimal strings; read `effectivity_date` as a date only
