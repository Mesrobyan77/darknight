import { Router } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { ah } from '../../lib/asyncHandler.js'
import { notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { Inventory, InventoryTransaction } from '../../models/Inventory.js'
import { Product } from '../../models/Product.js'
import { ProductVariant } from '../../models/ProductVariant.js'
import { adjustStock } from '../../services/inventory.service.js'
import { containsRegex } from '../../lib/regex.js'

export const adminInventoryRouter = Router()

adminInventoryRouter.get(
  '/',
  requirePermission('inventory:read'),
  validateQuery(
    z.object({
      lowOnly: z.enum(['true', 'false']).optional(),
      search: z.string().trim().max(120).optional(),
      page: z.coerce.number().int().min(1).default(1),
    }),
  ),
  ah(async (req, res) => {
    const q = query<{ lowOnly?: string; search?: string; page: number }>(req)
    const limit = 50

    let variantFilter: Record<string, unknown> = {}
    if (q.search) {
      const rx = containsRegex(q.search)
      const productIds = await Product.distinct('_id', { name: rx })
      variantFilter = { $or: [{ sku: rx }, { productId: { $in: productIds } }] }
    }

    const variants = await ProductVariant.find(variantFilter).lean()
    const variantMap = new Map(variants.map((v) => [String(v._id), v]))
    const products = await Product.find({ _id: { $in: [...new Set(variants.map((v) => String(v.productId)))] } })
      .select('name nameHy slug')
      .lean()
    const productMap = new Map(products.map((p) => [String(p._id), p]))

    const filter: Record<string, unknown> = { variantId: { $in: variants.map((v) => v._id) } }
    if (q.lowOnly === 'true') filter.$expr = { $lte: [{ $subtract: ['$stock', '$reserved'] }, '$lowStockThreshold'] }

    const [rows, total] = await Promise.all([
      Inventory.find(filter).skip((q.page - 1) * limit).limit(limit).lean(),
      Inventory.countDocuments(filter),
    ])

    res.json({
      items: rows.map((row) => {
        const variant = variantMap.get(String(row.variantId))
        const product = variant ? productMap.get(String(variant.productId)) : undefined
        return {
          id: String(row._id),
          variantId: String(row.variantId),
          productName: product?.name ?? 'Unknown product',
          productSlug: product?.slug,
          sku: variant?.sku ?? '',
          color: variant?.color ?? '',
          colorHex: variant?.colorHex ?? '#000000',
          size: variant?.size ?? '',
          stock: row.stock,
          reserved: row.reserved,
          available: Math.max(0, row.stock - row.reserved),
          lowStockThreshold: row.lowStockThreshold,
          low: row.stock - row.reserved <= row.lowStockThreshold,
        }
      }),
      page: q.page,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    })
  }),
)

adminInventoryRouter.patch(
  '/:variantId',
  requirePermission('inventory:write'),
  validateBody(
    z.object({
      stock: z.number().int().min(0).optional(),
      lowStockThreshold: z.number().int().min(0).optional(),
      note: z.string().trim().max(300).optional(),
    }),
  ),
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.variantId)) throw notFound('Variant not found.')
    const variantId = new Types.ObjectId(req.params.variantId)

    if (req.body.stock !== undefined) {
      await adjustStock(variantId, req.body.stock, req.auth!.id, req.body.note)
    }
    if (req.body.lowStockThreshold !== undefined) {
      await Inventory.updateOne({ variantId }, { $set: { lowStockThreshold: req.body.lowStockThreshold } })
    }

    const updated = await Inventory.findOne({ variantId }).lean()
    if (!updated) throw notFound('No inventory record for this variant.')
    res.json({ stock: updated.stock, reserved: updated.reserved, available: Math.max(0, updated.stock - updated.reserved) })
  }),
)

/** Full audit trail of stock movement for one variant. */
adminInventoryRouter.get(
  '/:variantId/history',
  requirePermission('inventory:read'),
  ah(async (req, res) => {
    const rows = await InventoryTransaction.find({ variantId: req.params.variantId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
    res.json({
      items: rows.map((r) => ({
        reason: r.reason,
        stockDelta: r.stockDelta,
        reservedDelta: r.reservedDelta,
        orderId: r.orderId ? String(r.orderId) : undefined,
        note: r.note,
        at: r.createdAt,
      })),
    })
  }),
)
