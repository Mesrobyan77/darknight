import { createHash } from 'node:crypto'
import sharp, { type Metadata } from 'sharp'
import { AppError, badRequest } from './errors.js'

export const RASTER_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const VECTOR_MIMES = ['image/svg+xml'] as const

/**
 * The largest picture taken in: a whole garment at print resolution needs about 62 million pixels
 * and a phone's 48 or 50 megapixel mode fits. Turning a sideways photograph holds all of it in
 * memory, and the server has 512 MB.
 */
export const MAX_PIXELS = 64_000_000

/**
 * A new upload larger than this is printed from a smaller copy (the file itself is kept beside it).
 * One side of a garment takes less than this anyway, and turning or unpacking a bigger picture did
 * not fit in the server's memory.
 */
const STORED_PIXELS = 17_000_000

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

const LIMIT = { limitInputPixels: 400_000_000 }

/**
 * Opens a stored picture. Small faults that every phone and browser overlooks (some cameras write
 * them) must not stop a print file; a picture that is not whole still does.
 */
export const openPicture = (buffer: Buffer) => sharp(buffer, { ...LIMIT, failOn: 'truncated' })

/** Reads the whole picture, small, and says whether it came through without a single complaint. */
const reads = (buffer: Buffer, failOn: 'warning' | 'truncated') =>
  sharp(buffer, { ...LIMIT, failOn }).resize(64, 64, { fit: 'inside' }).raw().toBuffer().then(() => true, () => false)

/**
 * A picture every later step can open. Good ones are returned untouched. One with small faults is
 * written anew; one whose end was lost on the way is refused, or half of the print would be grey.
 */
export async function soundPicture(buffer: Buffer): Promise<Buffer> {
  if (await reads(buffer, 'warning')) return buffer
  // Only the closing mark is missing: everything is there.
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8
  if (jpeg) {
    const closed = Buffer.concat([buffer, Buffer.from([0xff, 0xd9])])
    if (await reads(closed, 'warning')) return closed
  }
  if (!(await reads(buffer, 'truncated'))) {
    throw new AppError(422, 'IMAGE_DAMAGED', 'This picture did not arrive whole or is damaged. Send it again or choose another one.')
  }
  // Upright and in plain colours at once, so that nothing has to be carried over from the faulty file.
  const image = openPicture(buffer).rotate().toColourspace('srgb')
  return jpeg ? image.jpeg({ quality: 95, chromaSubsampling: '4:4:4', optimiseCoding: false }).toBuffer() : image.png().toBuffer()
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
    // Reading the size costs nothing whatever it is; the limit is checked before any decoding.
    meta = await sharp(buffer, { limitInputPixels: false }).metadata()
  } catch {
    throw badRequest('This file could not be read as an image. It may be corrupted or in an unsupported format.')
  }
  if ((meta.width ?? 0) * (meta.height ?? 0) > MAX_PIXELS) {
    throw new AppError(413, 'IMAGE_TOO_LARGE', 'This picture has too many pixels. Please choose a smaller one.')
  }

  if (!meta.width || !meta.height) {
    throw badRequest('This image has no readable dimensions.')
  }

  // An iPhone's own format, which this server cannot unpack; the site turns it into a JPG before sending.
  if (meta.format === 'heif' && meta.compression !== 'av1') {
    throw new AppError(422, 'HEIC_PICTURE', 'This is an iPhone HEIC picture. Save it as JPG and choose it again.')
  }
  const formatToMime: Record<string, string> = {
    png: 'image/png',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    tiff: 'image/tiff',
    heif: 'image/avif',
  }
  const mime = formatToMime[meta.format ?? '']
  if (!mime) {
    throw badRequest('Artwork must be a PNG, JPG, WEBP or SVG file.')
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

/**
 * Print files can only carry upright sRGB PNG and JPG. WebP comes out blank there, and a phone
 * photo that is merely tagged as turned comes out squashed, so both are written out plainly.
 * Anything already plain is returned untouched, without losing quality.
 *
 * `upright` turns a tagged photo the way the phone shows it. It is on for new uploads, and off
 * when printing, where the pixels must match what the customer already placed.
 */
export async function toPrintable(buffer: Buffer, upright: boolean): Promise<{ buffer: Buffer; mime: string }> {
  const meta = await openPicture(buffer).metadata()
  const turned = (meta.orientation ?? 1) > 1
  const plain = !turned && meta.space !== 'cmyk'
  // An upload keeps its WebP: it is lossless to store, and is only unpacked for the print file.
  const pixels = (meta.width ?? 0) * (meta.height ?? 0)
  const shrink = upright && pixels > STORED_PIXELS ? Math.sqrt(STORED_PIXELS / pixels) : 1
  if (shrink === 1 && plain && (meta.format === 'png' || meta.format === 'jpeg' || (upright && meta.format === 'webp'))) return { buffer, mime: 'image/' + meta.format }

  const image = openPicture(buffer)
  if (upright) image.rotate()
  // Sizes are those of the file as it lies; fitting inside a square holds whichever way it turns.
  if (shrink < 1) {
    const edge = Math.floor(Math.max(meta.width!, meta.height!) * shrink)
    image.resize(edge, edge, { fit: 'inside' })
  }
  image.toColourspace('srgb')
  return meta.hasAlpha
    ? { buffer: await image.png().toBuffer(), mime: 'image/png' }
    : // Without the second pass that shaves the file, the picture is written as it is read: a third of the memory.
      { buffer: await image.jpeg({ quality: 95, chromaSubsampling: '4:4:4', optimiseCoding: false }).toBuffer(), mime: 'image/jpeg' }
}

/**
 * The picture a print file is made from, never larger than the print can use or the server can
 * hold. `need` is its placed size at full print resolution; `maxPixels` is what the memory allows.
 * A picture already within both goes in untouched. The shape is kept and it is not turned, so it
 * lies on the garment exactly as before.
 */
export async function forPrint(
  buffer: Buffer,
  limits: { needWidth: number; needHeight: number; maxPixels: number },
): Promise<{ buffer: Buffer; mime: string; width: number; height: number; reduced: boolean }> {
  const meta = await openPicture(buffer).metadata()
  const width = meta.width ?? 1
  const height = meta.height ?? 1
  const factor = Math.min(
    1,
    Math.max(limits.needWidth / width, limits.needHeight / height),
    Math.sqrt(limits.maxPixels / (width * height)),
  )
  if (!(factor < 0.97)) return { ...(await toPrintable(buffer, false)), width, height, reduced: false }

  const size = { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) }
  const image = openPicture(buffer).resize(size.width, size.height, { fit: 'fill' }).toColourspace('srgb')
  return meta.hasAlpha
    ? { buffer: await image.png().toBuffer(), mime: 'image/png', ...size, reduced: true }
    : { buffer: await image.jpeg({ quality: 95, chromaSubsampling: '4:4:4', optimiseCoding: false }).toBuffer(), mime: 'image/jpeg', ...size, reduced: true }
}

/** Small square image used in asset lists and layer rows. */
export async function makeThumbnail(buffer: Buffer): Promise<Buffer> {
  return openPicture(buffer)
    .resize(240, 240, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer()
}

/** Screen-resolution copy used by the editor so the canvas never loads a 6000px original. */
export async function makeEditorPreview(buffer: Buffer): Promise<Buffer> {
  return openPicture(buffer)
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
