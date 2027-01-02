import { Router } from 'express'
import { isValidObjectId } from 'mongoose'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, forbidden, notFound } from '../../lib/errors.js'
import { artworkUpload } from '../../middleware/upload.js'
import { uploadLimiter } from '../../middleware/rateLimit.js'
import { storage } from '../../lib/storage/index.js'
import { DesignAsset } from '../../models/DesignAsset.js'
import { STAFF_ROLES } from '../../types/enums.js'
import { cutBackground } from '../../lib/cutout.js'
import { inTurn } from '../../lib/inTurn.js'
import { validateBody } from '../../middleware/validate.js'
import { assertCanUseAssets } from './assetAccess.js'
import { ingestArtwork, publicAsset } from './uploads.service.js'
import { extractSvgColors } from '../../lib/svg.js'

export const uploadsRouter = Router()

uploadsRouter.post(
  '/design-assets',
  uploadLimiter,
  artworkUpload.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw badRequest('No file was received. Choose a PNG, JPG, WEBP or SVG file.')
    const result = await ingestArtwork(req.file.buffer, req.file.originalname, req.auth?.id, req.guestToken)
    res.status(result.deduplicated ? 200 : 201).json(result)
  }),
)

/** Assets the customer has already uploaded, so they can reuse artwork across designs. */
uploadsRouter.get(
  '/design-assets',
  ah(async (req, res) => {
    if (!req.auth) {
      res.json({ items: [] })
      return
    }
    const assets = await DesignAsset.find({ ownerId: req.auth.id }).sort({ createdAt: -1 }).limit(60).lean()
    res.json({ items: assets.map(publicAsset) })
  }),
)

/** One picture, for whoever may use it: the studio goes back to the one with its background. */
uploadsRouter.get(
  '/design-assets/:id',
  ah(async (req, res) => {
    const asset = isValidObjectId(req.params.id) && (await DesignAsset.findById(req.params.id).lean())
    if (!asset) throw notFound('Picture not found.')
    await assertCanUseAssets(req, [req.params.id])
    res.json({ asset: publicAsset(asset) })
  }),
)

/** A copy without its plain background. The picture itself is kept, so it can always be put back. */
uploadsRouter.post(
  '/design-assets/:id/cutout',
  uploadLimiter,
  validateBody(z.object({ inside: z.boolean().default(false) })),
  ah(async (req, res) => {
    const asset = isValidObjectId(req.params.id) && (await DesignAsset.findById(req.params.id).lean())
    if (!asset || asset.kind !== 'RASTER') throw notFound('Picture not found.')
    await assertCanUseAssets(req, [req.params.id])
    const picture = await storage().get(asset.storageKey)
    const cut = await inTurn(() => cutBackground(picture, req.body.inside))
    // The same picture cut the same way gives the same file, which is then found instead of stored again.
    res.status(201).json(await ingestArtwork(cut, asset.filename, req.auth?.id, req.guestToken))
  }),
)

/** Inline SVG source, used by the editor to render vectors without rasterizing them. */
uploadsRouter.get(
  '/design-assets/:id/svg',
  ah(async (req, res) => {
    const asset = isValidObjectId(req.params.id) && (await DesignAsset.findById(req.params.id).select('+svgMarkup kind').lean())
    if (!asset || asset.kind !== 'VECTOR') throw notFound('Vector artwork not found.')
    await assertCanUseAssets(req, [req.params.id])
    res.json({ markup: asset.svgMarkup ?? '', colors: extractSvgColors(asset.svgMarkup ?? '') })
  }),
)

/**
 * Authorized delivery of private customer artwork. Ownership is enforced here; guessing an
 * object key is not enough to read someone else's uploads.
 */
uploadsRouter.get(
  '/file/*',
  ah(async (req, res) => {
    const key = decodeURIComponent((req.params as unknown as Record<string, string>)[0] ?? '')
    if (!key) throw badRequest('No file key supplied.')

    const asset = await DesignAsset.findOne({
      $or: [{ storageKey: key }, { thumbnailKey: key }, { previewKey: key }],
    })
      .select('ownerId isPublic mime')
      .lean()

    if (!asset) throw notFound('File not found.')
    assertCanRead(req, asset)

    const buffer = await storage().get(key)
    // The small copies are WEBP whatever the picture itself is.
    res.setHeader('Content-Type', key.endsWith('.webp') ? 'image/webp' : asset.mime)
    // A key never gets another picture, so the browser need not ask again.
    res.setHeader('Cache-Control', 'private, max-age=2592000, immutable')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // Never let an SVG execute in the origin context when fetched directly.
    if (asset.mime === 'image/svg+xml') res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
    res.send(buffer)
  }),
)

function assertCanRead(
  req: { auth?: { id: string; role: string } },
  asset: { ownerId?: unknown; isPublic?: boolean },
): void {
  if (asset.isPublic) return
  if (!asset.ownerId) return // Guest-uploaded artwork is addressed only by its random key.
  if (!req.auth) throw forbidden('Sign in to view this file.')
  if (String(asset.ownerId) === req.auth.id) return
  if (STAFF_ROLES.includes(req.auth.role as 'ADMIN')) return
  throw forbidden('You do not have access to this file.')
}
