import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import { differenceInCalendarDays, format } from 'date-fns'
import { TravelInsuranceFormData, PersonalInfoFormData, PolicyHolderFormData, PH_ID_TYPES } from '@/types/travel-insurance/travel-insurance-request'
import { FullQuoteResponse } from '@/types/travel-insurance/policy-types'
import { InsuranceBenefit } from '@/types/plan'
import { getCityNameByCityCode, getProvinceNameByProvCode } from '@/utils/address-util'
import { getCanonicalConfigForBenefit, resolveLimitDisplay, sanitizeLabel } from '@/utils/travel-benefits-helpers'
import { buildProposalUrl, PROPOSAL_VALIDITY_HOURS } from '@/utils/proposal-loader'
import { PRIMARY_AGENT_CODE } from '@/lib/agent-code'
import { countryLabel, formatPartyType } from '@/utils/trip-summary'
import { formatPHPAmount } from '@/utils/currency'
import { getPrincipal } from '@/utils/traveller-form'
import { countAdultsChildren } from '@/utils/travel/travellers'
import { toLocalIsoDate } from '@/utils/travel/age'

interface QuotePDFData {
  travelDetails: TravelInsuranceFormData
  travelersInfo?: PersonalInfoFormData[]
  /** Adult holder who is not a traveller (child-only trips). */
  policyHolder?: PolicyHolderFormData
  apiResponse: FullQuoteResponse
  planName?: string
  providerName?: string
  addons?: string[]
  mainBenefits?: InsuranceBenefit[]
  addonBenefits?: InsuranceBenefit[]
  agentCode?: string
  providerLogoUrl?: string | null
  limitsUnavailable?: boolean
  taxes?: { premiumTax?: number | string | null; stampDuty?: number | string | null }
  /** Per-traveller add-on benefits, indexed by canonical traveller position (group quotes) */
  addonBenefitsByTraveller?: InsuranceBenefit[][]
}


export const SUPPORT_PHONE = '(02) 8633 5681'
export const SUPPORT_EMAIL = 'sales@ifrcinsurance.com'
export const SUPPORT_WEB = 'oneinsurance.shop'
const DISCLAIMER =
  'This is a generated proposal only, not a policy or proof of coverage. Subject to payment, insurer underwriting and full policy terms.'

// Print-economic grayscale palette. No solid fills (all surfaces are white with
// hairline borders) so documents print cleanly on mono/laser printers and use
// minimal toner. Hierarchy comes from weight and size, never from colour.
export type Rgb = [number, number, number]
type Align = 'left' | 'right'
export const RULE: Rgb = [51, 51, 51] // strong rules (header / footer)
export const HEAD: Rgb = [0, 0, 0] // headings
export const INK: Rgb = [20, 20, 20] // body text
export const MUTED: Rgb = [90, 90, 90] // labels (>= 7:1 on white)
export const CARD: Rgb = [255, 255, 255]
export const CARD_BORDER: Rgb = [150, 150, 150]
export const DIVIDER: Rgb = [205, 205, 205]
export const HEAD_RULE: Rgb = [120, 120, 120]
export const WHITE: Rgb = [255, 255, 255]
export const BAND_BG: Rgb = [255, 255, 255]
export const BAND_BORDER: Rgb = [90, 90, 90]
export const WARN_BG: Rgb = [255, 255, 255]
export const WARN_BORDER: Rgb = [0, 0, 0]
export const WARN_TEXT: Rgb = [0, 0, 0]

// Type scale (pt) and metrics (mm). Compact: minimise page count while keeping
// body text >= 8.5pt for legibility.
export const FS = { body: 8.5, label: 7, title: 10, total: 16, min: 7, plan: 11.5, ref: 12 }
export const MM = 0.3528
export const LINE = 1.2
export const MARGIN = 12
export const TOP = 12
export const FOOTER_SPACE = 20
/** Footer rule sits this far below the bottom of the content area */
export const FOOTER_OFFSET = 3
export const PAD = 3
export const GAP = 3.2
export const CELL_PAD = 0.7
export const CARD_TITLE_GAP = 1.4

export const lh = (pt: number) => pt * MM * LINE
export const PHT = 'Asia/Manila'

export interface PdfImage {
  data: string
  aspect: number
}

/** Loads any same-origin image (PNG/SVG/WebP) and rasterises it to a PNG data URL for jsPDF. */
export async function loadImage(url: string): Promise<PdfImage | null> {
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = reject
      img.src = encodeURI(decodeURI(url))
    })
    const w = img.naturalWidth || 400
    const h = img.naturalHeight || 160
    const scale = Math.min(2, 1200 / w)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')!
    // Flatten onto white and convert to luminance so logos print as pure grayscale.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    try {
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const px = frame.data
      for (let i = 0; i < px.length; i += 4) {
        const g = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2])
        px[i] = px[i + 1] = px[i + 2] = g
      }
      ctx.putImageData(frame, 0, 0)
    } catch {
      /* canvas not readable — keep the flattened colour image */
    }
    return { data: canvas.toDataURL('image/png'), aspect: w / h }
  } catch {
    return null
  }
}

let quiet = false
const logError = (msg: string, ctx?: unknown) => {
  if (!quiet) console.error(`[quote-pdf] ${msg}`, ctx ?? '')
}

export const clean = (s: string) => s.replace(/\u20B1/g, 'PHP ').replace(/\s+/g, ' ').trim()

