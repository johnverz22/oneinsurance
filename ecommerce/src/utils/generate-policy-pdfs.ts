import { jsPDF } from 'jspdf'
import {
  BAND_BG,
  BAND_BORDER,
  RULE,
  CARD,
  CARD_BORDER,
  CARD_TITLE_GAP,
  DIVIDER,
  FOOTER_OFFSET,
  FOOTER_SPACE,
  FS,
  GAP,
  INK,
  HEAD,
  MARGIN,
  MM,
  MUTED,
  PAD,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  SUPPORT_WEB,
  WHITE,
  clean,
  layoutBenefitColumns,
  lh,
  loadImage,
  TOP,
  money,
  type PdfImage,
  type Rgb,
} from '@/utils/generate-quote-pdf'

export interface PolicyTravellerDoc {
  name: string
  ageGroup: string
  certificateNumber?: string | null
  isLead?: boolean
}

export interface PolicyPaymentDoc {
  reference: string
  total: number
  paidAt: string
  method: string
}

export interface PolicyGroupDoc {
  policies: {
    policyNo: string
    premium: number
    travellerName: string
  }[]
  total: number
}

export interface PolicyDocData {
  policyNo: string
  proposalNo: string
  /** All proposal numbers on a shared receipt (N travellers = N policies). Falls back to proposalNo. */
  proposalNos?: string[]
  certificateNumbers?: string[]
  planName: string
  insurer: string
  insurerLogoUrl?: string | null
  route: string
  dates: string
  duration: string
  travellers: string | PolicyTravellerDoc[]
  recipient: string
  groups: { title: string; rows: { label: string; value: string }[] }[]
  /** Per-policy premium (defaults to payment.total when omitted) */
  premium?: number
  payment?: PolicyPaymentDoc
  group?: PolicyGroupDoc
  /** @deprecated Legacy flat payment fields kept for compatibility with single-policy page */
  paymentRef?: string
  total?: number
  paidAt?: string
  method?: string
}

type Row = { label: string; value: string; bold?: boolean }
type Field = { label: string; value: string; full?: boolean }

const PAGE_W = 210
const PAGE_H = 297
const W = PAGE_W - MARGIN * 2
const LIMIT_Y = PAGE_H - FOOTER_SPACE
const INNER_X = MARGIN + PAD
const INNER_W = W - 2 * PAD
const VALUE_FS = 9
const LABEL_FS = 7
const ROW_GAP = 2

class Writer {
  doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  y = TOP

  constructor(
    private tag: string,
    private refLabel: string,
    private refValue: string,
    private generated: string,
    private logo: PdfImage | null,
    private footerNote: string,
    private providerLogo: PdfImage | null = null,
  ) {
    this.doc.setLineHeightFactor(1.3)
    this.header()
  }

  private font(fs: number, bold: boolean, color: Rgb) {
    this.doc.setFont('helvetica', bold ? 'bold' : 'normal')
    this.doc.setFontSize(fs)
    this.doc.setTextColor(...color)
  }

  private base = (top: number, fs: number) => top + fs * MM * 0.9

  private wrap(text: string, w: number, fs: number, bold = false) {
    this.doc.setFont('helvetica', bold ? 'bold' : 'normal')
    this.doc.setFontSize(fs)
    return this.doc.splitTextToSize(clean(text) || '-', w) as string[]
  }

  private ensure(h: number) {
    if (this.y + h > LIMIT_Y) {
      this.doc.addPage()
      this.y = TOP
    }
  }

