import { createWriteStream } from 'node:fs'
import { finished } from 'node:stream/promises'
import { rm } from 'node:fs/promises'
import PDFDocument from 'pdfkit'
import SVGtoPDF from 'svg-to-pdfkit'
import sharp from 'sharp'
import { BRAND } from '../config/brand.js'
import { AppError } from '../lib/errors.js'
import { forPdf } from './adapters/pdf.adapter.js'
import { reconstructSide } from './reconstruct.js'
import type { RegionPlan } from './regions.js'
import { pixels } from './regionFiles.js'

export interface GangOptions {
  filmMm: number
  maxLengthMm: number
  gapMm: number
  marginMm: number
  rotate: boolean
}

export interface GangPiece {
  ref: string
  widthMm: number
  heightMm: number
  copies: number
}

export interface GangSheet {
  widthMm: number
  lengthMm: number
  placed: Array<{ ref: string; x: number; y: number; widthMm: number; heightMm: number; turned: boolean }>
  /** Share of the film that carries artwork. */
  used: number
}

/**
 * Lays prints on film, the tallest first, each as high up as it goes (a skyline). No print is ever
 * resized; one that does not fit the film at all is reported, not squeezed.
 */
export function pack(pieces: GangPiece[], o: GangOptions): { sheets: GangSheet[]; tooLarge: string[] } {
  const inner = o.filmMm - 2 * o.marginMm
  const limit = o.maxLengthMm - 2 * o.marginMm
  const tooLarge: string[] = []
  const queue = pieces.flatMap((p) => {
    const ways = [{ w: p.widthMm, h: p.heightMm, turned: false }, ...(o.rotate ? [{ w: p.heightMm, h: p.widthMm, turned: true }] : [])].filter((s) => s.w <= inner + 0.01 && s.h <= limit + 0.01)
    if (!ways.length) tooLarge.push(p.ref)
    return ways.length ? Array.from({ length: p.copies }, () => ({ ref: p.ref, ways, area: p.widthMm * p.heightMm })) : []
  })
  queue.sort((a, b) => Math.max(...b.ways.map((w) => w.h)) - Math.max(...a.ways.map((w) => w.h)) || b.area - a.area)

  type Step = { x: number; y: number; w: number }
  const open: Array<{ steps: Step[]; placed: GangSheet['placed'] }> = []
  for (const piece of queue) {
    let best: { sheet: number; x: number; y: number; w: number; h: number; turned: boolean } | null = null
    for (let sheet = 0; !best; sheet++) {
      if (sheet === open.length) open.push({ steps: [{ x: 0, y: 0, w: inner }], placed: [] })
      const { steps } = open[sheet]
      for (const way of piece.ways) {
        for (const from of steps) {
          if (from.x + way.w > inner + 0.01) continue
          const y = Math.max(...steps.filter((s) => s.x < from.x + way.w - 0.01 && s.x + s.w > from.x + 0.01).map((s) => s.y))
          if (y + way.h > limit + 0.01) continue
          if (!best || y + way.h < best.y + best.h - 0.01 || (Math.abs(y + way.h - best.y - best.h) <= 0.01 && from.x < best.x)) best = { sheet, x: from.x, y, ...way }
        }
      }
    }
    const { steps, placed } = open[best.sheet]
    const [from, to] = [best.x, Math.min(inner, best.x + best.w + o.gapMm)]
    const next = steps.flatMap((s): Step[] => {
      const end = s.x + s.w
      return [
        ...(s.x < from ? [{ x: s.x, y: s.y, w: Math.min(end, from) - s.x }] : []),
        ...(end > to ? [{ x: Math.max(s.x, to), y: s.y, w: end - Math.max(s.x, to) }] : []),
      ]
    })
    open[best.sheet].steps = [...next, { x: from, y: best.y + best.h + o.gapMm, w: to - from }].filter((s) => s.w > 0.01).sort((a, b) => a.x - b.x)
    placed.push({ ref: piece.ref, x: o.marginMm + best.x, y: o.marginMm + best.y, widthMm: best.w, heightMm: best.h, turned: best.turned })
  }

  return {
    tooLarge,
    sheets: open.map(({ placed }) => {
      const lengthMm = Math.max(...placed.map((p) => p.y + p.heightMm)) + o.marginMm
      return { widthMm: o.filmMm, lengthMm, placed, used: placed.reduce((s, p) => s + p.widthMm * p.heightMm, 0) / (o.filmMm * lengthMm) }
    }),
  }
}

