import sharp from 'sharp'
import { reconstructSide } from '../reconstruct.js'
import { AppError } from '../../lib/errors.js'
import type { ExportAdapter, ExportOutput, ExportRequest } from './types.js'

/**
 * Production raster at exact print dimensions.
 *
 * The vector scene is rasterized once at the final pixel size rather than upscaled from a
 * screen-resolution preview, so a 300 DPI file really carries 300 DPI of detail. Text is
 * outlined first so rasterisation never depends on system font availability.
 */
export class PngExportAdapter implements ExportAdapter {
  readonly format = 'PNG' as const

  async export(request: ExportRequest): Promise<ExportOutput> {
    const result = await reconstructSide(request.snapshot, request.side, {
      textMode: 'VECTOR_OUTLINES',
      embedAssets: true,
    })
    const area = request.snapshot.printAreas[request.side]

    let buffer: Buffer
    try {
      buffer = await sharp(Buffer.from(result.svg, 'utf8'), { density: request.dpi })
        .resize(result.widthPx, result.heightPx, { fit: 'fill' })
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .withMetadata({ density: request.dpi })
        .toBuffer()
    } catch (err) {
      throw new AppError(500, 'RASTERIZE_FAILED', 'Could not rasterize the artwork: ' + (err as Error).message)
    }

    return {
      buffer,
      contentType: 'image/png',
      extension: 'png',
      actualFormat: 'PNG',
      widthPx: result.widthPx,
      heightPx: result.heightPx,
      widthMm: area?.widthMm ?? 0,
      heightMm: area?.heightMm ?? 0,
      notes: result.notes,
    }
  }
}
