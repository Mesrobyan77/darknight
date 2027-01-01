import { Router } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { validateBody } from '../../middleware/validate.js'
import { requireAuth } from '../../middleware/auth.js'
import { Design, SavedDesign } from '../../models/Design.js'
import { assertCanUseAssets } from '../uploads/assetAccess.js'
import { resolveProductAndVariant } from '../products/products.service.js'
import { saveDesignSchema, updateDesignSchema } from './design.schema.js'
import {
  collectAssetIds,
  collectFonts,
  loadDesignForRequester,
  printAreaFor,
  resolveDesignAssets,
  runValidation,
  serializeDesign,
  storePreview,
} from './designs.service.js'

export const designsRouter = Router()

/** The canvas must match the product's configured production dimensions exactly. */
function assertCanvasMatchesPrintArea(
  product: Parameters<typeof printAreaFor>[0] & { customization?: { enabled?: boolean; sides?: string[] } },
  canvas: { front: { width: number; height: number; objects?: unknown[] }; back: { width: number; height: number; objects?: unknown[] } },
): void {
  if (product.customization?.enabled === false) throw badRequest('This product cannot be customised.')
  const allowed = product.customization?.sides ?? ['FRONT', 'BACK']
  for (const side of ['FRONT', 'BACK'] as const) {
    const area = printAreaFor(product, side)
    const target = side === 'FRONT' ? canvas.front : canvas.back
    // The admin decides which zones customers may print on.
    if (!allowed.includes(side) && (target.objects?.length ?? 0) > 0) {
      throw badRequest('Printing on the ' + side.toLowerCase() + ' of this product is not available.')
    }
    if (!area) continue
    if (target.width !== area.widthPx || target.height !== area.heightPx) {
      throw badRequest(
        'The ' + side.toLowerCase() + ' canvas does not match this product print area. Reopen the design studio to refresh it.',
      )
    }
  }
}

/**
 * Creates a design. The structured canvas is the payload; previews are optional and
 * disposable. Ownership comes from the session, never from the request body.
 */
designsRouter.post(
  '/',
  validateBody(saveDesignSchema),
  ah(async (req, res) => {
    const body = req.body as z.infer<typeof saveDesignSchema>
    const { product } = await resolveProductAndVariant(body.productId, body.variantId)

    if (!product.customization?.enabled) throw badRequest('This product cannot be customised.')
    assertCanvasMatchesPrintArea(product, body.canvas)

    const objects = [...body.canvas.front.objects, ...body.canvas.back.objects]
    await assertCanUseAssets(req, collectAssetIds(objects))
    const design = await Design.create({
      userId: req.auth?.id,
      guestToken: req.auth ? undefined : req.guestToken,
      productId: body.productId,
      variantId: body.variantId,
      name: body.name,
      status: req.auth ? 'SAVED' : 'DRAFT',
      canvas: body.canvas,
      printConfiguration: body.printConfiguration,
      assets: collectAssetIds(objects).map((id) => new Types.ObjectId(id)),
      fonts: collectFonts(objects),
    })

    const [front, back] = await Promise.all([
      storePreview(body.preview?.front, String(design._id), 'FRONT'),
      storePreview(body.preview?.back, String(design._id), 'BACK'),
    ])
    if (front || back) {
      design.preview = { front, back }
      await design.save()
    }

    if (req.auth) {
      await SavedDesign.updateOne(
        { userId: req.auth.id, designId: design._id },
        { $set: { name: body.name, lastOpenedAt: new Date() } },
        { upsert: true },
      )
    }

    res.status(201).json({
      design: serializeDesign(design.toObject()),
      validation: await runValidation(product, design),
    })
  }),
)

designsRouter.get(
  '/',
  requireAuth,
  ah(async (req, res) => {
    const designs = await Design.find({ userId: req.auth!.id, status: { $ne: 'ARCHIVED' } })
      .sort({ updatedAt: -1 })
      .limit(60)
      .lean()
    res.json({ items: designs.map(serializeDesign) })
  }),
)