const PT = 72 / 25.4

/** The film as a PDF: every print keeps its shapes, its pictures and its real size. */
export async function gangPdf(sheet: GangSheet, plans: Map<string, { plan: RegionPlan; mirrored: boolean }>, file: string): Promise<void> {
  const doc = new PDFDocument({ size: [sheet.widthMm * PT, sheet.lengthMm * PT], margin: 0, pdfVersion: '1.4', info: { Title: 'Gang sheet', Author: BRAND, Creator: BRAND + ' Export Engine' } })
  const out = createWriteStream(file)
  doc.pipe(out)
  const known = (doc as unknown as { _imageRegistry: Record<string, unknown> })._imageRegistry
  try {
    let count = 0
    // One print at a time, so that its pictures leave the memory before the next one's come.
    for (const ref of new Set(sheet.placed.map((p) => p.ref))) {
      const { plan, mirrored } = plans.get(ref)!
      const pictures = new Map<string, { mime: string; buffer: Buffer }>()
      const { svg } = await reconstructSide(plan.snapshot, plan.side, { textMode: 'VECTOR_OUTLINES', embedAssets: true, pictures, frame: { ...plan.frame, title: plan.name, mirrored } })
      for (const [href, picture] of pictures) known[href] = await forPdf(doc, 'HG' + ++count, picture)
      for (const p of sheet.placed.filter((q) => q.ref === ref)) {
        doc.save()
        if (p.turned) doc.translate((p.x + p.widthMm) * PT, p.y * PT).rotate(90)
        else doc.translate(p.x * PT, p.y * PT)
        SVGtoPDF(doc, svg, 0, 0, {
          width: plan.widthMm * PT, height: plan.heightMm * PT, preserveAspectRatio: 'none', assumePt: false,
          warningCallback: (warning: string) => {
            if (warning.includes('failed to open image')) throw new Error('a picture in the design could not be placed')
          },
        })
        doc.restore()
      }
      for (const href of pictures.keys()) delete known[href]
    }
  } catch (err) {
    throw new AppError(500, 'GANG_FAILED', 'Could not lay out the film: ' + (err as Error).message)
  } finally {
    doc.end()
    await finished(out)
  }
}

/** Past this the picture of the film does not fit the server; the PDF always does. */
const MAX_FILM_PIXELS = 100_000_000

export async function gangPng(sheet: GangSheet, files: Map<string, string>, ppi: number, file: string): Promise<boolean> {
  const [width, height] = [pixels(sheet.widthMm, ppi), pixels(sheet.lengthMm, ppi)]
  if (width * height > MAX_FILM_PIXELS) return false
  const turned = new Map<string, string>()
  try {
    for (const p of sheet.placed) {
      if (!p.turned || turned.has(p.ref)) continue
      const name = file + '.' + turned.size + '.turned.png'
      await sharp(files.get(p.ref)!, { limitInputPixels: false }).rotate(90).png({ compressionLevel: 3 }).toFile(name)
      turned.set(p.ref, name)
    }
    await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }, limitInputPixels: false })
      .composite(sheet.placed.map((p) => ({ input: p.turned ? turned.get(p.ref)! : files.get(p.ref)!, left: Math.round((p.x / 25.4) * ppi), top: Math.round((p.y / 25.4) * ppi), limitInputPixels: false })))
      .withMetadata({ density: ppi })
      .png({ compressionLevel: 6 })
      .toFile(file)
    return true
  } finally {
    await Promise.all([...turned.values()].map((name) => rm(name, { force: true })))
  }
}
