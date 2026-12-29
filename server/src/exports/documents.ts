import path from 'node:path'
import PDFDocument from 'pdfkit'
import { BRAND } from '../config/brand.js'
import type { DesignSnapshot, IOrderItem } from '../models/OrderItem.js'
import type { Finding, PrintStatus, ProductionProfile } from '../types/production.js'
import { LEVELS, regionHy, type Preflight, type RegionReport } from './preflight.js'
import { pictureOf, stageOf, type RegionPlan } from './regions.js'
import { thumbnail } from './regionFiles.js'

/** The papers that go with the print files. They are never drawn on the artwork itself. */

const FONT = path.resolve(process.cwd(), 'assets/fonts/NotoSansArmenian-Regular.ttf')
const BOLD = path.resolve(process.cwd(), 'assets/fonts/NotoSansArmenian-Bold.ttf')

export interface ItemPapers {
  title: string
  folder: string
  item: Pick<IOrderItem, 'snapshot' | 'quantity' | 'designSnapshot' | 'production'>
  snapshot: DesignSnapshot
  report: Preflight & { plans: RegionPlan[] }
  files: Map<string, string[]>
}

export const STATUS_HY: Record<PrintStatus, string> = { GREEN: 'Պատրաստ է տպագրության', YELLOW: 'Պահանջվում է ստուգում', RED: 'Սխալներ են հայտնաբերվել' }
const STATUS_COLOUR: Record<PrintStatus, string> = { GREEN: '#1a7f37', YELLOW: '#9a6700', RED: '#c0261f' }
export const METHOD_HY: Record<ProductionProfile['method'], string> = {
  DTF: 'DTF (տպում ժապավենի վրա, հետո տաք մամլիչ)', DTG: 'DTG (ուղիղ հագուստի վրա)', SUBLIMATION: 'Սուբլիմացիա', SCREEN: 'Շելկոգրաֆիա',
  CUT_AND_SEW: 'Տպել կտորի վրա և կարել', ALL_OVER: 'Տպել ամբողջ մակերեսով',
}
const SEVERITY_HY: Record<Finding['severity'], string> = { ERROR: 'Սխալ', CRITICAL: 'Շատ կարևոր', WARNING: 'Ստուգել', INFO: 'Նշում' }
const SEVERITY_COLOUR: Record<Finding['severity'], string> = { ERROR: '#c0261f', CRITICAL: '#c0261f', WARNING: '#9a6700', INFO: '#57606a' }

export const cm = (mm: number) => String(Math.round(mm) / 10)
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const PAGE = { w: 595.28, h: 841.89, m: 36 }
type Doc = PDFKit.PDFDocument

/** Writes text and returns where the next line begins. */
function write(doc: Doc, text: string, x: number, y: number, o: { size?: number; bold?: boolean; colour?: string; width?: number } = {}): number {
  doc.font(o.bold ? BOLD : FONT).fontSize(o.size ?? 9).fillColor(o.colour ?? '#111')
  doc.text(text, x, y, { width: o.width ?? PAGE.w - PAGE.m - x })
  return doc.y + 1.5
}

const unitHy = (value: string) => value.replace(/ cm$/, ' սմ')

function render(draw: (doc: Doc) => Promise<void> | void, title: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 0, pdfVersion: '1.4', bufferPages: true, info: { Title: title, Author: BRAND, Creator: BRAND } })
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    Promise.resolve(draw(doc)).then(() => {
      const { count } = doc.bufferedPageRange()
      for (let i = 0; i < count; i++) {
        doc.switchToPage(i)
        write(doc, title + '   ' + (i + 1) + ' / ' + count, PAGE.m, PAGE.h - 24, { size: 7, colour: '#57606a' })
      }
      doc.end()
    }, reject)
  })
}

const room = (doc: Doc, y: number, need: number) => {
  if (y + need < PAGE.h - 40) return y
  doc.addPage()
  return PAGE.m
}

function badge(doc: Doc, status: PrintStatus, x: number, y: number) {
  doc.circle(x + 5, y + 7, 5).fill(STATUS_COLOUR[status])
  return write(doc, STATUS_HY[status], x + 16, y, { size: 10, bold: true, colour: STATUS_COLOUR[status] })
}

const line = (doc: Doc, y: number) => doc.moveTo(PAGE.m, y).lineTo(PAGE.w - PAGE.m, y).lineWidth(0.5).stroke('#d0d7de')