  private header() {
    const d = this.doc
    const logoH = 9
    if (this.logo) d.addImage(this.logo.data, 'PNG', MARGIN, this.y, logoH * this.logo.aspect, logoH, 'logo', 'FAST')
    else {
      this.font(18, true, HEAD)
      d.text('UnoSure', MARGIN, this.y + 8)
    }
    const tagH = 5
    const tagY = this.y + logoH + 2
    this.font(FS.label, true, HEAD)
    const tagW = d.getTextWidth(this.tag.toUpperCase()) + 8
    d.setDrawColor(...HEAD)
    d.setLineWidth(0.35)
    d.roundedRect(MARGIN, tagY, tagW, tagH, 1, 1, 'S')
    d.text(this.tag.toUpperCase(), MARGIN + tagW / 2, this.base(tagY + (tagH - lh(FS.label)) / 2 + 0.3, FS.label), { align: 'center' })

    const rx = MARGIN + W
    let hy = this.y
    this.font(FS.label, true, MUTED)
    d.text(this.refLabel.toUpperCase(), rx, this.base(hy, FS.label), { align: 'right' })
    hy += lh(FS.label)
    this.font(FS.ref, true, INK)
    d.text(clean(this.refValue), rx, this.base(hy, FS.ref), { align: 'right' })
    hy += lh(FS.ref) + 1
    this.font(FS.body, false, INK)
    d.text(`Generated: ${clean(this.generated)}`, rx, this.base(hy, FS.body), { align: 'right' })
    hy += lh(FS.body)

    this.y = Math.max(tagY + tagH, hy) + 2
    d.setDrawColor(...RULE)
    d.setLineWidth(0.5)
    d.line(MARGIN, this.y, MARGIN + W, this.y)
    this.y += GAP
  }

