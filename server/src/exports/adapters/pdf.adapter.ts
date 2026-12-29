import { BRAND } from '../../config/brand.js'
import { promisify } from 'node:util'
import { deflate as deflateRaw } from 'node:zlib'
import sharp from 'sharp'
import PDFDocument from 'pdfkit'
import SVGtoPDF from 'svg-to-pdfkit'
import { reconstructSide } from '../reconstruct.js'
import { AppError } from '../../lib/errors.js'
import type { ExportFormat } from '../../types/enums.js'
import type { ExportAdapter, ExportOutput, ExportRequest } from './types.js'

const deflate = promisify(deflateRaw)

const MM_TO_PT = 72 / 25.4

/**
 * The picture as a ready PDF image. Given a PNG, the library reads it byte by byte into an array
 * and unpacks any transparency in its own code: more than a gigabyte for one large cut-out
 * photograph, and the small server died mid-download. So a PNG or WEBP is unpacked natively here
 * and handed over as plain compressed pixels and a mask. No pixel changes. A JPEG goes in as it is.
 */
export async function forPdf(doc: PDFKit.PDFDocument, label: string, picture: { mime: string; buffer: Buffer }): Promise<unknown> {
  if (picture.mime === 'image/jpeg') return (doc as unknown as { openImage(b: Buffer): unknown }).openImage(picture.buffer)

  const source = () => sharp(picture.buffer, { limitInputPixels: 400_000_000 }).toColourspace('srgb')
  const { hasAlpha, width, height } = await source().metadata()
  const pixels = await deflate(await source().removeAlpha().raw().toBuffer())
  const mask = hasAlpha ? await deflate(await source().extractChannel('alpha').toColourspace('b-w').raw().toBuffer()) : undefined

  const shape = { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, BitsPerComponent: 8, Filter: 'FlateDecode' }
  return {
    label,
    width,
    height,
    obj: null as unknown,
    embed(this: { obj: unknown }, into: PdfRefs) {
      if (this.obj) return
      const image = into.ref({ ...shape, ColorSpace: 'DeviceRGB' })
      if (mask) {
        const see = into.ref({ ...shape, ColorSpace: 'DeviceGray' })
        see.end(mask)
        image.data.SMask = see
      }
      image.end(pixels)
      this.obj = image
    },
  }
}

interface PdfRefs {
  ref(data: Record<string, unknown>): { data: Record<string, unknown>; end(chunk: Buffer): void }
}

/** One page of exactly this size with the drawing on it, shapes as shapes and pictures as they are. */
export async function drawPdf(input: {
  svg: string
  pictures: Map<string, { mime: string; buffer: Buffer }>
  widthMm: number
  heightMm: number
  title: string
  subject: string
  keywords: string[]
  compress?: boolean
}): Promise<Buffer> {
  const pageWidth = input.widthMm * MM_TO_PT
  const pageHeight = input.heightMm * MM_TO_PT
  const doc = new PDFDocument({
    // See-through pictures came into PDF with 1.4.
    pdfVersion: '1.4',
    size: [pageWidth, pageHeight],
    margin: 0,
    compress: input.compress ?? true,
    info: { Title: input.title, Author: BRAND, Subject: input.subject, Creator: BRAND + ' Export Engine', Keywords: input.keywords.join(', ') },
  })
  // The page is the print: nothing is trimmed off it and nothing bleeds past it.
  const box = [0, 0, pageWidth, pageHeight]
  Object.assign(doc.page.dictionary.data, { CropBox: box, BleedBox: box, TrimBox: box, ArtBox: box })

  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  try {
    // The library that draws the SVG asks the document for each picture by its href: put the
    // light version there before it asks.
    const known = (doc as unknown as { _imageRegistry: Record<string, unknown> })._imageRegistry
    let count = 0
    for (const [href, picture] of input.pictures) known[href] = await forPdf(doc, 'HG' + ++count, picture)
    SVGtoPDF(doc, input.svg, 0, 0, {
      width: pageWidth,
      height: pageHeight,
      preserveAspectRatio: 'none',
      assumePt: false,
      // The library only warns when a picture does not open, and leaves its place empty.
      warningCallback: (warning: string) => {
        if (warning.includes('failed to open image')) throw new Error('a picture in the design could not be placed')
      },
    })
  } catch (err) {
    doc.end()
    throw new AppError(500, 'PDF_FAILED', 'Could not build the vector PDF: ' + (err as Error).message)
  }

  doc.end()
  return done
}

/**
 * True vector PDF.
 *
 * The reconstructed scene is drawn into the document as paths, not as an embedded picture
 * of the artwork, so every shape, outlined glyph and uploaded vector stays editable and
 * scales without loss. The page is sized to the physical print area in millimetres.
 */
export class PdfExportAdapter implements ExportAdapter {
  readonly format: ExportFormat = 'PDF'

  protected illustratorMode = false

  async export(request: ExportRequest): Promise<ExportOutput> {
    const pictures = new Map<string, { mime: string; buffer: Buffer }>()
    const result = await reconstructSide(request.snapshot, request.side, {
      textMode: request.textMode,
      embedAssets: true,
      pictures,
    })

    const area = request.snapshot.printAreas[request.side]
    const widthMm = area?.widthMm || (result.widthPx / request.dpi) * 25.4
    const heightMm = area?.heightMm || (result.heightPx / request.dpi) * 25.4

    const buffer = await drawPdf({
      svg: result.svg,
      pictures,
      widthMm,
      heightMm,
      title: request.snapshot.name + ' - ' + request.side,
      subject: 'Artwork, ' + widthMm.toFixed(1) + 'x' + heightMm.toFixed(1) + ' mm',
      keywords: [request.side],
      compress: !this.illustratorMode,
    })

    return {
      buffer,
      contentType: 'application/pdf',
      extension: 'pdf',
      actualFormat: 'PDF',
      widthPx: result.widthPx,
      heightPx: result.heightPx,
      widthMm,
      heightMm,
      notes: result.notes,
    }
  }
}
