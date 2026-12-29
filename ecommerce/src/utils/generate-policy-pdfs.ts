import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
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

export interface PolicyDetailedTravellerDoc {
  name: string
  role: string
  isPrincipal: boolean
  dateOfBirth: string
  ageAtTripStart: string
  beneficiary: string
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
  coverNoteNo?: string | null
  coverNoteUrl?: string | null
  partyType?: string
  issuedDate?: string
  policyHolder?: string
  phone?: string
  email?: string
  address?: string
  detailedTravellers?: PolicyDetailedTravellerDoc[]
  groupTotal?: number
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
  groups: { title: string; rows: { label: string; value: string; note?: string }[] }[]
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

type Row = { label: string; value: string; bold?: boolean; note?: string }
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

  private cardBg(top: number, h: number, opts?: { openTop?: boolean; openBottom?: boolean }) {
    const d = this.doc
    d.setFillColor(...CARD)
    d.setDrawColor(...CARD_BORDER)
    d.setLineWidth(0.26)
    d.roundedRect(MARGIN, top, W, h, 2, 2, 'FD')

    if (opts?.openBottom) {
      // Erase bottom border & bottom corner curves to signify continuity onto next page
      d.setFillColor(...CARD)
      d.rect(MARGIN - 0.2, top + h - 2.2, W + 0.4, 2.5, 'F')
      d.setDrawColor(...CARD_BORDER)
      d.setLineWidth(0.26)
      d.line(MARGIN, top + h - 2.2, MARGIN, top + h)
      d.line(MARGIN + W, top + h - 2.2, MARGIN + W, top + h)
    }

    if (opts?.openTop) {
      // Erase top border & top corner curves to signify continuity from previous page
      d.setFillColor(...CARD)
      d.rect(MARGIN - 0.2, top - 0.3, W + 0.4, 2.5, 'F')
      d.setDrawColor(...CARD_BORDER)
      d.setLineWidth(0.26)
      d.line(MARGIN, top, MARGIN, top + 2.2)
      d.line(MARGIN + W, top, MARGIN + W, top + 2.2)
    }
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
      this.ensure(PAD * 2 + (cont ? 0 : titleH) + heights[i])
      let end = i
      const headerH = cont ? 0 : titleH
      let used = PAD * 2 + headerH
      while (end < heights.length && this.y + used + heights[end] <= LIMIT_Y) used += heights[end++]
      if (end === i) end = i + 1
      const hasMore = end < heights.length
      this.cardBg(this.y, used, { openTop: cont, openBottom: hasMore })
      this.y += PAD
      if (!cont) this.title(title, false)
      for (let k = i; k < end; k++) draw(k)
      this.y += PAD + (hasMore ? 0 : GAP)
      i = end
      cont = true
      if (hasMore) {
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
      note: r.note ? this.wrap(r.note, INNER_W - 4, FS.min) : [],
    }))
    const rowH = (p: (typeof prepared)[number]) =>
      Math.max(p.left.length, p.right.length) * lh(FS.body) +
      (p.note.length ? p.note.length * lh(FS.min) + 0.6 : 0) +
      1.4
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
      if (p.note.length) {
        const noteY = this.y + 0.7 + Math.max(p.left.length, p.right.length) * lh(FS.body) + 0.3
        this.font(FS.min, false, MUTED)
        d.text(p.note, INNER_X + 1, this.base(noteY, FS.min))
      }
      this.y += heights[i]
      d.setDrawColor(...DIVIDER)
      d.setLineWidth(0.26)
      d.line(INNER_X, this.y, INNER_X + INNER_W, this.y)
    })
  }

  /** Benefit groups in one compact card (splits fluidly across pages with open card borders). */
  benefits(groups: { title: string; rows: { label: string; value: string; note?: string }[] }[]) {
    const blocks = groups
      .filter((g) => g.rows.length)
      .map((g) => ({
        label: g.title,
        rows: g.rows.map((r) => ({
          name: r.label,
          // limit.notes (step-22) renders as a muted second line under the limit
          limit: r.note ? `${r.value}\n${r.note}` : r.value,
        })),
      }))
    if (!blocks.length) return

    const titleH = lh(FS.title) + CARD_TITLE_GAP
    const measure = (b: typeof blocks) =>
      layoutBenefitColumns(this.doc, b, { x: INNER_X, y: 0, w: INNER_W, draw: false })

    let remaining = blocks
    let isFirstChunk = true

    while (remaining.length > 0) {
      const headerH = isFirstChunk ? titleH : 0
      const avail = LIMIT_Y - this.y - PAD * 2 - headerH
      const fullH = measure(remaining)

      if (fullH <= avail) {
        const cardH = PAD * 2 + headerH + fullH
        this.cardBg(this.y, cardH, { openTop: !isFirstChunk, openBottom: false })
        this.y += PAD
        if (isFirstChunk) this.title('Benefits and limits', false)
        layoutBenefitColumns(this.doc, remaining, { x: INNER_X, y: this.y, w: INNER_W, draw: true })
        this.y += fullH + PAD + GAP
        break
      }

      // Find how many whole benefit groups fit in the remaining space on this page
      let k = 0
      while (k < remaining.length) {
        if (measure(remaining.slice(0, k + 1)) <= avail) k++
        else break
      }

      let pageBlocks: typeof blocks
      let nextBlocks: typeof blocks

      if (k > 0) {
        pageBlocks = remaining.slice(0, k)
        nextBlocks = remaining.slice(k)
      } else {
        // Even the first group doesn't fit as a whole; if there's barely any space, move to next page
        if (avail < 22 && this.y > TOP) {
          this.doc.addPage()
          this.y = TOP
          continue
        }
        // Split the first group at row level
        const first = remaining[0]
        let r = 0
        while (r < first.rows.length) {
          if (measure([{ ...first, rows: first.rows.slice(0, r + 1) }]) <= avail) r++
          else break
        }
        if (r === 0) {
          if (this.y > TOP) {
            this.doc.addPage()
            this.y = TOP
            continue
          }
          r = 1
        }
        pageBlocks = [{ ...first, rows: first.rows.slice(0, r) }]
        nextBlocks = [
          ...(r < first.rows.length
            ? [{ label: `${first.label} (cont.)`, rows: first.rows.slice(r) }]
            : []),
          ...remaining.slice(1),
        ]
      }

      const chunkH = measure(pageBlocks)
      const cardH = PAD * 2 + headerH + chunkH
      this.cardBg(this.y, cardH, { openTop: !isFirstChunk, openBottom: true })
      this.y += PAD
      if (isFirstChunk) this.title('Benefits and limits', false)
      layoutBenefitColumns(this.doc, pageBlocks, { x: INNER_X, y: this.y, w: INNER_W, draw: true })

      this.doc.addPage()
      this.y = TOP
      remaining = nextBlocks
      isFirstChunk = false
    }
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
    .map((t) => `${t.name}${t.isLead ? ' (Principal)' : ''}`)
    .join(', ')
}