  band(plan: string, sub: string, totalLabel: string, total: string, totalNote: string, facts: { label: string; value: string }[]) {
    const d = this.doc
    const bp = 3.5
    const inner = W - 2 * bp
    const bx = MARGIN + bp
    const rxb = MARGIN + W - bp

    // ── Layout widths ────────────────────────────────────────────────────
    const rightW = 56
    const logoBoxW = this.providerLogo ? 26 : 0
    const logoGap  = this.providerLogo ? 3 : 0
    const leftW    = inner - rightW - 6 - logoBoxW - logoGap
    const x0       = bx + logoBoxW + logoGap

    // ── Plan name + sub-info ─────────────────────────────────────────────
    const planLines = this.wrap(plan, leftW, FS.plan, true).slice(0, 2)
    const subLines  = sub ? this.wrap(sub, leftW, FS.min) : []

    // ── Height accounting ────────────────────────────────────────────────
    const leftH  = lh(FS.label) + planLines.length * lh(FS.plan) + (subLines.length ? 1.5 + subLines.length * lh(FS.min) : 0)
    const rightH = lh(FS.label) + lh(FS.total) + 1 + lh(FS.min)
    const topH   = Math.max(leftH, rightH, this.providerLogo ? logoBoxW * 0.5 : 0)

    // ── Facts columns ────────────────────────────────────────────────────
    const cw = inner / facts.length
    // For route facts: wrap using ASCII proxy to avoid U+2192 font issue
    const factPrimary = facts.map((f) => {
      const isRoute = f.label.toLowerCase() === 'route'
      const text = isRoute ? f.value.replace(/\s*->\s*/g, ' -> ') : f.value
      return this.wrap(text, cw - 3, FS.body, true).slice(0, 2)
    })
    const maxPrimaryLines = Math.max(...factPrimary.map((l) => l.length))
    const factsH = lh(FS.label) + maxPrimaryLines * lh(FS.body) + 0.6

    const h = bp + topH + 2.5 + factsH + bp
    this.ensure(h)
    const y0 = this.y + bp

    // ── Band background (pale green + border) ───────────────────────────
    d.setFillColor(...BAND_BG)
    d.setDrawColor(...BAND_BORDER)
    d.setLineWidth(0.4)
    d.roundedRect(MARGIN, this.y, W, h, 2.5, 2.5, 'FD')

    // ── Logo box ─────────────────────────────────────────────────────────
    if (this.providerLogo) {
      const boxH = Math.min(topH, 11)
      d.setFillColor(...WHITE)
      d.setDrawColor(...BAND_BORDER)
      d.setLineWidth(0.3)
      d.roundedRect(bx, y0, logoBoxW, boxH, 1.5, 1.5, 'FD')
      const lw  = Math.min(logoBoxW - 4, (boxH - 3) * this.providerLogo.aspect)
      const lhh = lw / this.providerLogo.aspect
      d.addImage(this.providerLogo.data, 'PNG', bx + (logoBoxW - lw) / 2, y0 + (boxH - lhh) / 2, lw, lhh, 'provider', 'FAST')
    }

    // ── Plan label + plan name (each line drawn individually) ────────────
    this.font(FS.label, true, MUTED)
    d.text('PLAN', x0, this.base(y0, FS.label))
    this.font(FS.plan, true, INK)
    planLines.forEach((line, li) => {
      d.text(line, x0, this.base(y0 + lh(FS.label) + li * lh(FS.plan), FS.plan))
    })

    // ── Sub-info (plain text, FS.min, regular, MUTED) ────────────────────
    if (subLines.length) {
      this.font(FS.min, false, MUTED)
      subLines.forEach((line, li) => {
        d.text(line, x0, this.base(y0 + lh(FS.label) + planLines.length * lh(FS.plan) + 1.5 + li * lh(FS.min), FS.min))
      })
    }

    // ── Total premium (right zone) ────────────────────────────────────────
    // Label
    this.font(FS.label, true, MUTED)
    d.text(totalLabel.toUpperCase(), rxb, this.base(y0, FS.label), { align: 'right' })

    // Amount: strip "PHP " prefix from total string, draw "PHP" separately at FS.body
    const amountNum  = clean(total).replace(/^PHP\s*/i, '')
    const amountY    = y0 + lh(FS.label)
    const amountBaseline = this.base(amountY, FS.total)

    this.font(FS.total, true, HEAD)
    const amtNumW = d.getTextWidth(amountNum)
    this.font(FS.body, true, MUTED)
    const phpW   = d.getTextWidth('PHP')
    const phpGap = PAD / 3  // ~1.4 mm spacing-xs

    this.font(FS.total, true, HEAD)
    d.text(amountNum, rxb, amountBaseline, { align: 'right' })
    this.font(FS.body, true, MUTED)
    d.text('PHP', rxb - amtNumW - phpGap - phpW, amountBaseline)

    this.font(FS.min, false, MUTED)
    d.text(clean(totalNote), rxb, this.base(amountY + lh(FS.total) + 0.6, FS.min), { align: 'right' })

    // ── Divider ───────────────────────────────────────────────────────────
    const ly = y0 + topH + 1.25
    d.setDrawColor(...BAND_BORDER)
    d.setLineWidth(0.4)
    d.line(bx, ly, rxb, ly)

    // ── Facts columns ─────────────────────────────────────────────────────
    facts.forEach((f, i) => {
      const fx = bx + cw * i
      const isRoute = f.label.toLowerCase() === 'route'

      // Label: overline, bold, uppercase
      this.font(FS.label, true, MUTED)
      d.text(f.label.toUpperCase(), fx, this.base(ly + 1.25, FS.label))

      // Primary lines: each drawn as a plain string to avoid jsPDF array letter-spacing
      this.font(FS.body, true, INK)
      factPrimary[i].forEach((line, li) => {
        const baseY = this.base(ly + 1.25 + lh(FS.label) + li * lh(FS.body), FS.body)
        if (isRoute && line.includes('->')) {
          // Draw vector arrow between route parts
          const parts  = line.split('->')
          const part1  = parts[0].trimEnd()
          const part2  = (parts[1] || '').trimStart()
          const p1w    = d.getTextWidth(part1)
          const arrowGap  = 1.2
          const arrowLen  = 3.0
          const arrowHead = 0.9
          const arrowCapH = FS.body * MM * 0.55
          const ax = fx + p1w + arrowGap
          const ay = baseY - arrowCapH
          d.setDrawColor(...INK)
          d.setLineWidth(0.4)
          d.line(ax, ay, ax + arrowLen, ay)
          d.line(ax + arrowLen, ay, ax + arrowLen - arrowHead, ay - arrowHead)
          d.line(ax + arrowLen, ay, ax + arrowLen - arrowHead, ay + arrowHead)
          d.text(part1, fx, baseY)
          if (part2) d.text(part2, ax + arrowLen + arrowGap, baseY)
        } else {
          d.text(line, fx, baseY)
        }
      })

      // Secondary slot always reserved for alignment (no secondary in policy band, but keep space)
      // No secondary value in this band — slot is implicitly reserved by maxPrimaryLines offset
    })

    this.y += h + GAP
  }