const SMALL_WORDS = new Set(['of', 'de', 'del', 'la', 'ng', 'sa', 'y', 'and'])
const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split(/(\s+)/)
    .map((w, i) =>
      /^\s+$/.test(w) || (i > 0 && SMALL_WORDS.has(w))
        ? w
        : w.replace(/(^|[-'.(/])([a-z\u00e0-\u00ff])/g, (_m, p, c) => p + c.toUpperCase())
    )
    .join('')
const normalizeCase = (s: string | undefined | null) => {
  const v = clean(s ?? '')
  if (!v) return v
  // Preserve pure acronyms / abbreviations (all-caps, no spaces, 2–6 chars):
  // NCR, APAC, USA, NAIA, etc. should never be title-cased.
  if (/^[A-Z0-9]{2,6}$/.test(v)) return v
  return v === v.toUpperCase() ? titleCase(v) : v
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const travelerCounts = (adults: number, children: number) =>
  [plural(adults, 'Adult', 'Adults'), children > 0 ? plural(children, 'Child', 'Children') : ''].filter(Boolean).join(', ')

const fmtDate = (d: Date | string | undefined | null) => {
  if (!d) return 'N/A'
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? 'N/A' : format(date, 'MMM d, yyyy')
}
const fmtDateTimePHT = (d: Date) =>
  `${new Intl.DateTimeFormat('en-US', { timeZone: PHT, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)} PHT`
const fmtDatePHT = (d: Date) =>
  new Intl.DateTimeFormat('en-US', { timeZone: PHT, month: 'short', day: 'numeric', year: 'numeric' }).format(d)

export const money = (n: number | string) => formatPHPAmount(n)
const limitMoney = (n: number | string) => formatPHPAmount(n)
const toNum = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''))
  return Number.isFinite(n) ? n : 0
}

const PLACEHOLDERS = new Set(['n/a', 'na', 'none', 'null', 'undefined', 'no suffix', 'address', 'not provided', '-', '--'])
const isPlaceholder = (v: string | undefined | null) => !v || PLACEHOLDERS.has(clean(v).toLowerCase())
const realValue = (v: string | undefined | null) => (isPlaceholder(v) ? '' : clean(v as string))

const fullName = (first?: string, middle?: string | null, last?: string, suffix?: string) =>
  normalizeCase([first, middle, last, suffix].map(realValue).filter(Boolean).join(' '))

export const formatPhone = (v: string | undefined | null) => {
  const d = (v ?? '').replace(/\D/g, '').replace(/^(63|0)(?=9\d{9}$)/, '')
  return d.length === 10 ? `+63 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d ? `+63 ${d}` : ''
}

const maskedId = (label: string, v: string | undefined | null) => {
  const s = (v ?? '').replace(/\s+/g, '')
  if (!s) return ''
  return `${label} \u2022\u2022\u2022\u2022${s.length > 4 ? ` ${s.slice(-4)}` : ''}`
}

function formatAddress(a: PersonalInfoFormData['address']) {
  const zip = (a.zipCode || '').trim()
  const strip = (s: string) =>
    (zip ? s.replace(new RegExp(`\\b${zip}\\b`, 'g'), '') : s).replace(/\s*,\s*,/g, ',').replace(/^[,\s]+|[,\s]+$/g, '').trim()
  const city = normalizeCase(strip(getCityNameByCityCode(a.city) ?? a.city ?? ''))
  const province = normalizeCase(strip(getProvinceNameByProvCode(a.province) ?? a.province ?? ''))
  return [
    normalizeCase(strip(realValue(a.line1))),
    normalizeCase(strip(realValue(a.line2))),
    [[city, province].filter(Boolean).join(', '), zip].filter(Boolean).join(' '),
    'Philippines',
  ].filter(Boolean)
}

interface BenefitRow {
  name: string
  limit: string
}
interface BenefitGroup {
  label: string
  order: number
  rows: BenefitRow[]
}

function limitText(b: InsuranceBenefit, name: string, category: string, unavailable = false) {
  const d = resolveLimitDisplay(b)
  if (unavailable && d.kind === 'none') return 'Per policy wording'
  const mode = b.LimitModeDesc && b.LimitModeDesc !== '0' ? clean(b.LimitModeDesc) : ''
  const join = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' \u00b7 ')
  switch (d.kind) {
    case 'amount': {
      const n = toNum(d.value)
      const amt = Number.isNaN(n) || n === 0 ? clean(d.value) : limitMoney(n)
      const isDeductible = /\b(excess|deductible)\b/i.test(name)
      return join([isDeductible ? `Deductible ${amt}` : amt, d.qualifier ? clean(d.qualifier) : mode])
    }
    case 'badge': {
      const safe = sanitizeLabel(d.label)
      if (!safe) return 'Per policy wording'
      return join([/^included$/i.test(safe.trim()) ? `Included in ${category} limit` : clean(safe), d.qualifier ? clean(d.qualifier) : mode])
    }
    case 'text':
      return clean(d.text)
    default:
      return 'Not covered'
  }
}

function buildBenefitGroups(main: InsuranceBenefit[], addons: InsuranceBenefit[], unavailable = false) {
  const groups = new Map<string, BenefitGroup>()
  const seen = new Set<string>()

  const add = (b: InsuranceBenefit, forcedLabel?: string, forcedOrder?: number) => {
    const cfg = getCanonicalConfigForBenefit(b)
    const label = forcedLabel ?? cfg.label
    const categoryRaw = clean(b.CoverageName || '')
    let name = clean(b.BenefitDesc || '')
    const sub = clean(b.SubCoverageName || '')

    if (!name) {
      logError('Benefit skipped: missing benefit name', b)
      return
    }
    const generic = categoryRaw && name.toLowerCase() === categoryRaw.toLowerCase()
    if (generic) {
      // When the benefit name matches the coverage category, prefer the
      // sub-coverage name if it provides more detail.  If the sub-coverage
      // is identical (or absent) the benefit is a top-level category with
      // no sub-benefits — the category label itself is the correct name.
      if (sub && sub.toLowerCase() !== name.toLowerCase()) name = sub
    }
    let key = `${label}|${name}`.toLowerCase()
    if (seen.has(key) && sub && sub.toLowerCase() !== name.toLowerCase()) {
      name = `${sub} \u2013 ${name}`
      key = `${label}|${name}`.toLowerCase()
    }
    if (seen.has(key)) {
      logError(`Duplicate benefit skipped: "${name}" under "${label}"`, b)
      return
    }
    seen.add(key)
    if (!groups.has(label)) groups.set(label, { label, order: forcedOrder ?? cfg.order, rows: [] })
    groups.get(label)!.rows.push({ name, limit: limitText(b, name, label, unavailable) })
  }

  main.forEach((b) => add(b))
  addons.filter(Boolean).forEach((b) => add(b, 'Selected Add-ons', 100))
  return [...groups.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))
}

export interface BenefitColumnBlock {
  label: string
  rows: { name: string; limit: string }[]
}

/**
 * Lays benefit groups out in one or two columns (whichever is shorter) and
 * returns the height used. With `draw: false` it only measures. Shared by the
 * proposal and the policy cover notes so both stay compact.
 */
export function layoutBenefitColumns(
  doc: jsPDF,
  blocks: BenefitColumnBlock[],
  o: { x: number; y: number; w: number; draw: boolean }
): number {
  const fs = FS.body
  const cp = 0.6
  const colGap = 6
  const blockGap = 1.6
  const headH = lh(fs) + cp * 2 + 0.6

  type Row = { bi: number; name: string[]; limit: string[]; note: string[]; h: number }
  const measureRows = (cw: number, limitW: number): Row[] => {
    const nameW = cw - limitW - 5
    return blocks.flatMap((b, bi) =>
      b.rows.map((r) => {
        // "PHP 1,000.00 · Per day, up to 7 days" -> amount stays on the right,
        // the qualifier becomes a small muted note under the benefit name.
        const [mainLimit, ...qual] = (clean(r.limit) || '-').split(' \u00b7 ')
        doc.setFontSize(fs)
        doc.setFont('helvetica', 'normal')
        const name = doc.splitTextToSize(clean(r.name) || '-', nameW) as string[]
        doc.setFont('helvetica', 'bold')
        const limit = doc.splitTextToSize(mainLimit, limitW) as string[]
        doc.setFontSize(FS.min)
        doc.setFont('helvetica', 'normal')
        const note = qual.length ? (doc.splitTextToSize(qual.join(' \u00b7 '), nameW) as string[]) : []
        const left = name.length * lh(fs) + note.length * lh(FS.min)
        return { bi, name, limit, note, h: Math.max(left, limit.length * lh(fs)) + cp * 2 }
      })
    )
  }
  // Height of a run of rows: one heading per block present (a block may be split across columns).
  const runH = (rows: Row[]) => {
    let h = 0
    let last = -1
    rows.forEach((r) => {
      if (r.bi !== last) h += headH + blockGap
      h += r.h
      last = r.bi
    })
    return h
  }
  const plan = (cols: 1 | 2) => {
    const cw = cols === 1 ? o.w : (o.w - colGap) / 2
    const rows = measureRows(cw, cols === 1 ? 60 : 30)
    if (cols === 1) return { cw, columns: [rows], h: runH(rows) }
    // Split the flat row list where the two columns come out most even.
    let best = { k: rows.length, h: Infinity }
    for (let k = 1; k < rows.length; k++) {
      const h = Math.max(runH(rows.slice(0, k)), runH(rows.slice(k)))
      if (h < best.h) best = { k, h }
    }
    return { cw, columns: [rows.slice(0, best.k), rows.slice(best.k)], h: best.h }
  }
  const one = plan(1)
  const two = blocks.length ? plan(2) : one
  // Two columns only when they save real space; short lists stay single-column.
  const chosen = two.h < one.h - 15 ? two : one
  if (o.draw) {
    chosen.columns.forEach((col, ci) => {
      const cx = o.x + ci * (chosen.cw + colGap)
      let cy = o.y
      let last = -1
      col.forEach((r, ri) => {
        if (r.bi !== last) {
          if (ri > 0) cy += blockGap
          const cont = ci > 0 && ri === 0 && col[0].bi === chosen.columns[0][chosen.columns[0].length - 1]?.bi
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(fs)
          doc.setTextColor(...HEAD)
          doc.text(clean(blocks[r.bi].label) + (cont ? ' (cont.)' : ''), cx, cy + cp + fs * MM * 0.9)
          cy += headH
          doc.setDrawColor(...HEAD_RULE)
          doc.setLineWidth(0.26)
          doc.line(cx, cy, cx + chosen.cw, cy)
        } else {
          doc.setDrawColor(...DIVIDER)
          doc.setLineWidth(0.2)
          doc.line(cx + 3, cy, cx + chosen.cw, cy)
        }
        last = r.bi
        doc.setFontSize(fs)
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(...INK)
        doc.text(r.name, cx + 3, cy + cp + fs * MM * 0.9)
        if (r.note.length) {
          doc.setFontSize(FS.min)
          doc.setTextColor(...MUTED)
          doc.text(r.note, cx + 3, cy + cp + r.name.length * lh(fs) + FS.min * MM * 0.9)
          doc.setFontSize(fs)
          doc.setTextColor(...INK)
        }
        doc.setFont('helvetica', 'bold')
        doc.text(r.limit, cx + chosen.cw, cy + cp + fs * MM * 0.9, { align: 'right' })
        cy += r.h
      })
    })
  }
  return chosen.h
}

export interface QuotePDFApiResponse {
  doc: jsPDF
  heights: number[]
  proposalNo: string
  /** Every proposal number rendered — more than one for per-traveller group quotes */
  proposalNos?: string[]
}

/**
 * Narrows the quote data to a single member of a per-traveller group
 * (Individual x2+): that traveller's own proposal number, premium, add-ons
 * and traveller record — matching the member quote the backend issued.
 */
function scopeQuotePDFDataForMember(
  data: QuotePDFData,
  member: { proposalNo: string; premium: string; travellerIndex: number }
): QuotePDFData {
  const idx = member.travellerIndex
  const d = data.apiResponse?.data
  const premium = Number(member.premium) || 0
  const scopedApiData = d
    ? {
        ...d,
        ProposalNo: member.proposalNo,
        AnnualPremium: premium,
        BeforeVatPremium: premium,
        DuePremium: premium,
        GrossPremium: premium,
        LGT: 0,
        GroupMembers: undefined,
        NoOfTravellers: 1,
        PolicyLobList: d.PolicyLobList.map((lob) => ({
          ...lob,
          PolicyRiskList: lob.PolicyRiskList.filter((_, i) => i === idx),
        })),
      }
    : d
  const traveller = data.travelersInfo?.[idx]
  const scopedViews = (data.travelDetails.travellers ?? []).filter((_, i) => i === idx)
  return {
    ...data,
    apiResponse: { ...data.apiResponse, data: scopedApiData },
    travelersInfo: traveller ? [traveller] : data.travelersInfo,
    travelDetails: {
      ...data.travelDetails,
      travellers: scopedViews.length ? scopedViews : data.travelDetails.travellers,
    },
    addonBenefits: data.addonBenefitsByTraveller?.[idx] ?? [],
  }
}

export async function createQuotePDF(
  data: QuotePDFData,
  opts: { logo?: PdfImage | null; providerLogo?: PdfImage | null; origin?: string } = {}
): Promise<QuotePDFApiResponse> {
  const logo = opts.logo === undefined ? await loadImage('/images/logo-unosure-light.png') : opts.logo
  const providerLogo =
    opts.providerLogo === undefined
      ? data.providerLogoUrl
        ? await loadImage(data.providerLogoUrl)
        : null
      : opts.providerLogo
  const origin = opts.origin ?? (typeof window !== 'undefined' ? window.location.origin : `https://${SUPPORT_WEB}`)
  const resumeUrl = buildProposalUrl(origin, data.agentCode || 'DIRECT', data.apiResponse?.data?.ProposalNo || '')
  const qr = await QRCode.toDataURL(resumeUrl, {
    margin: 0,
    width: 256,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  })

  const members = [...(data.apiResponse?.data?.GroupMembers ?? [])].sort(
    (a, b) => a.travellerIndex - b.travellerIndex
  )

  if (members.length > 1) {
    // One proposal set per traveller, each starting on a fresh page with that
    // traveller's own proposal number. The QR/resume link stays on the principal's
    // number — member numbers cannot be resumed directly.
    quiet = true
    const prepared = members.map((m) => {
      const scoped = scopeQuotePDFDataForMember(data, m)
      const { heights } = renderQuote(scoped, logo, providerLogo, qr, resumeUrl, true, [])
      return { scoped, heights }
    })
    quiet = false

    let doc: jsPDF | undefined
    let proposalNo = ''
    const proposalNos: string[] = []
    for (const [i, p] of prepared.entries()) {
      const res = renderQuote(p.scoped, logo, providerLogo, qr, resumeUrl, false, p.heights, doc, i > 0)
      doc = res.doc
      if (!proposalNo) proposalNo = res.proposalNo
      proposalNos.push(res.proposalNo)
    }
    return { doc: doc!, heights: [], proposalNo, proposalNos }
  }

  quiet = true
  const { heights } = renderQuote(data, logo, providerLogo, qr, resumeUrl, true, [])
  quiet = false
  return renderQuote(data, logo, providerLogo, qr, resumeUrl, false, heights)
}

export async function generateQuotePDF(data: QuotePDFData) {
  const { doc, proposalNo, proposalNos } = await createQuotePDF(data)
  doc.save(
    proposalNos && proposalNos.length > 1
      ? `Travel-Insurance-Proposals-${proposalNos.length}-travellers.pdf`
      : `Travel-Insurance-Proposal-${proposalNo}.pdf`
  )
}

function renderQuote(
  data: QuotePDFData,
  logo: PdfImage | null,
  providerLogo: PdfImage | null,
  qr: string,
  resumeUrl: string,
  measuring: boolean,
  known: number[],
  existingDoc?: jsPDF,
  startOnNewPage = false
) {
  const { travelDetails, travelersInfo, apiResponse, planName, providerName, mainBenefits, addonBenefits, agentCode, taxes, limitsUnavailable } = data

  const doc = existingDoc ?? new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  if (startOnNewPage) doc.addPage()
  doc.setLineHeightFactor(LINE)
  // First page this render owns — footer numbering restarts per proposal set
  const firstPage = Math.max(1, doc.getNumberOfPages())
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const W = pageWidth - 2 * MARGIN
  const limitY = pageHeight - FOOTER_SPACE
  const innerX = MARGIN + PAD
  const innerW = W - 2 * PAD
  let y = TOP

  const font = (fs: number, style: 'normal' | 'bold', color: Rgb) => {
    doc.setFont('helvetica', style)
    doc.setFontSize(fs)
    doc.setTextColor(color[0], color[1], color[2])
  }
  const fill = (c: Rgb) => doc.setFillColor(c[0], c[1], c[2])
  const stroke = (c: Rgb, w: number) => {
    doc.setDrawColor(c[0], c[1], c[2])
    doc.setLineWidth(w)
  }
  const base = (top: number, fs: number) => top + fs * MM * 0.9
  const wrap = (text: string, w: number, fs: number, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(fs)
    return doc.splitTextToSize(text, w) as string[]
  }
  const ensure = (h: number) => {
    if (!measuring && y + h > limitY) {
      doc.addPage()
      y = TOP
    }
  }

  // ---------- derived data ----------
  const d = apiResponse?.data
  const explicitExpiry = d?.ExpiresAt ? new Date(d.ExpiresAt) : null
  const created = d?.ProposalDate ? new Date(d.ProposalDate) : null
  const now = created && !Number.isNaN(created.getTime()) ? created : new Date()
  const validUntil =
    explicitExpiry && !Number.isNaN(explicitExpiry.getTime())
      ? explicitExpiry
      : new Date(now.getTime() + PROPOSAL_VALIDITY_HOURS * 3600_000)
  const departure = new Date(travelDetails.departureDate)
  const returning = new Date(travelDetails.returnDate ?? travelDetails.departureDate)
  // Inclusive counting: departure and return days both count (Oct 14-21 = 8 days)
  const days = Math.max(1, differenceInCalendarDays(returning, departure) + 1)
  if (d?.TravelDays && d.TravelDays !== days && d.TravelDays !== days - 1) {
    logError(`Backend TravelDays (${d.TravelDays}) disagrees with inclusive day count (${days})`)
  }
  const departsOnOrBeforeIssue = differenceInCalendarDays(departure, new Date()) <= 0
  const proposalNo = d?.ProposalNo || 'N/A'
  if (!d?.ProposalNo) logError('Missing ProposalNo in full-quote response')

  const departureIso = toLocalIsoDate(travelDetails.departureDate)
  const { adults, children, total: travellerTotal } = countAdultsChildren(
    travelDetails.travellers ?? [],
    departureIso
  )
  const partyLabel = formatPartyType(travelDetails.partyType ?? 'individual')
  const counts = `${partyLabel} \u00b7 ${travellerTotal} ${travellerTotal === 1 ? 'traveller' : 'travellers'} (${travelerCounts(adults, children)})`
  const destinations =
    [...new Set(travelDetails.travelDetailList.map((t) => clean(countryLabel(t.TravelCountry))).filter(Boolean))].join(', ') || 'N/A'
  const origin = clean(countryLabel(travelDetails.travelDetailList[0]?.PlaceOfOrgin)) || 'N/A'
  const coverageAreaRaw = (travelDetails.travelDetailList[0]?.TravelCoverageArea || '').trim()
  const AREA_LABELS: Record<string, string> = { APAC: 'APAC', WORLD: 'Worldwide', SCHENGEN: 'Schengen', DOMESTIC: 'Domestic' }
  const coverageArea = coverageAreaRaw ? (AREA_LABELS[coverageAreaRaw.toUpperCase()] ?? titleCase(coverageAreaRaw)) : 'N/A'

  // Child-only trips have a separate adult holder who is not a traveller.
  const separateHolder = data.policyHolder ?? undefined
  const holder = separateHolder
    ? { ...separateHolder, hasBeneficiary: false, beneficiary: undefined }
    : getPrincipal(travelersInfo)
  const risks = d?.PolicyLobList?.[0]?.PolicyRiskList ?? []
  const travellers = risks.length
    ? risks.map((r) => {
        const age = r.Age || 0
        const adult = age > 0 ? age >= 18 : r.IsAdultTraveller === 'Y' || r.IsAdultTraveller === '1'
        return {
          name: normalizeCase(r.InsuredName || [r.FirstName, r.MiddleName, r.LastName].filter(Boolean).join(' ')),
          dob: fmtDate(r.DateOfBirth),
          age: r.Age ? String(r.Age) : 'N/A',
          type: adult ? 'Adult' : 'Child',
        }
      })
    : (travelersInfo ?? []).map((t, i) => ({
        name: fullName(t.firstName, t.middleName, t.lastName, t.suffix),
        dob: fmtDate(t.dateOfBirth),
        age: 'N/A',
        type: i < adults ? 'Adult' : 'Child',
      }))
  const holderName = holder ? fullName(holder.firstName, holder.middleName, holder.lastName, holder.suffix) : ''
  const sameAsTraveler = !separateHolder && !!holder && travellers.length === 1 && travellers[0].name.toLowerCase() === holderName.toLowerCase()
  const primaryTraveler = holderName || travellers[0]?.name || 'N/A'

  // ---------- document metadata / accessibility ----------
  doc.setProperties({
    title: `Travel Insurance Proposal ${proposalNo}`,
    subject: `Proposal for ${planName || 'travel insurance'}`,
    author: 'One Insurance',
    creator: 'One Insurance',
    keywords: 'travel insurance, proposal',
  })
  doc.setLanguage('en-US')
  doc.viewerPreferences({ DisplayDocTitle: true })

  // ---------- building blocks ----------
  const heights: number[] = []
  let cardIndex = -1
  let cardStart = 0

  const card = (title: string, body: () => void, pad = PAD) => {
    cardIndex++
    const contentH = known[cardIndex]
    if (!measuring && contentH !== undefined) {
      const total = contentH + pad * 2
      if (total <= limitY - TOP) ensure(total)
      else ensure(pad + lh(FS.title) + CARD_TITLE_GAP + 3) // tall card: at least its header must fit
      fill(CARD)
      stroke(CARD_BORDER, 0.26)
      doc.roundedRect(MARGIN, y, W, Math.min(total, limitY - y), 2, 2, 'FD')
    } else ensure(20)
    cardStart = y
    y += pad
    font(FS.title, 'bold', HEAD)
    doc.text(title, MARGIN + pad, base(y, FS.title))
    y += lh(FS.title) + CARD_TITLE_GAP
    body()
    heights[cardIndex] = y - cardStart - pad
    y += pad + GAP
  }

  const wrapHard = (text: string, w: number, fs: number, style: 'normal' | 'bold' = 'normal') => {
    const out: string[] = []
    wrap(text, w, fs, style).forEach((line) => {
      let rest = line
      while (rest && doc.getTextWidth(rest) > w) {
        let n = rest.length
        while (n > 1 && doc.getTextWidth(rest.slice(0, n)) > w) n--
        out.push(rest.slice(0, n))
        rest = rest.slice(n)
      }
      if (rest) out.push(rest)
    })
    return out
  }

  type Field = { label: string; value: string | string[]; full?: boolean }
  const GFS = { label: 7, value: 9, group: 7 }
  const ROW_GAP = 2
  const HPAD = 4

  const fieldGroup = (title: string, items: Field[], first: boolean, ix: number, iw: number) => {
    const items2 = items.filter((f) => (Array.isArray(f.value) ? f.value.length : f.value))
    if (!items2.length) return
    if (!first) {
      y += 1.6
      stroke(DIVIDER, 0.26)
      doc.line(ix, y, ix + iw, y)
      y += 1.6
    }
    ensure(lh(GFS.group) + 1.6 + lh(GFS.label) + lh(GFS.value))
    font(GFS.group, 'bold', HEAD)
    doc.text(title.toUpperCase(), ix, base(y, GFS.group), { charSpace: 0.3 })
    y += lh(GFS.group) + 1.4

    const colW = iw / 3
    const textW = (f: Field, full: boolean) => (full ? iw : colW - 4)
    const linesOf = (f: Field, full: boolean) =>
      (Array.isArray(f.value) ? f.value : [f.value]).flatMap((v) => wrapHard(v, textW(f, full), GFS.value))
    // Promote any half-width field that would not fit on one line to full width
    const sized = items2.map((f) => {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(GFS.value)
      const single = !Array.isArray(f.value) && doc.getTextWidth(f.value) <= colW - 4
      return { f, full: !!f.full || !(single || Array.isArray(f.value)) }
    })
    // Up to three short fields per row; long ones take a full-width row.
    const rows: { f: Field; full: boolean }[][] = []
    let cur: { f: Field; full: boolean }[] = []
    for (const c of sized) {
      if (c.full) {
        if (cur.length) rows.push(cur)
        cur = []
        rows.push([{ f: c.f, full: true }])
      } else {
        cur.push(c)
        if (cur.length === 3) rows.push(cur), (cur = [])
      }
    }
    if (cur.length) rows.push(cur)
    rows.forEach((row, ri) => {
      const prepared = row.map((c, k) => ({ ...c, lines: linesOf(c.f, c.full), x: ix + (c.full ? 0 : colW * k) }))
      const h = lh(GFS.label) + 0.3 + Math.max(...prepared.map((p) => p.lines.length)) * lh(GFS.value)
      ensure(h + (ri < rows.length - 1 ? ROW_GAP : 0))
      prepared.forEach((p) => {
        font(GFS.label, 'normal', MUTED)
        doc.text(p.f.label, p.x, base(y, GFS.label))
        font(GFS.value, 'normal', INK)
        doc.text(p.lines, p.x, base(y + lh(GFS.label) + 0.3, GFS.value))
      })
      y += h + (ri < rows.length - 1 ? ROW_GAP : 0)
    })
  }

  const table = (
    cols: { label: string; w: number; align?: Align }[],
    rows: { cells: string[]; bold?: boolean }[]
  ) => {
    const xs: number[] = []
    cols.reduce((x, c) => (xs.push(x), x + c.w), innerX)
    const drawCell = (text: string | string[], i: number, top: number, fs: number, style: 'normal' | 'bold', color: Rgb) => {
      const c = cols[i]
      font(fs, style, color)
      const x = c.align === 'right' ? xs[i] + c.w - 1 : xs[i] + 1
      doc.text(text, x, base(top, fs), { align: c.align ?? 'left' })
    }
    const hh = lh(FS.label) + CELL_PAD * 2
    const drawHeader = () => {
      cols.forEach((c, i) => drawCell(c.label.toUpperCase(), i, y + CELL_PAD, FS.label, 'bold', MUTED))
      y += hh
      stroke(HEAD_RULE, 0.26)
      doc.line(innerX, y, innerX + innerW, y)
    }
    ensure(hh + lh(FS.body) + CELL_PAD * 2)
    drawHeader()
    rows.forEach((r, ri) => {
      const wrapped = r.cells.map((t, i) => wrap(t, cols[i].w - 2, FS.body, r.bold ? 'bold' : 'normal'))
      const h = Math.max(...wrapped.map((l) => l.length)) * lh(FS.body) + CELL_PAD * 2
      const prevPages = doc.getNumberOfPages()
      ensure(h)
      if (doc.getNumberOfPages() > prevPages) {
        drawHeader()
      }
      wrapped.forEach((lines, i) => drawCell(lines, i, y + CELL_PAD, FS.body, r.bold ? 'bold' : 'normal', INK))
      y += h
      if (ri < rows.length - 1) {
        stroke(DIVIDER, 0.26)
        doc.line(innerX, y, innerX + innerW, y)
      }
    })
  }

  // ---------- HEADER ----------
  const logoH = 9
  if (logo) doc.addImage(logo.data, 'PNG', MARGIN, y, logoH * logo.aspect, logoH, 'logo', 'FAST')
  else {
    font(18, 'bold', HEAD)
    doc.text('UnoSure', MARGIN, y + 8)
  }
  const tagW = 22
  const tagH = 5
  const tagY = y + logoH + 2
  stroke(HEAD, 0.35)
  doc.roundedRect(MARGIN, tagY, tagW, tagH, 1, 1, 'S')
  font(FS.label, 'bold', HEAD)
  doc.text('PROPOSAL', MARGIN + tagW / 2, base(tagY + (tagH - lh(FS.label)) / 2 + 0.3, FS.label), { align: 'center' })

  const rx = MARGIN + W
  let hy = y
  font(FS.label, 'bold', MUTED)
  doc.text('PROPOSAL NO.', rx, base(hy, FS.label), { align: 'right' })
  hy += lh(FS.label)
  font(FS.ref, 'bold', INK)
  doc.text(proposalNo, rx, base(hy, FS.ref), { align: 'right' })
  hy += lh(FS.ref) + 1
  font(FS.body, 'normal', INK)
  doc.text(`Generated: ${fmtDateTimePHT(now)}`, rx, base(hy, FS.body), { align: 'right' })
  hy += lh(FS.body)
  doc.text(`Unpaid. Quote valid until: ${fmtDateTimePHT(validUntil)}`, rx, base(hy, FS.body), { align: 'right' })
  hy += lh(FS.body)
  if (agentCode && agentCode !== PRIMARY_AGENT_CODE) {
    doc.text(`Agent: ${agentCode}`, rx, base(hy, FS.body), { align: 'right' })
    hy += lh(FS.body)
  }

  y = Math.max(tagY + tagH, hy) + 2
  stroke(RULE, 0.5)
  doc.line(MARGIN, y, MARGIN + W, y)
  y += GAP

  // ---------- WARNING ----------
  if (departsOnOrBeforeIssue) {
    const msg = `Check your travel dates: departure (${fmtDate(departure)}) is on or before today (${fmtDate(new Date())}). Coverage may not be available for a trip that has already started.`
    const lines = wrap(msg, W - 2 * PAD - 6, FS.body, 'bold')
    const h = lines.length * lh(FS.body) + 2 * 2
    fill(WARN_BG)
    stroke(WARN_BORDER, 0.35)
    doc.roundedRect(MARGIN, y, W, h, 2, 2, 'FD')
    font(FS.body, 'bold', WARN_TEXT)
    doc.text('!', MARGIN + PAD, base(y + 2, FS.body))
    doc.text(lines, MARGIN + PAD + 4, base(y + 2, FS.body))
    y += h + GAP
  }

  // ---------- SUMMARY BAND ----------
  {
    const bp = 3.5
    const bandInner = W - 2 * bp
    const bx = MARGIN + bp
    const rxb = MARGIN + W - bp

    // ── Derived plan data ──────────────────────────────────────────────────
    const planTitle = clean(planName || 'Travel Insurance Plan')
    const planCode  = d?.CarrierPlanCode || d?.PlanCode
    const tripType  = travelDetails.isAnnualMultiTrip ? 'Annual multi-trip' : 'Single trip'
    // Sub-info: "Worldwide · Single trip · TRVL-WORLD-01" — plain text, body-sm, regular, secondary
    const subParts  = [coverageArea, tripType, planCode].filter(Boolean) as string[]
    const subLine   = subParts.join(' \u00b7 ')   // middle dot with single space each side

    // ── Logo box ──────────────────────────────────────────────────────────
    const logoBoxW = providerLogo ? 26 : 0
    const logoGap  = providerLogo ? 3 : 0

    // ── Zone widths ───────────────────────────────────────────────────────
    const rightW = 56
    const leftW  = bandInner - rightW - 6 - logoBoxW - logoGap
    const x0     = bx + logoBoxW + logoGap

    const planLines = wrap(planTitle, leftW, FS.plan, 'bold').slice(0, 2)
    const subLines  = subLine ? wrap(subLine, leftW, FS.min) : []

    // ── Height accounting ─────────────────────────────────────────────────
    const leftH  = lh(FS.label) + planLines.length * lh(FS.plan) + (subLines.length ? 1.5 + subLines.length * lh(FS.min) : 0)
    // Right: label + (PHP gap + amount) + caption
    // "PHP" sits on same baseline as amount; total height is label + amount line + caption
    const rightH = lh(FS.label) + lh(FS.total) + 1 + lh(FS.min)
    const topH   = Math.max(leftH, rightH, providerLogo ? logoBoxW * 0.5 : 0)

    // ── 3-column facts ─────────────────────────────────────────────────────
    // FIX 3: equal-width columns, secondary slot always reserved
    const cw = bandInner / 3
    // FIX 1: route arrow — Helvetica (WinAnsi) does not carry U+2192; draw it as a PDF vector
    // We store the two parts separately and draw the arrow glyph between them
    const routePart1 = origin
    const routePart2 = destinations
    // Wrap the full route string using a plain ASCII proxy to get break-point, then replace
    const routeFull  = `${routePart1} -> ${routePart2}`
    const routeWrapped = wrap(routeFull, cw - 3, FS.body, 'bold').slice(0, 2)
    // Restore the arrow display text (we will draw the arrow as vector, so keep placeholder)

    const facts: { label: string; primary: string[]; secondary: string }[] = [
      {
        label: 'Route',
        primary: routeWrapped.map((l) => l.replace('->', '\u2192')),  // restore Unicode for display
        secondary: '',  // slot reserved for column alignment
      },
      {
        label: 'Travel dates',
        primary: [`${fmtDate(departure)} \u2013 ${fmtDate(returning)}`],
        secondary: `${days} ${days === 1 ? 'day' : 'days'} (inclusive)`,
      },
      {
        label: 'Traveller',
        primary: wrap(primaryTraveler, cw - 3, FS.body, 'bold').slice(0, 2),
        secondary: counts,
      },
    ]
    const maxPrimaryLines = Math.max(...facts.map((f) => f.primary.length))
    const factsH = lh(FS.label) + maxPrimaryLines * lh(FS.body) + lh(FS.body) + 0.6

    const h = bp + topH + 2.5 + factsH + bp

    // ── Draw band background ──────────────────────────────────────────────
    fill(BAND_BG)
    stroke(BAND_BORDER, 0.4)
    doc.roundedRect(MARGIN, y, W, h, 2.5, 2.5, 'FD')

    const y0 = y + bp

    // ── Logo box ──────────────────────────────────────────────────────────
    if (providerLogo) {
      const boxH = Math.min(topH, 11)
      fill(WHITE)
      stroke(BAND_BORDER, 0.3)
      doc.roundedRect(bx, y0, logoBoxW, boxH, 1.5, 1.5, 'FD')
      const maxLW = logoBoxW - 4
      const maxLH = boxH - 3
      const lw  = Math.min(maxLW, maxLH * providerLogo.aspect)
      const lhh = lw / providerLogo.aspect
      doc.addImage(providerLogo.data, 'PNG', bx + (logoBoxW - lw) / 2, y0 + (boxH - lhh) / 2, lw, lhh, 'provider', 'FAST')
    }

    // ── Plan label + plan name ────────────────────────────────────────────
    font(FS.label, 'bold', MUTED)
    doc.text('PLAN', x0, base(y0, FS.label))
    font(FS.ref, 'bold', INK)
    // Draw plan name lines individually (avoids jsPDF array mode letter-spacing)
    planLines.forEach((line, li) => {
      doc.text(line, x0, base(y0 + lh(FS.label) + li * lh(FS.plan), FS.plan))
    })

    // ── Sub-info (plain text, FS.min, regular, MUTED) ─────────────────────
    if (subLines.length) {
      font(FS.min, 'normal', MUTED)
      subLines.forEach((line, li) => {
        doc.text(line, x0, base(y0 + lh(FS.label) + planLines.length * lh(FS.plan) + 1.5 + li * lh(FS.min), FS.min))
      })
    }

    // ── Total premium (right zone) ────────────────────────────────────────
    // FIX 2: PHP + amount share one baseline; gap = PAD/3 (≈1.4 mm)
    font(FS.label, 'bold', MUTED)
    doc.text('TOTAL PREMIUM', rxb, base(y0, FS.label), { align: 'right' })

    const premium = d?.DuePremium || d?.GrossPremium || 0
    if (!premium) logError('Missing GrossPremium/DuePremium in full-quote response')

    const amountFull = money(premium)                     // "PHP 1,234.56"
    const amountNum  = amountFull.replace(/^PHP\s*/, '')  // "1,234.56"
    const amountY    = y0 + lh(FS.label)
    // Single shared baseline for both "PHP" label and the large number
    const amountBaseline = base(amountY, FS.total)

    // Measure both pieces at their respective sizes before drawing
    font(FS.total, 'bold', HEAD)
    const amtNumW = doc.getTextWidth(amountNum)
    font(FS.body, 'bold', MUTED)
    const phpW = doc.getTextWidth('PHP')
    const phpGap = PAD / 3  // spacing-xs token equivalent: ~1.4 mm

    // Draw: amount right-edge at rxb; "PHP" immediately left with phpGap
    font(FS.total, 'bold', HEAD)
    doc.text(amountNum, rxb, amountBaseline, { align: 'right' })
    font(FS.body, 'bold', MUTED)
    doc.text('PHP', rxb - amtNumW - phpGap - phpW, amountBaseline)

    font(FS.min, 'normal', MUTED)
    doc.text('Includes taxes and fees', rxb, base(amountY + lh(FS.total) + 0.6, FS.min), { align: 'right' })

    // ── Divider ───────────────────────────────────────────────────────────
    const ly = y0 + topH + 1.25
    stroke(BAND_BORDER, 0.4)
    doc.line(bx, ly, rxb, ly)

    // ── 3-column facts ────────────────────────────────────────────────────
    // FIX 1 + FIX 3: draw each line individually (no array mode), equal columns, secondary slot reserved
    facts.forEach((f, i) => {
      const fx = bx + cw * i

      // Label: overline, bold, uppercase, tracked — these styles belong to LABEL ONLY
      font(FS.label, 'bold', MUTED)
      doc.text(f.label.toUpperCase(), fx, base(ly + 1.25, FS.label))

      // Primary value: body, bold, high-contrast — normal letter-spacing (draw as plain strings)
      font(FS.body, 'bold', INK)
      f.primary.forEach((line, li) => {
        // FIX 1: for Route, replace ASCII proxy '->'' with a vector arrow drawn inline
        if (f.label === 'Route' && line.includes('\u2192')) {
          // Split on the arrow and draw each part + a vector arrow between them
          const parts = line.split('\u2192')
          const part1 = parts[0].trimEnd()
          const part2 = (parts[1] || '').trimStart()
          const baseY = base(ly + 1.25 + lh(FS.label) + li * lh(FS.body), FS.body)
          const p1w   = doc.getTextWidth(part1)
          // Arrow geometry: a short horizontal line + a small arrowhead, vertically centered on text cap-height
          const arrowGap  = 1.2       // gap between text and arrow shaft
          const arrowLen  = 3.0       // shaft length
          const arrowHead = 0.9       // arrowhead half-height
          const arrowCapH = FS.body * MM * 0.55  // approx cap-height center above baseline
          const ax  = fx + p1w + arrowGap
          const ay  = baseY - arrowCapH
          stroke(INK, 0.4)
          doc.line(ax, ay, ax + arrowLen, ay)
          // arrowhead (two lines forming a >)
          doc.line(ax + arrowLen, ay, ax + arrowLen - arrowHead, ay - arrowHead)
          doc.line(ax + arrowLen, ay, ax + arrowLen - arrowHead, ay + arrowHead)
          // draw part1 and part2 as plain text
          doc.text(part1, fx, baseY)
          if (part2) doc.text(part2, ax + arrowLen + arrowGap, baseY)
        } else {
          doc.text(line, fx, base(ly + 1.25 + lh(FS.label) + li * lh(FS.body), FS.body))
        }
      })

      // Secondary line: regular, MUTED — slot always reserved (empty string still occupies height)
      const secY = ly + 1.25 + lh(FS.label) + maxPrimaryLines * lh(FS.body)
      font(FS.body, 'normal', MUTED)
      if (f.secondary) doc.text(f.secondary, fx, base(secY, FS.body))
    })

    y += h + GAP
  }

  // ---------- POLICYHOLDER / TRAVELERS ----------
  if (holder) {
    const idLabel = PH_ID_TYPES[holder.idType as keyof typeof PH_ID_TYPES] ?? holder.idType
    const beneficiary = holder.hasBeneficiary ? holder.beneficiary : undefined
    card(
      sameAsTraveler ? 'Policyholder & Traveller' : 'Policyholder',
      () => {
        const ix = MARGIN + HPAD
        const iw = W - 2 * HPAD
        fieldGroup(
          'Personal',
          [
            { label: 'Full name', value: holderName },
            { label: 'Date of birth', value: fmtDate(holder.dateOfBirth) },
            { label: 'Gender', value: holder.gender === 'M' ? 'Male' : holder.gender === 'F' ? 'Female' : '' },
          ],
          true,
          ix,
          iw
        )
        fieldGroup(
          'Contact',
          [
            { label: 'Mobile', value: formatPhone(holder.mobileNumber) },
            { label: 'Email', value: clean(holder.email || '') },
            { label: 'Address', value: formatAddress(holder.address).join(', '), full: true },
          ],
          false,
          ix,
          iw
        )
        fieldGroup(
          'Identity & travel documents',
          [{ label: 'Government ID', value: maskedId(idLabel, holder.idNumber) }],
          false,
          ix,
          iw
        )
        if (beneficiary?.firstName)
          fieldGroup(
            'Beneficiary',
            [
              { label: 'Name', value: fullName(beneficiary.firstName, beneficiary.middleName, beneficiary.lastName) },
              { label: 'Relationship', value: normalizeCase(beneficiary.relationship) },
            ],
            false,
            ix,
            iw
          )
      },
      HPAD
    )
  }

  const proposalByTraveller = new Map(
    (d?.GroupMembers ?? []).map((m) => [m.travellerIndex, m.proposalNo])
  )
  if (!sameAsTraveler && travellers.length > 0) {
    card('Travellers', () => {
      const w = [10, innerW - 10 - 24 - 36 - 16, 24, 36, 16]
      table(
        [
          { label: '#', w: w[0] },
          { label: 'Name', w: w[1] },
          { label: 'Type', w: w[2] },
          { label: 'Date of birth', w: w[3] },
          { label: 'Age', w: w[4], align: 'right' },
        ],
        travellers
          .map((t, i) => ({
            t,
            i,
            displayNo: travelDetails.travellers?.[i]?.displayIndex ?? i + 1,
          }))
          .sort((a, b) => a.displayNo - b.displayNo)
          .map(({ t, i, displayNo }) => {
            const info = travelersInfo?.[i]
            const addonText = info?.selectedAddons?.length
              ? ` · Add-ons: ${info.selectedAddons.join(', ')}`
              : ''
            const leadSuffix = i === 0 ? ' (Principal)' : ''
            const memberNo = proposalByTraveller.get(i)
            const nameCell = memberNo
              ? `${t.name}${leadSuffix}${addonText}\nProposal ${memberNo}`
              : `${t.name}${leadSuffix}${addonText}`
            return {
              cells: [
                String(displayNo),
                nameCell,
                t.type,
                t.dob,
                t.age,
              ],
            }
          })
      )
    })
  }

  const otherBeneficiaries = (travelersInfo ?? []).filter((t) => t !== holder && t.hasBeneficiary && t.beneficiary?.firstName)
  if (otherBeneficiaries.length > 0) {
    card('Other travellers\u2019 beneficiaries', () => {
      const w = [innerW * 0.35, innerW * 0.4, innerW * 0.25]
      table(
        [
          { label: 'Traveller', w: w[0] },
          { label: 'Beneficiary', w: w[1] },
          { label: 'Relationship', w: w[2] },
        ],
        otherBeneficiaries.map((t) => ({
          cells: [
            fullName(t.firstName, t.middleName, t.lastName, t.suffix),
            fullName(t.beneficiary.firstName, t.beneficiary.middleName, t.beneficiary.lastName),
            normalizeCase(t.beneficiary.relationship),
          ],
        }))
      )
    })
  }

  // ---------- PREMIUM ----------
  card('Premium Summary', () => {
    const gross = d?.DuePremium || d?.GrossPremium || 0
    const before = d?.BeforeVatPremium || gross
    const lgt = d?.LGT || 0
    const taxTotal = Math.max(0, gross - before - lgt)
    const groupMembers = d?.GroupMembers ?? []
    const isMalayanGroup = groupMembers.length > 1 && travelDetails.partyType === 'individual'
    const policyLabel = isMalayanGroup
      ? `${groupMembers.length} policies, paid once`
      : travelDetails.partyType === 'individual'
        ? travellerTotal >= 2
          ? '1 shared policy'
          : '1 policy'
        : `One policy for ${travellerTotal} travellers`

    const rows: { cells: string[]; bold?: boolean }[] = []

    if (isMalayanGroup) {
      groupMembers
        .map((m) => ({
          m,
          displayNo: travelDetails.travellers?.[m.travellerIndex]?.displayIndex ?? m.travellerIndex + 1,
        }))
        .sort((a, b) => a.displayNo - b.displayNo)
        .forEach(({ m, displayNo }) => {
          const name =
            travellers[m.travellerIndex]?.name ||
            `Traveller ${displayNo}`
          const leadTag = m.travellerIndex === 0 ? ' (Principal)' : ''
          rows.push({
            cells: [`${name}${leadTag} · ${m.proposalNo}`, money(Number(m.premium) || 0)],
          })
        })
    } else {
      rows.push({ cells: [`Base premium \u00b7 ${counts}`, money(before)] })
    }

    if (lgt > 0.005) rows.push({ cells: ['Local government tax', money(lgt)] })
    if (taxTotal <= 0.005) rows.push({ cells: ['Taxes & fees', 'Included in premium'] })
    else {
      const named: [string, number][] = [
        ['Premium tax', toNum(taxes?.premiumTax)],
        ['Documentary stamp tax (DST)', toNum(taxes?.stampDuty)],
      ]
      const namedSum = named.reduce((s, [, v]) => s + v, 0)
      if (namedSum > 0.005 && namedSum <= taxTotal + 0.01) {
        named.filter(([, v]) => v > 0.005).forEach(([l, v]) => rows.push({ cells: [l, money(v)] }))
        const other = taxTotal - namedSum
        if (other > 0.005) rows.push({ cells: ['Other taxes & fees', money(other)] })
      } else {
        if (namedSum > taxTotal + 0.01) logError(`Tax components (${namedSum}) exceed computed taxes (${taxTotal})`)
        rows.push({ cells: ['Taxes & fees (VAT, DST, other)', money(taxTotal)] })
      }
    }
    rows.push({ cells: [`Total premium (${policyLabel})`, money(gross)], bold: true })
    if (groupMembers.length > 1 && !isMalayanGroup) {
      rows.push({
        cells: ['Policy references', groupMembers.map((m) => m.proposalNo).join(', ')],
      })
    }
    table(
      [
        { label: 'Description', w: innerW - 50 },
        { label: 'Amount', w: 50, align: 'right' },
      ],
      rows
    )
  })

  // ---------- Benefits, information, resume (flows straight on — no forced page break) ----------
  const groups = buildBenefitGroups(mainBenefits ?? [], addonBenefits ?? [], limitsUnavailable)

  if (groups.length > 0) {
    card('Benefits Summary', () => {
      const blocks = groups.map((g) => ({ label: g.label, rows: g.rows.map((r) => ({ name: r.name, limit: r.limit })) }))
      const h = layoutBenefitColumns(doc, blocks, { x: innerX, y, w: innerW, draw: false })
      ensure(h)
      layoutBenefitColumns(doc, blocks, { x: innerX, y, w: innerW, draw: true })
      y += h
    })
  } else logError('No benefits available for this plan; Benefits Summary omitted')

  card('Important Information', () => {
    const gutter = 6
    const colW = (innerW - gutter) / 2
    const exclusions = [
      'Pre-existing medical conditions, unless expressly covered by the plan.',
      'Injuries from hazardous or professional sports and activities not listed in the plan.',
      'Losses arising from war, riots, or other events the insurer excludes.',
      'Claims caused by intentional acts, illegal activity, or travel against medical advice.',
    ]
    const claims = [
      'Contact One Insurance support as soon as possible after an incident.',
      'Keep receipts and any medical, police, or airline reports.',
      'Quote your proposal or policy number when you file the claim.',
    ]
    const colLines = (items: string[]) => items.map((t) => wrap(t, colW - 4, FS.body))
    const ex = colLines(exclusions)
    const cl = colLines(claims)
    const count = (l: string[][]) => l.reduce((s, a) => s + a.length, 0) * lh(FS.body) + l.length * 0.6
    const colsH = lh(FS.label) + 0.8 + Math.max(count(ex), count(cl))

    const qrSize = 20
    const textW = innerW - qrSize - 6
    const contactLines = wrap(`Emergency & support: ${SUPPORT_PHONE}  \u00b7  ${SUPPORT_EMAIL}`, textW, FS.body, 'bold')
    const lead = wrap('Scan the QR code or open the link to review this proposal and pay online:', textW, FS.body)
    const linkLines = wrap(resumeUrl, textW, FS.body)
    const refLines = wrap(`Proposal number: ${proposalNo}`, textW, FS.body, 'bold')
    const textH = [contactLines, lead, linkLines, refLines].reduce((s, l) => s + l.length * lh(FS.body), 0) + 2
    const ctaH = Math.max(qrSize, textH)
    const noteLines = wrap(
      'Exclusions shown are a summary. The insurer\u2019s policy wording lists all exclusions and prevails. The insurer\u2019s own assistance line is printed on your policy documents once issued.',
      innerW,
      FS.min
    )
    const h = colsH + 2 + 2 + ctaH + 1.5 + noteLines.length * lh(FS.min)
    ensure(h)

    const drawCol = (label: string, lines: string[][], x: number) => {
      font(FS.label, 'bold', MUTED)
      doc.text(label, x, base(y, FS.label))
      let cy = y + lh(FS.label) + 0.8
      lines.forEach((l) => {
        font(FS.body, 'normal', INK)
        doc.text('\u2022', x, base(cy, FS.body))
        doc.text(l, x + 4, base(cy, FS.body))
        cy += l.length * lh(FS.body) + 0.6
      })
    }
    drawCol('KEY EXCLUSIONS (SUMMARY)', ex, innerX)
    drawCol('HOW TO CLAIM', cl, innerX + colW + gutter)

    let cy = y + colsH + 2
    stroke(DIVIDER, 0.26)
    doc.line(innerX, cy, innerX + innerW, cy)
    cy += 2
    font(FS.body, 'bold', HEAD)
    doc.text(contactLines, innerX, base(cy, FS.body))
    let ty = cy + contactLines.length * lh(FS.body) + 1
    font(FS.body, 'normal', INK)
    doc.text(lead, innerX, base(ty, FS.body))
    ty += lead.length * lh(FS.body)
    font(FS.body, 'normal', INK)
    linkLines.forEach((l, i) => {
      if (!measuring) doc.textWithLink(l, innerX, base(ty + i * lh(FS.body), FS.body), { url: resumeUrl })
    })
    ty += linkLines.length * lh(FS.body) + 1
    font(FS.body, 'bold', INK)
    doc.text(refLines, innerX, base(ty, FS.body))
    doc.addImage(qr, 'PNG', innerX + innerW - qrSize, cy, qrSize, qrSize, 'qr')
    cy += ctaH + 1.5
    font(FS.min, 'normal', MUTED)
    doc.text(noteLines, innerX, base(cy, FS.min))
    y += h
  })

  // ---------- FOOTER (every page of this proposal set) ----------
  const total = doc.getNumberOfPages()
  const setSize = total - firstPage + 1
  for (let i = firstPage; i <= total; i++) {
    doc.setPage(i)
    const top = pageHeight - FOOTER_SPACE + FOOTER_OFFSET
    stroke(RULE, 0.4)
    doc.line(MARGIN, top, MARGIN + W, top)
    const lines = wrap(DISCLAIMER, W, FS.min)
    font(FS.min, 'normal', MUTED)
    doc.text(lines, MARGIN, base(top + 1.5, FS.min))
    const fy = top + 1.5 + lines.length * lh(FS.min) + 0.8
    const left = [
      `${SUPPORT_EMAIL}`,
      SUPPORT_PHONE,
      SUPPORT_WEB,
      agentCode && agentCode !== PRIMARY_AGENT_CODE ? `Agent: ${agentCode}` : '',
      `Proposal ${proposalNo}`,
    ]
      .filter(Boolean)
      .join('  |  ')
    doc.text(left, MARGIN, base(fy, FS.min))
    doc.text(`Page ${i - firstPage + 1} of ${setSize}`, MARGIN + W, base(fy, FS.min), { align: 'right' })
  }

  return { doc, heights, proposalNo }
}