export async function buildCoverageSummaryDoc(d: PolicyDocData): Promise<jsPDF> {
  const payment = resolvePayment(d)
  const policyPremium = d.premium ?? payment.total
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  doc.setLineHeightFactor(1.3)

  const DARK: Rgb = [12, 13, 13]
  const BODY_TEXT: Rgb = [24, 61, 44]
  const SUB_TEXT: Rgb = [89, 100, 93]
  const LINE: Rgb = [223, 231, 223]
  const HAIRLINE: Rgb = [232, 237, 232]

  const base = (top: number, fs: number) => top + fs * MM * 0.9
  const setFont = (fs: number, bold: boolean, color: Rgb) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(fs)
    doc.setTextColor(...color)
  }
  const wrap = (text: string, w: number, fs: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(fs)
    return doc.splitTextToSize(clean(text) || '—', w) as string[]
  }

  const refTitle = d.coverNoteNo ? 'Cover Note Number' : 'Policy Number'
  const refValue = d.coverNoteNo || d.policyNo || '—'
  const logo = await loadImage('/images/logo-unosure-light.png')
  let qrDataUrl: string | null = null
  if (d.coverNoteUrl) {
    try {
      qrDataUrl = await QRCode.toDataURL(d.coverNoteUrl, {
        margin: 0,
        width: 256,
        color: { dark: '#0c0d0d', light: '#ffffff' },
      })
    } catch {
      qrDataUrl = null
    }
  }

  const footerLimit = PAGE_H - 18
  let y = 14

  const drawContinuationHeader = () => {
    setFont(8, true, SUB_TEXT)
    doc.text('COVER NOTE  |  COVERAGE AND BENEFITS', MARGIN, base(y, 8))
    setFont(8, true, DARK)
    doc.text(clean(refValue), MARGIN + W, base(y, 8), { align: 'right' })
    y += lh(8) + 2
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.35)
    doc.line(MARGIN, y, MARGIN + W, y)
    y += 6
  }

  const ensureSpace = (needed: number, onNewPage?: () => void) => {
    if (y + needed > footerLimit) {
      doc.addPage()
      y = 14
      onNewPage?.()
      return true
    }
    return false
  }

  // ── Page 1 Top Header ─────────────────────────────────────────────────────────────────────
  const logoH = 8
  if (logo) {
    doc.addImage(logo.data, 'PNG', MARGIN, y, logoH * logo.aspect, logoH, 'logo', 'FAST')
  } else {
    setFont(16, true, BODY_TEXT)
    doc.text('UnoSure', MARGIN, base(y, 16))
  }
  setFont(8.5, true, SUB_TEXT)
  doc.text('TRAVEL INSURANCE', MARGIN + W, base(y, 8.5), { align: 'right' })
  setFont(8.5, false, SUB_TEXT)
  doc.text(`Generated ${clean(payment.paidAt)}`, MARGIN + W, base(y + lh(8.5) + 0.5, 8.5), {
    align: 'right',
  })
  y += Math.max(logoH, lh(8.5) * 2 + 1) + 3
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.35)
  doc.line(MARGIN, y, MARGIN + W, y)
  y += 5

  // ── Cover Note Hero + QR ──────────────────────────────────────────────────────────────────
  const qrSize = 21
  const heroLeftY = y
  setFont(8, true, BODY_TEXT)
  doc.text('COVER NOTE', MARGIN, base(y, 8))
  y += lh(8) + 1
  setFont(8.5, true, SUB_TEXT)
  doc.text(refTitle, MARGIN, base(y, 8.5))
  y += lh(8.5) + 1
  setFont(18, true, DARK)
  const heroLines = wrap(refValue, qrDataUrl ? W - qrSize - 8 : W, 18, true)
  doc.text(heroLines, MARGIN, base(y, 18))
  const textBottomY = y + heroLines.length * lh(18)

  let qrBottomY = heroLeftY
  if (qrDataUrl && d.coverNoteUrl) {
    const qrX = MARGIN + W - qrSize
    doc.addImage(qrDataUrl, 'PNG', qrX, heroLeftY, qrSize, qrSize, 'qr', 'FAST')
    const linkY = heroLeftY + qrSize + 1.5
    setFont(7.5, false, BODY_TEXT)
    const linkLabel = 'View cover note online'
    const lw = doc.getTextWidth(linkLabel)
    const lx = MARGIN + W - lw
    doc.textWithLink(linkLabel, lx, base(linkY, 7.5), { url: d.coverNoteUrl })
    doc.setDrawColor(...BODY_TEXT)
    doc.setLineWidth(0.2)
    doc.line(lx, base(linkY, 7.5) + 0.6, lx + lw, base(linkY, 7.5) + 0.6)
    qrBottomY = linkY + lh(7.5)
  }

  y = Math.max(textBottomY, qrBottomY) + 6

  // ── Helper: Grid Section ──────────────────────────────────────────────────────────────────
  const drawGridSection = (
    heading: string | null,
    cols: number,
    items: { label: string; value: string }[],
    gapAfter = 5
  ) => {
    const colW = (W - (cols - 1) * 5) / cols
    const rows: { label: string; value: string; lines: string[]; h: number }[][] = []
    for (let i = 0; i < items.length; i += cols) {
      const slice = items.slice(i, i + cols).map((it) => {
        const lines = wrap(it.value || '—', colW, 9, false)
        return { ...it, lines, h: lh(7.5) + 0.8 + lines.length * lh(9) }
      })
      rows.push(slice)
    }
    const headingH = heading ? lh(12) + 2.5 : 0
    const firstRowH = rows[0] ? Math.max(...rows[0].map((c) => c.h)) : 0
    ensureSpace(headingH + firstRowH + 2)

    if (heading) {
      setFont(12, true, DARK)
      doc.text(heading, MARGIN, base(y, 12))
      y += lh(12) + 1.5
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, y, MARGIN + W, y)
      y += 2.5
    } else {
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, y, MARGIN + W, y)
      y += 2.5
    }

    rows.forEach((row, ri) => {
      const rowH = Math.max(...row.map((c) => c.h))
      ensureSpace(rowH + 2)
      row.forEach((cell, ci) => {
        const cx = MARGIN + ci * (colW + 5)
        setFont(7.5, true, SUB_TEXT)
        doc.text(clean(cell.label), cx, base(y, 7.5))
        setFont(9, false, DARK)
        doc.text(cell.lines, cx, base(y + lh(7.5) + 0.8, 9))
      })
      y += rowH + (ri < rows.length - 1 ? 2.5 : 0)
    })
    y += gapAfter
  }

  // ── Policy Details ────────────────────────────────────────────────────────────────────────
  const partyTypeLabel = d.partyType || 'Individual'
  drawGridSection('Policy Details', 3, [
    { label: 'Policy number', value: d.policyNo || 'Pending' },
    { label: 'Plan', value: d.planName },
    { label: 'Insurer', value: d.insurer },
    { label: 'Coverage period', value: d.dates },
    { label: 'Party type', value: partyTypeLabel },
    { label: 'Date of issuance', value: d.issuedDate || payment.paidAt },
    { label: 'Route', value: d.route },
    { label: 'Trip dates', value: d.dates },
    { label: 'Duration', value: d.duration },
  ])

  // ── Policy Parties ────────────────────────────────────────────────────────────────────────
  const holderText = d.policyHolder || d.recipient || '—'
  drawGridSection('Policy Parties', 1, [{ label: 'Policy holder', value: holderText }], 2.5)
  drawGridSection(
    null,
    3,
    [
      { label: 'Phone', value: d.phone || '—' },
      { label: 'Email', value: d.email || '—' },
      { label: 'Address', value: d.address || '—' },
    ],
    4
  )

  // ── Insured travellers table ──────────────────────────────────────────────────────────────
  const detailedTravellers: PolicyDetailedTravellerDoc[] =
    d.detailedTravellers && d.detailedTravellers.length > 0
      ? d.detailedTravellers
      : Array.isArray(d.travellers)
        ? d.travellers.map((t) => ({
            name: t.name,
            role: t.ageGroup || 'Adult',
            isPrincipal: !!t.isLead,
            dateOfBirth: '—',
            ageAtTripStart: '—',
            beneficiary: '—',
          }))
        : []

  if (detailedTravellers.length > 0) {
    const tCols = [
      { label: 'Name', w: W * 0.23 },
      { label: 'Role', w: W * 0.1 },
      { label: 'Principal', w: W * 0.11 },
      { label: 'Date of birth', w: W * 0.16 },
      { label: 'Age at trip start', w: W * 0.15 },
      { label: 'Beneficiary', w: W * 0.25 },
    ]
    const preparedTrav = detailedTravellers.map((t) => {
      const cells = [
        wrap(t.name, tCols[0].w - 2, 8.5),
        wrap(t.role, tCols[1].w - 2, 8.5),
        wrap(t.isPrincipal ? 'Yes' : '', tCols[2].w - 2, 8.5),
        wrap(t.dateOfBirth, tCols[3].w - 2, 8.5),
        wrap(t.ageAtTripStart, tCols[4].w - 2, 8.5),
        wrap(t.beneficiary, tCols[5].w - 2, 8.5),
      ]
      const h = Math.max(...cells.map((c) => c.length)) * lh(8.5) + 2.4
      return { cells, h }
    })

    const subH = lh(9.5) + 1.5
    const thH = lh(7.5) + 2.4
    ensureSpace(subH + thH + preparedTrav[0].h)

    setFont(9.5, true, DARK)
    doc.text('Insured travellers', MARGIN, base(y, 9.5))
    y += subH

    const drawTravHeader = () => {
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, y, MARGIN + W, y)
      y += 1.2
      let cx = MARGIN
      setFont(7.5, true, SUB_TEXT)
      tCols.forEach((c) => {
        doc.text(c.label, cx, base(y, 7.5))
        cx += c.w
      })
      y += lh(7.5) + 1.2
      doc.setDrawColor(...LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, y, MARGIN + W, y)
    }

    drawTravHeader()
    preparedTrav.forEach((row, idx) => {
      if (ensureSpace(row.h)) drawTravHeader()
      y += 1.2
      let cx = MARGIN
      setFont(8.5, false, DARK)
      row.cells.forEach((lines, ci) => {
        if (lines.length && !(lines.length === 1 && lines[0] === '—' && ci === 2)) {
          doc.text(lines, cx, base(y, 8.5))
        }
        cx += tCols[ci].w
      })
      y += row.h - 1.2
      doc.setDrawColor(...(idx === preparedTrav.length - 1 ? LINE : HAIRLINE))
      doc.setLineWidth(idx === preparedTrav.length - 1 ? 0.3 : 0.2)
      doc.line(MARGIN, y, MARGIN + W, y)
    })
    y += 5
  }

  // ── Payment Details ───────────────────────────────────────────────────────────────────────
  const premiumDisplay =
    d.groupTotal && Math.abs(d.groupTotal - policyPremium) > 0.01
      ? `${money(policyPremium)} (Total payment: ${money(d.groupTotal)})`
      : money(policyPremium)

  drawGridSection('Payment Details', 2, [
    { label: 'Payment reference', value: payment.reference },
    { label: 'Payment date', value: payment.paidAt },
    { label: 'Payment method', value: payment.method },
    { label: 'Premium paid', value: premiumDisplay },
  ])

  // ── Coverage and Benefits ─────────────────────────────────────────────────────────────────
  if (d.groups.length > 0) {
    const isSharedNote =
      partyTypeLabel.toLowerCase() !== 'individual' || detailedTravellers.length > 1
    const introH = lh(12) + 2 + (isSharedNote ? lh(8.5) + 2 : 0)

    const limitColW = 58
    const benefitColW = W - limitColW - 6

    const preparedGroups = d.groups
      .filter((g) => g.rows.length > 0)
      .map((g) => {
        const rows = g.rows.map((r) => {
          const left = wrap(r.label, benefitColW, 8.5, false)
          const right = wrap(r.value, limitColW, 8.5, false)
          const note = r.note ? wrap(r.note, benefitColW, 7.5, false) : []
          const leftH = left.length * lh(8.5) + (note.length ? note.length * lh(7.5) + 0.5 : 0)
          const rightH = right.length * lh(8.5)
          const h = Math.max(leftH, rightH) + 2.2
          return { left, right, note, h }
        })
        return { title: g.title, rows }
      })

    if (preparedGroups.length > 0) {
      const catHeadH = lh(9.5) + 1.5
      const tblHeadH = lh(7.5) + 2.4
      ensureSpace(introH + catHeadH + tblHeadH + preparedGroups[0].rows[0].h)

      setFont(12, true, DARK)
      doc.text('Coverage and Benefits', MARGIN, base(y, 12))
      y += lh(12) + 1.5
      if (isSharedNote) {
        setFont(8.5, false, SUB_TEXT)
        doc.text('This policy lists benefit limits per insured traveller.', MARGIN, base(y, 8.5))
        y += lh(8.5) + 2
      }

      const drawGroupHeader = (title: string) => {
        setFont(9.5, true, DARK)
        doc.text(clean(title), MARGIN, base(y, 9.5))
        y += catHeadH
        doc.setDrawColor(...LINE)
        doc.setLineWidth(0.3)
        doc.line(MARGIN, y, MARGIN + W, y)
        y += 1.2
        setFont(7.5, true, SUB_TEXT)
        doc.text('Benefit', MARGIN, base(y, 7.5))
        doc.text('Limit', MARGIN + W, base(y, 7.5), { align: 'right' })
        y += lh(7.5) + 1.2
        doc.setDrawColor(...LINE)
        doc.setLineWidth(0.3)
        doc.line(MARGIN, y, MARGIN + W, y)
      }

      preparedGroups.forEach((g) => {
        if (ensureSpace(catHeadH + tblHeadH + g.rows[0].h, drawContinuationHeader)) {
          // New page already has continuation header
        }
        drawGroupHeader(g.title)

        g.rows.forEach((r, ri) => {
          if (y + r.h > footerLimit) {
            doc.setDrawColor(...LINE)
            doc.setLineWidth(0.3)
            doc.line(MARGIN, y, MARGIN + W, y)
            doc.addPage()
            y = 14
            drawContinuationHeader()
            drawGroupHeader(g.title)
          }
          y += 1.1
          setFont(8.5, false, DARK)
          doc.text(r.left, MARGIN, base(y, 8.5))
          doc.text(r.right, MARGIN + W, base(y, 8.5), { align: 'right' })
          if (r.note.length) {
            const noteY = y + r.left.length * lh(8.5) + 0.4
            setFont(7.5, false, SUB_TEXT)
            doc.text(r.note, MARGIN, base(noteY, 7.5))
          }
          y += r.h - 1.1
          const isLast = ri === g.rows.length - 1
          doc.setDrawColor(...(isLast ? LINE : HAIRLINE))
          doc.setLineWidth(isLast ? 0.3 : 0.2)
          doc.line(MARGIN, y, MARGIN + W, y)
        })
        y += 4
      })
    }
  } else {
    drawGridSection('Coverage and Benefits', 1, [
      {
        label: 'Note',
        value:
          'Benefit details are not available in this session. Please refer to your official Certificate of Cover (eCOC) which was sent to your email.',
      },
    ])
  }

  // ── Important Information & Sales Team ────────────────────────────────────────────────────
  const infoText =
    "This cover note is for easy reference. The insurer's official eCOC and policy wording govern your cover. Conditions and exclusions apply."
  const infoLines = wrap(infoText, W, 8.5, false)
  const infoH = lh(12) + 1.5 + infoLines.length * lh(8.5) + 5
  const salesH = lh(12) + 1.5 + lh(8.5) * 2 + 2
  ensureSpace(infoH + salesH)

  setFont(12, true, DARK)
  doc.text('Important Information', MARGIN, base(y, 12))
  y += lh(12) + 1.5
  setFont(8.5, false, SUB_TEXT)
  doc.text(infoLines, MARGIN, base(y, 8.5))
  y += infoLines.length * lh(8.5) + 5

  setFont(12, true, DARK)
  doc.text('IFRC Sales Team', MARGIN, base(y, 12))
  y += lh(12) + 1.5
  setFont(8.5, false, DARK)
  doc.text(`${SUPPORT_EMAIL}  |  ${SUPPORT_PHONE}`, MARGIN, base(y, 8.5))
  y += lh(8.5) + 0.8
  const applyPrefix = 'Apply again at '
  const applyUrl = 'https://oneinsurance.shop'
  doc.text(applyPrefix, MARGIN, base(y, 8.5))
  const prefixW = doc.getTextWidth(applyPrefix)
  const urlW = doc.getTextWidth(applyUrl)
  doc.textWithLink(applyUrl, MARGIN + prefixW, base(y, 8.5), { url: applyUrl })
  doc.setDrawColor(...DARK)
  doc.setLineWidth(0.2)
  doc.line(MARGIN + prefixW, base(y, 8.5) + 0.6, MARGIN + prefixW + urlW, base(y, 8.5) + 0.6)

  // ── Footer on every page ──────────────────────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    const fy = PAGE_H - 14
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, fy, MARGIN + W, fy)
    setFont(8, false, SUB_TEXT)
    doc.text('UnoSure  |  Travel insurance cover note', MARGIN, base(fy + 2, 8))
    doc.text(`Page ${i} of ${totalPages}`, MARGIN + W, base(fy + 2, 8), { align: 'right' })
  }

  return doc
}


export async function downloadCoverageSummary(d: PolicyDocData) {
  const doc = await buildCoverageSummaryDoc(d)
  doc.save(`cover-note-${slug(d.coverNoteNo || d.policyNo)}.pdf`)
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
