import { createHash, randomUUID } from 'node:crypto'
import path from 'node:path'
import { analyzeRaster, soundPicture, toPrintable, makeEditorPreview, makeThumbnail } from '../../lib/image.js'
import { extractSvgColors, readSvgDimensions, sanitizeSvg } from '../../lib/svg.js'
import { storage } from '../../lib/storage/index.js'
import { badRequest } from '../../lib/errors.js'
import { inTurn } from '../../lib/inTurn.js'
import { DesignAsset, type IDesignAsset } from '../../models/DesignAsset.js'
import { safeFilename } from '../../middleware/upload.js'

export interface UploadResult {
  asset: {
    id: string
    filename: string
    mime: string
    kind: 'RASTER' | 'VECTOR'
    width: number
    height: number
    size: number
    hasTransparency: boolean
    url: string
    thumbnailUrl?: string
    previewUrl?: string
    colors?: string[]
  }
  /** True when an identical file was already uploaded by this owner and was reused. */
  deduplicated: boolean
}

function keyFor(ownerId: string | undefined, ext: string, suffix = ''): string {
  const scope = ownerId ?? 'guest'
  return `design-assets/${scope}/${randomUUID()}${suffix}${ext}`
}

/**
 * Stores one piece of uploaded artwork.
 *
 * The declared MIME type and file extension are ignored for security decisions: PNG/JPG/
 * WEBP are identified by decoding the bytes, and SVG is sanitized before it is ever
 * stored or returned. Vectors keep their markup so exports stay true vector output.
 */
export async function ingestArtwork(
  buffer: Buffer,
  originalName: string,
  ownerId: string | undefined,
  guestToken?: string,
): Promise<UploadResult> {
  if (buffer.length === 0) throw badRequest('The uploaded file is empty.')

  const filename = safeFilename(originalName)
  const checksum = createHash('sha256').update(buffer).digest('hex')

  // Reuse an identical prior upload from the same owner instead of storing it twice.
  const guest = ownerId ? undefined : guestToken
  const existing = await DesignAsset.findOne(
    ownerId ? { checksum, ownerId } : { checksum, ownerId: null, guestToken: guest },
  ).lean()
  if (existing) return { asset: publicAsset(existing), deduplicated: true }

  const looksLikeSvg = /^\s*(<\?xml|<svg|<!DOCTYPE svg)/i.test(buffer.subarray(0, 512).toString('utf8'))

  const result = await (looksLikeSvg
    ? ingestVector(buffer, filename, ownerId, checksum)
    : ingestRaster(buffer, filename, ownerId))
  if (guest) await DesignAsset.updateOne({ _id: result.id }, { $set: { guestToken: guest } })
  return { asset: result, deduplicated: false }
}

async function ingestVector(
  buffer: Buffer,
  filename: string,
  ownerId: string | undefined,
  checksum: string,
): Promise<UploadResult['asset']> {
  const markup = sanitizeSvg(buffer.toString('utf8'))
  const clean = Buffer.from(markup, 'utf8')
  const dims = readSvgDimensions(markup)

  const key = keyFor(ownerId, '.svg')
  const visibility = ownerId ? 'private' : 'private'
  await storage().put(key, clean, { contentType: 'image/svg+xml', visibility })

  const doc = await DesignAsset.create({
    ownerId,
    filename,
    storageKey: key,
    mime: 'image/svg+xml',
    kind: 'VECTOR',
    size: clean.length,
    width: Math.round(dims.width),
    height: Math.round(dims.height),
    hasTransparency: true,
    checksum,
    svgMarkup: markup,
    isPublic: false,
  })

  return { ...publicAsset(doc.toObject()), colors: extractSvgColors(markup) }
}

async function ingestRaster(
  original: Buffer,
  filename: string,
  ownerId: string | undefined,
): Promise<UploadResult['asset']> {
  // Only the decoding waits its turn: sending the files away must not hold up other customers.
  const { checksum, buffer, analysis, thumb, preview, sent } = await inTurn(async () => {
    // The original is checked first, and its checksum is kept so the same file is recognised again.
    const sent = await analyzeRaster(original)
    const { buffer } = await toPrintable(await soundPicture(original), true)
    const analysis = await analyzeRaster(buffer)
    return { checksum: sent.checksum, sent, buffer, analysis, thumb: await makeThumbnail(buffer), preview: await makeEditorPreview(buffer) }
  })
  const ending = (format: string) => (format === 'jpeg' ? '.jpg' : format === 'heif' ? '.avif' : `.${format}`)
  const ext = ending(analysis.format)

  const key = keyFor(ownerId, ext)
  const thumbKey = keyFor(ownerId, '.webp', '-thumb')
  const previewKey = keyFor(ownerId, '.webp', '-preview')
  // When the picture had to be turned or written anew, the untouched file is kept beside it.
  const originalKey = buffer === original ? undefined : keyFor(ownerId, ending(sent.format), '-original')

  await Promise.all([
    originalKey ? storage().put(originalKey, original, { contentType: sent.mime, visibility: 'private' }) : null,
    storage().put(key, buffer, { contentType: analysis.mime, visibility: 'private' }),
    storage().put(thumbKey, thumb, { contentType: 'image/webp', visibility: 'private' }),
    storage().put(previewKey, preview, { contentType: 'image/webp', visibility: 'private' }),
  ])

  const doc = await DesignAsset.create({
    ownerId,
    filename,
    storageKey: key,
    originalKey,
    thumbnailKey: thumbKey,
    previewKey,
    mime: analysis.mime,
    kind: 'RASTER',
    size: analysis.size,
    width: analysis.width,
    height: analysis.height,
    sourceDpi: analysis.sourceDpi,
    hasTransparency: analysis.hasTransparency,
    checksum,
    isPublic: false,
  })

  return publicAsset(doc.toObject())
}

export function publicAsset(asset: IDesignAsset): UploadResult['asset'] {
  const visibility = asset.isPublic ? 'public' : 'private'
  return {
    id: String(asset._id),
    filename: asset.filename,
    mime: asset.mime,
    kind: asset.kind,
    width: asset.width,
    height: asset.height,
    size: asset.size,
    hasTransparency: asset.hasTransparency,
    url: storage().url(asset.storageKey, visibility),
    thumbnailUrl: asset.thumbnailKey ? storage().url(asset.thumbnailKey, visibility) : undefined,
    previewUrl: asset.previewKey ? storage().url(asset.previewKey, visibility) : undefined,
  }
}

export { path }
