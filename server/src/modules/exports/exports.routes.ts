import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest } from '../../lib/errors.js'
import { inTurn } from '../../lib/inTurn.js'
import { validateBody } from '../../middleware/validate.js'
import { uploadLimiter } from '../../middleware/rateLimit.js'
import { Product } from '../../models/Product.js'
import { EXPORT_FORMATS, GARMENT_SIDES } from '../../types/enums.js'
import { loadDesignForRequester, runValidation } from '../designs/designs.service.js'
import { freezeDesign } from '../orders/snapshot.service.js'
import { exportEngine } from '../../exports/ExportEngine.js'

export const exportsRouter = Router()

const exportSchema = z.object({
  format: z.enum(EXPORT_FORMATS),
  side: z.enum(GARMENT_SIDES),
  textMode: z.enum(['VECTOR_OUTLINES', 'EDITABLE_TEXT']).default('VECTOR_OUTLINES'),
})

/**
 * Exports a design the caller owns.
 *
 * The design is frozen first, exactly as it would be at checkout, so what the customer
 * downloads is byte-for-byte the pipeline production uses.
 */
exportsRouter.post(
  '/designs/:id',
  uploadLimiter,
  validateBody(exportSchema),
  ah(async (req, res) => {
    const body = req.body as z.infer<typeof exportSchema>
    const design = await loadDesignForRequester(req.params.id, req, 'read')
    const product = await Product.findById(design.productId).lean()
    if (!product) throw badRequest('This product is no longer available.')

    const validation = await runValidation(product, design)
    if (!validation.valid) {
      throw badRequest('This design has issues that must be fixed before it can be exported.', {
        issues: validation.issues,
      })
    }

    const snapshot = await freezeDesign(design, product)
    const result = await inTurn(() => exportEngine().export(snapshot, body.format, body.side, { textMode: body.textMode }))

    const safeName = design.name.replace(/[^\p{L}\p{N}\-_ ]/gu, '').trim().replace(/\s+/g, '-') || 'design'
    const filename = safeName + '-' + body.side.toLowerCase() + '.' + result.extension

    res.setHeader('Content-Type', result.contentType)
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(filename))
    res.setHeader('X-Export-Actual-Format', result.actualFormat)
    if (result.formatNotice) res.setHeader('X-Export-Format-Notice', encodeURIComponent(result.formatNotice))
    res.setHeader('X-Export-Dimensions', result.widthPx + 'x' + result.heightPx)
    res.send(result.buffer)
  }),
)

/**
 * Reports what each format will actually produce, so the UI can label the Illustrator
 * option honestly.
 */
exportsRouter.get(
  '/formats',
  ah(async (_req, res) => {
    res.json({
      formats: [
        { format: 'PNG', label: 'PNG', actual: 'PNG', description: 'Flattened raster at full production resolution.', vector: false },
        { format: 'SVG', label: 'SVG', actual: 'SVG', description: 'Layered vector artwork with outlined text.', vector: true },
        { format: 'PDF', label: 'PDF', actual: 'PDF', description: 'Print-ready vector PDF sized to the physical print area.', vector: true },
        {
          format: 'AI',
          label: 'Adobe Illustrator',
          actual: 'PDF',
          description:
            'An .ai file with a PDF inside: Illustrator opens it with editable paths, without named layers.',
          vector: true,
        },
      ],
    })
  }),
)
