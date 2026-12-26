import { BRAND } from '../../config/brand.js'
import PDFDocument from 'pdfkit'
import SVGtoPDF from 'svg-to-pdfkit'
import { reconstructSide } from '../reconstruct.js'
import { AppError } from '../../lib/errors.js'
import type { ExportFormat } from '../../types/enums.js'
import type { ExportAdapter, ExportOutput, ExportRequest } from './types.js'

const MM_TO_PT = 72 / 25.4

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
    const result = await reconstructSide(request.snapshot, request.side, {
      textMode: request.textMode,
      embedAssets: true,
    })

    const area = request.snapshot.printAreas[request.side]
    const widthMm = area?.widthMm || (result.widthPx / request.dpi) * 25.4
    const heightMm = area?.heightMm || (result.heightPx / request.dpi) * 25.4
    const pageWidth = widthMm * MM_TO_PT
    const pageHeight = heightMm * MM_TO_PT

    const doc = new PDFDocument({
      size: [pageWidth, pageHeight],
      margin: 0,
      compress: !this.illustratorMode,
      info: {
        Title: request.snapshot.name + ' - ' + request.side,
        Author: BRAND,
        Subject: 'Production artwork, ' + request.dpi + ' DPI, ' + widthMm.toFixed(1) + 'x' + heightMm.toFixed(1) + ' mm',
        Creator: BRAND + ' Export Engine',
        Keywords: [request.side, 'production', 'vector', request.dpi + 'dpi'].join(', '),
      },
    })

    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c))
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)
    })

    try {
      SVGtoPDF(doc, result.svg, 0, 0, {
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
    const buffer = await done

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