  private cardBg(top: number, h: number) {
    this.doc.setFillColor(...CARD)
    this.doc.setDrawColor(...CARD_BORDER)
    this.doc.setLineWidth(0.26)
    this.doc.roundedRect(MARGIN, top, W, h, 2, 2, 'FD')
  }

  private title(text: string, cont: boolean) {
    this.font(FS.title, true, HEAD)
    this.doc.text(cont ? `${text} (continued)` : text, INNER_X, this.base(this.y, FS.title))
    this.y += lh(FS.title) + CARD_TITLE_GAP
  }

  private card(title: string, heights: number[], draw: (i: number) => void) {
    const titleH = lh(FS.title) + CARD_TITLE_GAP
    let i = 0
    let cont = false
    while (i < heights.length) {
      this.ensure(PAD * 2 + titleH + heights[i])
      let end = i
      let used = PAD * 2 + titleH
      while (end < heights.length && this.y + used + heights[end] <= LIMIT_Y) used += heights[end++]
      if (end === i) end = i + 1
      this.cardBg(this.y, used)
      this.y += PAD
      this.title(title, cont)
      for (let k = i; k < end; k++) draw(k)
      this.y += PAD + GAP
      i = end
      cont = true
      if (i < heights.length) {
        this.doc.addPage()
        this.y = TOP
      }
    }
  }

  fields(title: string, items: Field[]) {
    const list = items.filter((f) => f.value)
    if (!list.length) return
    const colW = INNER_W / 2
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(VALUE_FS)
    const sized = list.map((f) => ({ f, full: !!f.full || this.doc.getTextWidth(clean(f.value)) > colW - 6 }))
    const rows: { f: Field; full: boolean }[][] = []
    for (let i = 0; i < sized.length; i++) {
      const cur = sized[i]
      const nxt = sized[i + 1]
      if (!cur.full && nxt && !nxt.full) rows.push([cur, nxt]), i++
      else rows.push([{ f: cur.f, full: true }])
    }
    const prepared = rows.map((row) =>
      row.map((c, k) => ({ ...c, lines: this.wrap(c.f.value, c.full ? INNER_W : colW - 6, VALUE_FS), x: INNER_X + (c.full ? 0 : colW * k) })),
    )
    const heights = prepared.map((r) => lh(LABEL_FS) + 0.3 + Math.max(...r.map((p) => p.lines.length)) * lh(VALUE_FS) + ROW_GAP)
    this.card(title, heights, (i) => {
      prepared[i].forEach((p) => {
        this.font(LABEL_FS, false, MUTED)
        this.doc.text(p.f.label, p.x, this.base(this.y, LABEL_FS))
        this.font(VALUE_FS, false, INK)
        this.doc.text(p.lines, p.x, this.base(this.y + lh(LABEL_FS) + 0.3, VALUE_FS))
      })
      this.y += heights[i]
    })
  }

