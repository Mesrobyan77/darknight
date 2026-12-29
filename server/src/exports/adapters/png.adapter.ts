import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { reconstructSide } from '../reconstruct.js'
import { objectBounds } from '../../services/designValidation.service.js'
import { AppError } from '../../lib/errors.js'
import type { DesignObject } from '../../types/design.js'
import type { ExportAdapter, ExportOutput, ExportRequest } from './types.js'

/** Rasterising more than this at once does not fit in the memory of a small server. */
const MAX_PIXELS = 12_000_000

/**
 * Production raster, trimmed to the artwork the way transfer printing expects it.
 *
 * A chest logo keeps its full 300 DPI; an all-over print uses the highest resolution the
 * pixel limit allows. The PDF and SVG keep the whole garment, so the position is never lost.
 *
 * The vector scene is rasterized once at the final pixel size rather than upscaled from a
 * screen-resolution preview, so a 300 DPI file really carries 300 DPI of detail. Text is
 * outlined first so rasterisation never depends on system font availability.
 */
export class PngExportAdapter implements ExportAdapter {
  readonly format = 'PNG' as const

  async export(request: ExportRequest): Promise<ExportOutput> {
    const pictures = new Map<string, { mime: string; buffer: Buffer }>()
    const result = await reconstructSide(request.snapshot, request.side, {
      textMode: 'VECTOR_OUTLINES',
      embedAssets: true,
      pictures,
    })
    const area = request.snapshot.printAreas[request.side]
    const canvas = request.side === 'FRONT' ? request.snapshot.front : request.snapshot.back
    const mmPerPx = (area?.widthMm || (canvas.width / request.dpi) * 25.4) / canvas.width

    // The part of the artwork that lies on the garment, rounded outwards to whole units.
    const boxes = canvas.objects.filter((o) => !o.hidden).map((o) => ({ b: objectBounds(o), s: strokeMargin(o) }))
    const left = Math.max(0, Math.floor(Math.min(...boxes.map(({ b, s }) => b.x - s))))
    const top = Math.max(0, Math.floor(Math.min(...boxes.map(({ b, s }) => b.y - s))))
    const width = Math.min(canvas.width, Math.ceil(Math.max(...boxes.map(({ b, s }) => b.x + b.width + s)))) - left
    const height = Math.min(canvas.height, Math.ceil(Math.max(...boxes.map(({ b, s }) => b.y + b.height + s)))) - top
    if (!(width > 0 && height > 0)) throw new AppError(500, 'RASTERIZE_FAILED', 'There is no visible artwork to print.')

    const widthMm = width * mmPerPx
    const heightMm = height * mmPerPx
    const squareInches = (widthMm * heightMm) / 25.4 ** 2
    const dpi = Math.min(request.dpi, Math.floor(Math.sqrt(MAX_PIXELS / squareInches)))
    const widthPx = Math.max(1, Math.round((widthMm / 25.4) * dpi))
    const heightPx = Math.max(1, Math.round((heightMm / 25.4) * dpi))

    const svg = result.svg.replace(
      /width="[^"]*" height="[^"]*" viewBox="[^"]*"/,
      () => 'width="' + widthPx + '" height="' + heightPx + '" viewBox="' + [left, top, width, height].join(' ') + '"',
    )

    const buffer = await rasterise(svg, pictures, (image) => image.resize(widthPx, heightPx, { fit: 'fill' }).png({ compressionLevel: 6 }).withMetadata({ density: dpi }).toBuffer())

    return {
      buffer,
      contentType: 'image/png',
      extension: 'png',
      actualFormat: 'PNG',
      widthPx,
      heightPx,
      widthMm,
      heightMm,
      notes: result.notes,
      region: { leftMm: left * mmPerPx, topMm: top * mmPerPx, widthMm, heightMm, dpi },
    }
  }
}

/**
 * Draws an SVG as pixels. The pictures are laid beside the drawing as files: written into it as
 * text they were held several times over, more than the small server has.
 */
export async function rasterise<T>(svg: string, pictures: Map<string, { mime: string; buffer: Buffer }>, use: (image: Sharp) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'print-'))
  try {
    let linked = svg
    let count = 0
    for (const [href, picture] of pictures) {
      const name = 'p' + ++count + '.' + picture.mime.split('/')[1]
      await writeFile(join(folder, name), picture.buffer)
      linked = linked.replaceAll('xlink:href="' + href + '"', 'xlink:href="' + name + '"')
    }
    const drawing = join(folder, 'print.svg')
    await writeFile(drawing, linked)
    return await use(sharp(drawing, { density: 72, unlimited: true, limitInputPixels: false }))
  } catch (err) {
    throw new AppError(500, 'RASTERIZE_FAILED', 'Could not rasterize the artwork: ' + (err as Error).message)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

/** Outlines are drawn half outside the box, and glyphs can overhang their line a little. */
function strokeMargin(obj: DesignObject): number {
  if (obj.type === 'text') return obj.fontSize * (obj.scaleY ?? 1) * 0.35 + (obj.strokeWidth ?? 0)
  if (obj.type === 'shape') return obj.strokeWidth ?? 0
  if (obj.type === 'path') return Math.max(obj.width * (obj.scaleX ?? 1), obj.height * (obj.scaleY ?? 1)) * 0.05
  return 0
}