designsRouter.get(
  '/:id',
  ah(async (req, res) => {
    const design = await loadDesignForRequester(req.params.id, req, 'read')
    const { product, variant } = await resolveProductAndVariant(String(design.productId), String(design.variantId))

    res.json({
      design: serializeDesign(design),
      // Reopening a design needs its artwork back: URLs for rasters and sanitized markup
      // for vectors, so the editor can render without a request per object.
      assets: await resolveDesignAssets(design),
      product: {
        id: String(product._id),
        name: product.name,
        slug: product.slug,
        customization: product.customization,
      },
      variant: {
        id: String(variant._id),
        color: variant.color,
        colorHex: variant.colorHex,
        size: variant.size,
      },
      validation: await runValidation(product, design),
    })
  }),
)

designsRouter.put(
  '/:id',
  validateBody(updateDesignSchema),
  ah(async (req, res) => {
    const existing = await loadDesignForRequester(req.params.id, req, 'write')
    if (existing.status === 'ORDERED') {
      throw badRequest('This design has been ordered and can no longer be edited. Duplicate it to make changes.')
    }

    const body = req.body as Partial<z.infer<typeof saveDesignSchema>>
    const design = await Design.findById(existing._id)
    if (!design) throw notFound('Design not found.')

    const { product } = await resolveProductAndVariant(
      body.productId ?? String(design.productId),
      body.variantId ?? String(design.variantId),
    )

    if (body.name) design.name = body.name
    if (body.variantId) design.variantId = new Types.ObjectId(body.variantId)
    if (body.printConfiguration) design.printConfiguration = body.printConfiguration
    if (body.canvas) {
      assertCanvasMatchesPrintArea(product, body.canvas)
      const objects = [...body.canvas.front.objects, ...body.canvas.back.objects]
      await assertCanUseAssets(req, collectAssetIds(objects))
      design.canvas = body.canvas
      design.assets = collectAssetIds(objects).map((id) => new Types.ObjectId(id))
      design.fonts = collectFonts(objects)
    }
    if (req.auth && design.status === 'DRAFT') design.status = 'SAVED'
    if (req.auth && !design.userId) {
      design.userId = new Types.ObjectId(req.auth.id)
      design.guestToken = undefined
    }

    const [front, back] = await Promise.all([
      storePreview(body.preview?.front, String(design._id), 'FRONT'),
      storePreview(body.preview?.back, String(design._id), 'BACK'),
    ])
    design.preview = { front: front ?? design.preview?.front, back: back ?? design.preview?.back }
    await design.save()

    if (req.auth) {
      await SavedDesign.updateOne(
        { userId: req.auth.id, designId: design._id },
        { $set: { name: design.name, lastOpenedAt: new Date() } },
        { upsert: true },
      )
    }

    res.json({ design: serializeDesign(design.toObject()), validation: await runValidation(product, design) })
  }),
)

designsRouter.delete(
  '/:id',
  ah(async (req, res) => {
    const design = await loadDesignForRequester(req.params.id, req, 'write')
    // Ordered designs are archived, never deleted: production still references the snapshot.
    if (design.status === 'ORDERED') {
      await Design.updateOne({ _id: design._id }, { $set: { status: 'ARCHIVED' } })
    } else {
      await Design.deleteOne({ _id: design._id })
    }
    await SavedDesign.deleteOne({ designId: design._id })
    res.json({ ok: true })
  }),
)

designsRouter.post(
  '/:id/duplicate',
  requireAuth,
  ah(async (req, res) => {
    const source = await loadDesignForRequester(req.params.id, req, 'read')
    const copy = await Design.create({
      userId: req.auth!.id,
      productId: source.productId,
      variantId: source.variantId,
      // A number, because a word would have to be in the customer's language.
      name: source.name.replace(/ \((\d+)\)$/, '').slice(0, 112) + ' (' + (Number(/ \((\d+)\)$/.exec(source.name)?.[1] ?? 1) + 1) + ')',
      status: 'SAVED',
      canvas: source.canvas,
      printConfiguration: source.printConfiguration,
      assets: source.assets,
      fonts: source.fonts,
      preview: source.preview,
    })
    await SavedDesign.create({ userId: req.auth!.id, designId: copy._id, name: copy.name })
    res.status(201).json({ design: serializeDesign(copy.toObject()) })
  }),
)

/** Re-runs the authoritative validation without saving. Used by the studio before checkout. */
designsRouter.post(
  '/:id/validate',
  ah(async (req, res) => {
    const design = await loadDesignForRequester(req.params.id, req, 'read')
    const { product } = await resolveProductAndVariant(String(design.productId), String(design.variantId))
    res.json({ validation: await runValidation(product, design) })
  }),
)