  table(title: string, head: [string, string], items: Row[]) {
    if (!items.length) return
    const valueW = 62
    const labelW = INNER_W - valueW - 4
    const prepared = items.map((r) => ({
      r,
      left: this.wrap(r.label, labelW, FS.body, !!r.bold),
      right: this.wrap(r.value, valueW, FS.body, true),
    }))
    const rowH = (p: (typeof prepared)[number]) => Math.max(p.left.length, p.right.length) * lh(FS.body) + 1.4
    const heights = [lh(FS.label) + 1.4, ...prepared.map(rowH)]
    this.card(title, heights, (i) => {
      const d = this.doc
      if (i === 0) {
        this.font(FS.label, true, MUTED)
        d.text(head[0].toUpperCase(), INNER_X + 1, this.base(this.y + 0.7, FS.label))
        d.text(head[1].toUpperCase(), INNER_X + INNER_W - 1, this.base(this.y + 0.7, FS.label), { align: 'right' })
        this.y += heights[0]
        d.setDrawColor(...CARD_BORDER)
        d.setLineWidth(0.26)
        d.line(INNER_X, this.y, INNER_X + INNER_W, this.y)
        return
      }
      const p = prepared[i - 1]
      this.font(FS.body, !!p.r.bold, INK)
      d.text(p.left, INNER_X + 1, this.base(this.y + 0.7, FS.body))
      this.font(FS.body, true, INK)
      d.text(p.right, INNER_X + INNER_W - 1, this.base(this.y + 0.7, FS.body), { align: 'right' })
      this.y += heights[i]
      d.setDrawColor(...DIVIDER)
      d.setLineWidth(0.26)
      d.line(INNER_X, this.y, INNER_X + INNER_W, this.y)
    })
  }

  /** Benefit groups in one compact card (two columns when that is shorter). */
  benefits(groups: { title: string; rows: { label: string; value: string }[] }[]) {
    const blocks = groups
      .filter((g) => g.rows.length)
      .map((g) => ({ label: g.title, rows: g.rows.map((r) => ({ name: r.label, limit: r.value })) }))
    if (!blocks.length) return
    const h = layoutBenefitColumns(this.doc, blocks, { x: INNER_X, y: 0, w: INNER_W, draw: false })
    this.card('Benefits and limits', [h], () => {
      layoutBenefitColumns(this.doc, blocks, { x: INNER_X, y: this.y, w: INNER_W, draw: true })
      this.y += h
    })
  }

  /** One short "Important information" card: the note plus the support line. */
  note(text: string) {
    const lines = this.wrap(text, INNER_W, FS.body)
    const contact = this.wrap(`Emergency & support: ${SUPPORT_PHONE}  ·  ${SUPPORT_EMAIL}`, INNER_W, FS.body, true)
    const h = (lines.length + contact.length) * lh(FS.body) + 1
    this.card('Important Information', [h], () => {
      this.font(FS.body, false, INK)
      this.doc.text(lines, INNER_X, this.base(this.y, FS.body))
      this.y += lines.length * lh(FS.body) + 1
      this.font(FS.body, true, HEAD)
      this.doc.text(contact, INNER_X, this.base(this.y, FS.body))
      this.y += contact.length * lh(FS.body)
    })
  }

  /** Stamps the footer (divider, disclaimer, support contacts, page numbers) onto every page. */
  stampFooter() {
    const d = this.doc
    const total = d.getNumberOfPages()
    for (let i = 1; i <= total; i++) {
      d.setPage(i)
      const top = PAGE_H - FOOTER_SPACE + FOOTER_OFFSET
      d.setDrawColor(...RULE)
      d.setLineWidth(0.4)
      d.line(MARGIN, top, MARGIN + W, top)
      const lines = this.wrap(this.footerNote, W, FS.min)
      this.font(FS.min, false, MUTED)
      d.text(lines, MARGIN, this.base(top + 1.5, FS.min))
      const fy = top + 1.5 + lines.length * lh(FS.min) + 0.8
      d.text([SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_WEB].join('  |  '), MARGIN, this.base(fy, FS.min))
      d.text(`Page ${i} of ${total}`, MARGIN + W, this.base(fy, FS.min), { align: 'right' })
    }
  }

