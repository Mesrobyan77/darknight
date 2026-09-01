import { reconstructSide } from '../reconstruct.js'
import type { ExportAdapter, ExportOutput, ExportRequest } from './types.js'

/**
 * Standards-compliant SVG. Vectors stay vectors, layers stay layers, and text is exported
 * as outlines when a font file is available or as live text when it is not.
 */
export class SvgExportAdapter implements ExportAdapter {
  readonly format = 'SVG' as const

  async export(request: ExportRequest): Promise<ExportOutput> {
    const result = await reconstructSide(request.snapshot, request.side, {
      textMode: request.textMode,
      embedAssets: true,
    })
    const area = request.snapshot.printAreas[request.side]

    return {
      buffer: Buffer.from(result.svg, 'utf8'),
      contentType: 'image/svg+xml',
      extension: 'svg',
      actualFormat: 'SVG',
      widthPx: result.widthPx,
      heightPx: result.heightPx,
      widthMm: area?.widthMm ?? 0,
      heightMm: area?.heightMm ?? 0,
      notes: result.notes,
    }
  }
}