const about = (p: ItemPapers) =>
  p.item.snapshot.productNameHy + ' · ' + p.item.snapshot.colorHy + ' · չափս ' + p.item.snapshot.size + ' · ' + p.item.quantity + ' հատ'

export function orderSummary(orderNumber: string, papers: ItemPapers[], version: number): Promise<Buffer> {
  return render(async (doc) => {
    let y = write(doc, 'Պատվեր ' + orderNumber, PAGE.m, PAGE.m, { size: 18, bold: true })
    y = write(doc, 'Տպագրության փաթեթ, տարբերակ ' + version, PAGE.m, y, { size: 10, colour: '#57606a' }) + 10
    for (const p of papers) {
      y = room(doc, y, 150)
      line(doc, y)
      y = write(doc, about(p), PAGE.m, y + 8, { size: 12, bold: true })
      y = write(doc, 'Պանակ՝ ' + p.folder, PAGE.m, y, { colour: '#57606a' })
      y = write(doc, 'Տպելու ձև՝ ' + METHOD_HY[p.report.profile.method], PAGE.m, y)
      y = badge(doc, p.report.status, PAGE.m, y + 2) + 4
      for (const r of p.report.regions) {
        y = room(doc, y, 64)
        const plan = p.report.plans.find((q) => q.id === r.id)!
        doc.rect(PAGE.m, y, 56, 56).fill('#c9ced6')
        doc.image(await thumbnail(plan, 160), PAGE.m + 2, y + 2, { fit: [52, 52], align: 'center', valign: 'center' })
        write(doc, nameHy(r) + ' (' + r.name + ')', PAGE.m + 66, y + 4, { size: 10, bold: true })
        write(doc, cm(r.widthMm) + ' × ' + cm(r.heightMm) + ' սմ,  ' + r.widthPx + ' × ' + r.heightPx + ' px,  ' + r.outputPpi + ' PPI', PAGE.m + 66, y + 20)
        write(doc, r.sourcePpi === undefined ? 'Գծային պատկեր՝ չի մշուշոտվում' : 'Նկարի իրական խտությունը՝ ' + r.sourcePpi + ' PPI, ' + quality(r.sourcePpi).hy, PAGE.m + 66, y + 34)
        y += 64
      }
      y += 6
    }
  }, orderNumber + ' · ամփոփում')
}

export const quality = (ppi: number) => LEVELS.find((l) => Math.round(ppi) >= l.from)!

export function preflightReport(orderNumber: string, papers: ItemPapers[]): Promise<Buffer> {
  return render((doc) => {
    let y = write(doc, 'Տպագրության ստուգում · ' + orderNumber, PAGE.m, PAGE.m, { size: 16, bold: true }) + 6
    for (const p of papers) {
      y = room(doc, y, 90)
      line(doc, y)
      y = write(doc, about(p), PAGE.m, y + 8, { size: 12, bold: true })
      y = badge(doc, p.report.status, PAGE.m, y) + 2
      if (p.report.approved) y = write(doc, 'Հաստատել է ' + p.report.approved.by + ', ' + new Date(p.report.approved.at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', PAGE.m, y, { colour: '#57606a' })
      const groups: Array<[string, Finding[]]> = [['Ամբողջ հագուստը', p.report.findings], ...p.report.regions.map((r): [string, Finding[]] => [nameHy(r) + ' (' + r.name + ')', r.findings])]
      for (const [name, findings] of groups) {
        y = room(doc, y, 40)
        y = write(doc, name, PAGE.m, y + 6, { size: 10, bold: true })
        if (!findings.length) y = write(doc, 'Խնդիր չկա', PAGE.m + 12, y, { colour: '#1a7f37' })
        for (const f of findings) {
          y = room(doc, y, 62)
          write(doc, SEVERITY_HY[f.severity], PAGE.m + 12, y, { size: 8, bold: true, colour: SEVERITY_COLOUR[f.severity] })
          y = write(doc, f.hy, PAGE.m + 84, y)
          if (f.actual) y = write(doc, 'Կա՝ ' + unitHy(f.actual) + (f.expected ? '     Պետք է՝ ' + unitHy(f.expected) : ''), PAGE.m + 84, y, { size: 8, colour: '#57606a' })
          if (f.fixHy) y = write(doc, 'Ինչ անել՝ ' + f.fixHy, PAGE.m + 84, y, { size: 8 })
          y += 3
        }
      }
      y += 8
    }
    y = room(doc, y, 60)
    line(doc, y)
    write(doc, 'Ֆայլի 300 PPI-ն չի նշանակում, որ նկարն ինքը այդքան մանրամասն է։ Նկարի իրական խտությունը հաշվված է ուղարկված նկարի պիքսելներից և տպվող չափից։ Այս ստուգումը ծրագրային է և չի փոխարինում փորձնական տպագրությանը։', PAGE.m, y + 8, { size: 8, colour: '#57606a' })
  }, orderNumber + ' · ստուգում')
}

const HALF = { FRONT: 'դիմացի կեսը', BACK: 'հետևի կեսը' }
export const nameHy = (r: Pick<RegionReport, 'region' | 'name' | 'side'>) => upper(regionHy(r.region)) + (r.name.endsWith('-HALF') ? ', ' + HALF[r.side] : '')

function arrow(doc: Doc, x1: number, y1: number, x2: number, y2: number, label: string, colour: string) {
  const length = Math.hypot(x2 - x1, y2 - y1)
  if (length < 3) return
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length]
  doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(0.9).stroke(colour)
  for (const [x, y, s] of [[x1, y1, 1], [x2, y2, -1]] as const) {
    doc.moveTo(x, y).lineTo(x + s * ux * 5 - uy * 2.4, y + s * uy * 5 + ux * 2.4).lineTo(x + s * ux * 5 + uy * 2.4, y + s * uy * 5 - ux * 2.4).fill(colour)
  }
  const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2]
  const wide = doc.font(BOLD).fontSize(7).widthOfString(label) + 14
  doc.roundedRect(mx - wide / 2, my - 6, wide, 12, 3).fillAndStroke('#fff', colour)
  write(doc, label, mx - wide / 2 + 4, my - 5, { size: 7, bold: true, colour, width: 200 })
}

