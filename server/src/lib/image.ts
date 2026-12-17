import { createHash } from 'node:crypto'
import sharp, { type Metadata } from 'sharp'
import { badRequest } from './errors.js'

export const RASTER_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const VECTOR_MIMES = ['image/svg+xml'] as const

export interface RasterAnalysis {
  width: number
  height: number
  format: string
  mime: string
  hasTransparency: boolean
  sourceDpi?: number
  checksum: string
  size: number
}

/**
 * Inspects the actual bytes of an upload.
 *
 * The client-provided MIME type and file extension are treated as untrusted hints; the
 * real format is whatever the decoder finds. A file that cannot be decoded is rejected.
 */
export async function analyzeRaster(buffer: Buffer): Promise<RasterAnalysis> {
  let meta: Metadata
  try {
    meta = await sharp(buffer, { limitInputPixels: 400_000_000 }).metadata()
  } catch {
    throw badRequest('This file could not be read as an image. It may be corrupted or in an unsupported format.')
  }

  if (!meta.width || !meta.height) {
    throw badRequest('This image has no readable dimensions.')
  }

  const formatToMime: Record<string, string> = {
    png: 'image/png',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    webp: 'image/webp',
  }
  const mime = formatToMime[meta.format ?? '']
  if (!mime) {
    throw badRequest('Only PNG, JPG, WEBP and SVG artwork can be uploaded.')
  }

  return {
    width: meta.width,
    height: meta.height,
    format: meta.format!,
    mime,
    hasTransparency: Boolean(meta.hasAlpha),
    sourceDpi: meta.density,
    checksum: createHash('sha256').update(buffer).digest('hex'),
    size: buffer.length,
  }
}

/** Small square image used in asset lists and layer rows. */
export async function makeThumbnail(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize(240, 240, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer()
}

/** Screen-resolution copy used by the editor so the canvas never loads a 6000px original. */
export async function makeEditorPreview(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer()
}

export type PrintQuality = 'EXCELLENT' | 'GOOD' | 'LOW'

export interface PrintQualityReport {
  quality: PrintQuality
  /** Effective DPI the artwork will be printed at, at its current placed size. */
  effectiveDpi: number
  printedWidthMm: number
  printedHeightMm: number
}

/**
 * Computes real print quality from source resolution against the physical printed size.
 *
 * This is a measurement, not a label: effective DPI is the source pixel count spread over
 * the millimetres the artwork actually occupies on the garment.
 */
export function assessPrintQuality(
  naturalWidthPx: number,
  naturalHeightPx: number,
  placedWidthPx: number,
  placedHeightPx: number,
  canvasWidthPx: number,
  canvasWidthMm: number,
): PrintQualityReport {
  const mmPerPx = canvasWidthMm / canvasWidthPx
  const printedWidthMm = placedWidthPx * mmPerPx
  const printedHeightMm = placedHeightPx * mmPerPx

  const printedWidthInches = printedWidthMm / 25.4
  const effectiveDpi = printedWidthInches > 0 ? naturalWidthPx / printedWidthInches : 0

  let quality: PrintQuality = 'LOW'
  if (effectiveDpi >= 280) quality = 'EXCELLENT'
  else if (effectiveDpi >= 150) quality = 'GOOD'

  return {
    quality,
    effectiveDpi: Math.round(effectiveDpi),
    printedWidthMm: Math.round(printedWidthMm * 10) / 10,
    printedHeightMm: Math.round(printedHeightMm * 10) / 10,
  }
}

/** Renders artwork at exact production pixel dimensions for a 300 DPI print file. */
export async function renderAtProductionSize(
  buffer: Buffer,
  widthPx: number,
  heightPx: number,
): Promise<Buffer> {
  return sharp(buffer)
    .resize(Math.round(widthPx), Math.round(heightPx), { fit: 'fill', kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toBuffer()
}