  save(name: string) {
    this.stampFooter()
    this.doc.save(name)
  }
}

const slug = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, '-')

function resolvePayment(d: PolicyDocData): PolicyPaymentDoc {
  return {
    reference: d.payment?.reference ?? d.paymentRef ?? '—',
    total: d.payment?.total ?? d.total ?? d.premium ?? 0,
    paidAt: d.payment?.paidAt ?? d.paidAt ?? '—',
    method: d.payment?.method ?? d.method ?? '—',
  }
}

function formatTravellersSummary(travellers: PolicyDocData['travellers']): string {
  if (typeof travellers === 'string') return travellers
  if (!travellers.length) return '—'
  return travellers
    .map((t) => `${t.name}${t.isLead ? ' (Lead)' : ''}`)
    .join(', ')
}

export async function buildCoverageSummaryDoc(d: PolicyDocData): Promise<jsPDF> {
  const payment = resolvePayment(d)
  const policyPremium = d.premium ?? payment.total

  // Resolve the eCOC number(s): prefer the explicit array, fall back to the
  // single-traveller entry (covers individual 1-traveller MIC/OONA policies
  // where the page passes travellers[] but not certificateNumbers[]).
  const singleTraveller = Array.isArray(d.travellers) && d.travellers.length === 1 ? d.travellers[0] : null
  const certNumbers =
    d.certificateNumbers?.length
      ? d.certificateNumbers
      : singleTraveller?.certificateNumber
        ? [singleTraveller.certificateNumber]
        : []

  const travellersSummary = formatTravellersSummary(d.travellers)
  const logo = await loadImage('/images/logo-unosure-light.png')
  const insurerLogo = d.insurerLogoUrl ? await loadImage(d.insurerLogoUrl) : null
  const w = new Writer(
    'Cover notes',
    'Policy no.',
    d.policyNo,
    payment.paidAt,
    logo,
    'This summary is for easy reference only. It is not the official eCOC. The insurer’s official eCOC and policy wording govern your cover.',
    insurerLogo,
  )
  w.band(d.planName, `${d.insurer}  ·  Policy issued`, 'Policy premium', money(policyPremium), 'Includes taxes and fees', [
    { label: 'Route', value: d.route.replace(/ - /g, ' -> ') },
    { label: 'Travel dates', value: `${d.dates} (${d.duration})` },
    { label: 'Travellers', value: travellersSummary },
  ])

  // ── Policy reference ───────────────────────────────────────────────────────────────────────────
  w.fields('Policy', [
    { label: 'Policy number', value: d.policyNo },
    { label: 'Proposal number', value: d.proposalNo },
    { label: 'Insured', value: d.recipient },
    { label: 'Plan', value: d.planName },
    { label: 'Insurer', value: d.insurer },
    ...(certNumbers.length
      ? [{ label: certNumbers.length > 1 ? 'eCOC numbers' : 'eCOC number', value: certNumbers.join(', '), full: true }]
      : []),
  ])

  // ── Trip details ─────────────────────────────────────────────────────────────────────────────────────
  w.fields('Trip details', [
    { label: 'Route', value: d.route },
    { label: 'Travel dates', value: d.dates },
    { label: 'Duration', value: d.duration },
    { label: 'Travellers', value: travellersSummary },
  ])

  // ── Covered travellers table (only when multiple names are available) ─────────────────────────
  if (Array.isArray(d.travellers) && d.travellers.length > 1) {
    w.table(
      'Covered travellers',
      ['Traveller', 'eCOC'],
      d.travellers.map((t) => ({
        label: `${t.name}${t.isLead ? ' (Lead)' : ''}`,
        value: t.certificateNumber ? `eCOC ${t.certificateNumber}` : '—',
      })),
    )
  }

  // ── Benefits and limits ──────────────────────────────────────────────────────────────────────────────
  if (d.groups.length > 0) {
    w.benefits(d.groups)
  } else {
    // No benefit data in store (e.g. page refresh after issuance, session recovered).
    // Show a minimal card so the reader knows to check their official eCOC.
    w.fields('Benefits and limits', [
      {
        label: 'Note',
        value: 'Benefit details are not available in this session. Please refer to your official Certificate of Cover (eCOC) which was sent to your email.',
        full: true,
      },
    ])
  }

  // ── Payment confirmation ──────────────────────────────────────────────────────────────────────────────────
  w.fields('Payment', [
    { label: 'Payment reference', value: payment.reference },
    { label: 'Payment date', value: payment.paidAt },
    { label: 'Payment method', value: payment.method },
    { label: 'Premium paid', value: `PHP ${money(policyPremium)}` },
  ])

  w.note(
    'This summary is for easy reference only. It is not the official eCOC, which is delivered by email. The insurer’s official eCOC and policy wording govern your cover. Amounts are in Philippine pesos unless stated otherwise; conditions and exclusions apply.',
  )
  w.stampFooter()
  return w.doc
}