/** For the person at the press: each side of the garment, what goes where, measured. */
export function placementGuide(orderNumber: string, papers: ItemPapers[]): Promise<Buffer> {
  return render(async (doc) => {
    let first = true
    for (const p of papers) {
      for (const side of ['FRONT', 'BACK'] as const) {
        const here = p.report.regions.filter((r) => r.side === side)
        if (!here.length) continue
        if (!first) doc.addPage()
        first = false
        let y = write(doc, orderNumber + ' · ' + upper(regionHy(side)), PAGE.m, PAGE.m, { size: 16, bold: true })
        y = write(doc, about(p) + ' · ' + METHOD_HY[p.report.profile.method], PAGE.m, y, { size: 9 })
        y = badge(doc, p.report.status, PAGE.m, y + 2) + 4
        const top = y

        const stage = stageOf(p.snapshot, side)
        const picture = await pictureOf(p.snapshot, side, 900)
        const [w, h] = here.length > 4 ? [330, 379.5] : [380, 437]
        const left = PAGE.m
        if (stage && picture) {
          doc.image(picture, left, top, { width: w, height: h })
          const k = w / 1000
          const X = (v: number) => left + v * k
          const Y = (v: number) => top + v * k
          const { cut } = stage
          const dash = () => doc.dash(3, { space: 3 }).lineWidth(0.7).stroke('#0969da').undash()
          doc.moveTo(X(cut.centre), Y(40)).lineTo(X(cut.centre), Y(1120))
          dash()
          if (cut.neck !== undefined) {
            doc.moveTo(X(cut.centre - 150), Y(cut.neck)).lineTo(X(cut.centre + 150), Y(cut.neck))
            dash()
          }
          here.forEach((r, i) => {
            const plan = p.report.plans.find((q) => q.id === r.id)!
            if (!plan.at) return
            const [pw, ph] = [(r.widthMm / cut.mmPerUnit) * k, (r.heightMm / cut.mmPerUnit) * k]
            const [cx, cy] = [X(plan.at.x), Y(plan.at.y)]
            doc.save().rotate(r.angle, { origin: [cx, cy] })
            doc.rect(cx - pw / 2, cy - ph / 2, pw, ph).lineWidth(1).stroke('#cf222e')
            doc.circle(cx - pw / 2, cy - ph / 2, 8).fill('#cf222e')
            write(doc, String(i + 1), cx - pw / 2 - 2.6, cy - ph / 2 - 6, { size: 8, bold: true, colour: '#fff', width: 20 })
            arrow(doc, cx - pw / 2, cy + ph / 2 + 9, cx + pw / 2, cy + ph / 2 + 9, cm(r.widthMm) + ' սմ', '#cf222e')
            if (!r.region.endsWith('SLEEVE')) arrow(doc, cx + pw / 2 + 9, cy - ph / 2, cx + pw / 2 + 9, cy + ph / 2, cm(r.heightMm) + ' սմ', '#cf222e')
            doc.restore()
            if ((r.region === 'FRONT' || r.region === 'BACK') && (r.place.fromCollarMm ?? 0) > 8 && cut.neck !== undefined) {
              arrow(doc, X(cut.centre), Y(cut.neck), X(cut.centre), cy - ph / 2, cm(r.place.fromCollarMm!) + ' սմ', '#0969da')
            }
          })
        } else y = write(doc, 'Այս հագուստի լուսանկարը չափված չէ։', left, top)

        const col = left + w + 12
        let c = top
        c = write(doc, 'Կապույտ գծեր՝ մեջտեղը և օձիքի կարը։', col, c, { size: 7.5, colour: '#57606a' })
        c = write(doc, 'Ձախ և աջ թևերը՝ հագնողի ձախն ու աջն են։ Դիմացի նկարում հագնողի ձախ թևը քո աջ կողմում է։', col, c, { size: 7.5, colour: '#57606a' }) + 4
        c = write(doc, 'Քանակ՝ ' + p.item.quantity, col, c, { size: 11, bold: true }) + 2
        c = write(doc, p.report.profile.mirrored ? 'Ֆայլերը ՀԱՅԵԼԱՅԻՆ են։ Ծրագրում նորից մի շրջիր։' : 'Ֆայլերը շրջված չեն։ Եթե ժապավենին հայելային է պետք, շրջիր տպող ծրագրում։', col, c, { size: 8, bold: p.report.profile.mirrored })
        if (p.report.profile.whiteUnderbase) c = write(doc, 'Տակից սպիտակ շերտ է պետք (դնում է տպող ծրագիրը)։', col, c, { size: 8, bold: true })
        if (!p.report.calibrated) c = write(doc, 'Տեղադրման չափերը մոտավոր են՝ վերցված լուսանկարից։ Նկարի չափը ճշգրիտ է։', col, c + 4, { size: 8, bold: true, colour: '#9a6700' })

        y = Math.max(top + h, c) + 14
        for (const [i, r] of here.entries()) {
          y = room(doc, y, 62)
          line(doc, y - 4)
          y = write(doc, i + 1 + '. ' + nameHy(r) + '  ' + cm(r.widthMm) + ' × ' + cm(r.heightMm) + ' սմ', PAGE.m, y, { size: 11, bold: true })
          const place = [
            r.place.fromCollarMm !== undefined && 'օձիքի կարից ' + (r.place.fromCollarMm < 0 ? cm(-r.place.fromCollarMm) + ' սմ վերև' : cm(r.place.fromCollarMm) + ' սմ ներքև'),
            r.place.fromCentreMm !== undefined && (Math.abs(r.place.fromCentreMm) < 7.5 ? 'ուղիղ մեջտեղում' : 'մեջտեղից ' + cm(Math.abs(r.place.fromCentreMm)) + ' սմ ' + (r.place.fromCentreMm < 0 ? 'դեպի քո ձախը' : 'դեպի քո աջը')),
            r.place.fromCuffMm !== undefined && r.place.fromCuffMm >= 0 && 'թևի ծայրից ' + cm(r.place.fromCuffMm) + ' սմ վերև',
            r.angle && 'թեքված ' + Math.abs(Math.round(r.angle)) + '° ' + (r.angle > 0 ? 'ժամսլաքի ուղղությամբ' : 'ժամսլաքին հակառակ'),
          ].filter(Boolean)
          if (place.length) y = write(doc, 'Տեղը՝ ' + place.join(', '), PAGE.m, y)
          for (const file of p.files.get(r.id) ?? []) y = write(doc, 'Ֆայլ՝ ' + file, PAGE.m, y, { size: 7.5, colour: '#57606a' })
          for (const f of r.findings.filter((q) => q.severity !== 'INFO')) y = write(doc, 'Ուշադիր՝ ' + f.hy + (f.actual ? ' (' + unitHy(f.actual) + ')' : ''), PAGE.m, y, { size: 8, colour: SEVERITY_COLOUR[f.severity] })
          y += 8
        }
      }
    }
  }, orderNumber + ' · ինչը ուր դնել')
}