export async function downloadCoverageSummary(d: PolicyDocData) {
  const doc = await buildCoverageSummaryDoc(d)
  doc.save(`coverage-summary-${slug(d.policyNo)}.pdf`)
}

export async function buildReceiptDoc(d: PolicyDocData): Promise<jsPDF> {
  const payment = resolvePayment(d)
  const travellersSummary = formatTravellersSummary(d.travellers)
  const logo = await loadImage('/images/logo-unosure-light.png')
  const insurerLogo = d.insurerLogoUrl ? await loadImage(d.insurerLogoUrl) : null
  const w = new Writer(
    'Acknowledgement receipt',
    'Payment reference',
    payment.reference,
    payment.paidAt,
    logo,
    'This acknowledgement records payment. It does not replace the insurer’s invoice or your eCOC.',
    insurerLogo,
  )
  w.band(d.planName, `${d.insurer}  \u00b7  Payment received`, 'Total amount received', money(payment.total), 'Includes taxes and fees', [
    { label: 'Received from', value: d.recipient },
    { label: 'Payment method', value: payment.method },
    { label: d.group?.policies?.length ? 'Policies' : 'Policy number', value: d.group?.policies?.length ? `${d.group.policies.length} policies` : d.policyNo },
  ])
  // Received from / method / reference are already in the header and band.
  const multi = !!d.proposalNos && d.proposalNos.length > 1
  w.fields('Payment', [
    { label: 'Payment date', value: payment.paidAt },
    { label: 'Currency', value: 'PHP - Philippine peso' },
    {
      label: d.group?.policies?.length ? 'Policy numbers' : 'Policy number',
      value: d.group?.policies?.length ? d.group.policies.map((p) => p.policyNo).join(', ') : d.policyNo,
      full: true,
    },
    {
      label: multi ? 'Proposal numbers' : 'Proposal number',
      value: multi ? d.proposalNos!.join(', ') : d.proposalNo,
      full: multi,
    },
  ])

  const chargeRows: Row[] = d.group?.policies?.length
    ? [
        ...d.group.policies.map((p) => ({
          label: `Policy ${p.policyNo} · ${p.travellerName}`,
          value: money(p.premium),
        })),
        { label: 'Total amount received', value: money(payment.total), bold: true },
      ]
    : [
        { label: `Travel insurance premium - ${d.planName} (${d.dates}, ${travellersSummary})`, value: money(payment.total) },
        { label: 'Total amount received', value: money(payment.total), bold: true },
      ]

  w.table('Charges', ['Description', 'Amount'], chargeRows)
  w.note('This acknowledgement records payment. It does not replace the insurer’s invoice or your eCOC.')
  w.stampFooter()
  return w.doc
}

export async function downloadReceipt(d: PolicyDocData) {
  const payment = resolvePayment(d)
  const doc = await buildReceiptDoc(d)
  doc.save(`acknowledgement-receipt-${slug(payment.reference)}.pdf`)
}
