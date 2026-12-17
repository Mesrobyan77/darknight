import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { Category } from '../../models/Category.js'
import { Inventory } from '../../models/Inventory.js'
import { Product, type IProduct } from '../../models/Product.js'
import { ProductVariant } from '../../models/ProductVariant.js'
import { AUDIENCES, PRODUCT_TYPES, SIZES } from '../../types/enums.js'
import { adjustStock } from '../../services/inventory.service.js'
import { containsRegex } from '../../lib/regex.js'
import { groupVariants, serializeProduct } from '../products/products.service.js'
import type { Types } from 'mongoose'

export const adminCatalogRouter = Router()

const printAreaSchema = z.object({
  widthPx: z.number().int().positive(),
  heightPx: z.number().int().positive(),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  placement: z.object({
    topPct: z.number(),
    leftPct: z.number(),
    widthPct: z.number(),
    heightPct: z.number(),
  }),
})

const pricingRulesDefault = { frontPrint: 2000, backPrint: 2500, premiumPrint: 1500, minimumDpi: 150 }

const productSchema = z.object({
  name: z.string().trim().min(1).max(160),
  nameHy: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[a-z0-9-]+$/, 'Slug may contain lowercase letters, numbers and hyphens'),
  description: z.string().max(4000).default(''),
  descriptionHy: z.string().max(4000).default(''),
  categoryId: z.string().regex(/^[a-f0-9]{24}$/i),
  type: z.enum(PRODUCT_TYPES),
  audience: z.enum(AUDIENCES).default('UNISEX'),
  basePrice: z.number().int().min(0),
  compareAtPrice: z.number().int().min(0).optional(),
  images: z
    .array(z.object({ url: z.string().min(1), alt: z.string().optional(), primary: z.boolean().optional() }))
    .default([]),
  badges: z.array(z.string().max(40)).default([]),
  materials: z.string().max(500).optional(),
  materialsHy: z.string().max(500).optional(),
  care: z.string().max(500).optional(),
  customization: z
    .object({
      enabled: z.boolean().default(true),
      sides: z.array(z.enum(['FRONT', 'BACK'])).default(['FRONT', 'BACK']),
      dpi: z.number().int().min(72).max(1200).default(300),
      printAreas: z.record(z.string(), printAreaSchema).default({}),
      pricingRules: z
        .object({
          frontPrint: z.number().int().min(0).default(2000),
          backPrint: z.number().int().min(0).default(2500),
          premiumPrint: z.number().int().min(0).default(1500),
          minimumDpi: z.number().int().min(72).default(150),
        })
        .default(pricingRulesDefault),
    })
    .default({ enabled: true, sides: ['FRONT', 'BACK'], dpi: 300, printAreas: {}, pricingRules: pricingRulesDefault }),
  featured: z.boolean().default(false),
  bestseller: z.boolean().default(false),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
})

const variantSchema = z.object({
  color: z.string().trim().min(1),
  colorHy: z.string().trim().min(1),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  size: z.enum(SIZES),
  sku: z.string().trim().min(1).max(60),
  price: z.number().int().min(0),
  priceModifier: z.number().int().default(0),
  mockups: z.record(z.string(), z.string()).default({}),
  placements: z.record(z.string(), z.object({ topPct: z.number(), leftPct: z.number(), widthPct: z.number(), heightPct: z.number() })).optional(),
  images: z.array(z.string()).default([]),
  active: z.boolean().default(true),
  stock: z.number().int().min(0).default(0),
})

adminCatalogRouter.get(
  '/products',
  requirePermission('products:read'),
  validateQuery(z.object({ search: z.string().optional(), page: z.coerce.number().int().min(1).default(1) })),
  ah(async (req, res) => {
    const q = query<{ search?: string; page: number }>(req)
    const filter: Record<string, unknown> = {}
    if (q.search) filter.name = containsRegex(q.search)

    const limit = 25
    const [rows, total] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * limit)
        .limit(limit)
        .lean<Array<IProduct & { _id: Types.ObjectId }>>(),
      Product.countDocuments(filter),
    ])

    const variantCounts = await ProductVariant.aggregate([
      { $match: { productId: { $in: rows.map((r) => r._id) } } },
      { $group: { _id: '$productId', count: { $sum: 1 } } },
    ])
    const countMap = new Map(variantCounts.map((v) => [String(v._id), v.count as number]))

    res.json({
      items: rows.map((p) => ({
        ...serializeProduct(p),
        active: p.active,
        variantCount: countMap.get(String(p._id)) ?? 0,
      })),
      page: q.page,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    })
  }),
)

adminCatalogRouter.get(
  '/products/:id',
  requirePermission('products:read'),
  ah(async (req, res) => {
    const product = await Product.findById(req.params.id).lean<IProduct & { _id: Types.ObjectId }>()
    if (!product) throw notFound('Product not found.')

    const [variants, inventory] = await Promise.all([
      ProductVariant.find({ productId: product._id }).sort({ sortOrder: 1 }).lean(),
      Inventory.find({ productId: product._id }).lean(),
    ])
    const stockMap = new Map(inventory.map((i) => [String(i.variantId), i]))

    res.json({
      product: { ...serializeProduct(product), active: product.active, sortOrder: product.sortOrder },
      variants: variants.map((v) => ({
        id: String(v._id),
        color: v.color,
        colorHy: v.colorHy,
        colorHex: v.colorHex,
        size: v.size,
        sku: v.sku,
        price: v.price,
        priceModifier: v.priceModifier,
        mockups: v.mockups instanceof Map ? Object.fromEntries(v.mockups) : v.mockups,
        images: v.images,
        active: v.active,
        stock: stockMap.get(String(v._id))?.stock ?? 0,
        reserved: stockMap.get(String(v._id))?.reserved ?? 0,
      })),
      colors: await groupVariants(product._id),
    })
  }),
)

adminCatalogRouter.post(
  '/products',
  requirePermission('products:write'),
  validateBody(productSchema),
  ah(async (req, res) => {
    const product = await Product.create(req.body)
    res.status(201).json({ product: serializeProduct(product.toObject() as never) })
  }),
)

adminCatalogRouter.put(
  '/products/:id',
  requirePermission('products:write'),
  validateBody(productSchema.partial()),
  ah(async (req, res) => {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true },
    ).lean<IProduct & { _id: Types.ObjectId }>()
    if (!product) throw notFound('Product not found.')
    res.json({ product: serializeProduct(product) })
  }),
)

adminCatalogRouter.post(
  '/products/:id/variants',
  requirePermission('products:write'),
  validateBody(variantSchema),
  ah(async (req, res) => {
    const product = await Product.findById(req.params.id).lean()
    if (!product) throw notFound('Product not found.')

    const { stock, ...variantData } = req.body
    const variant = await ProductVariant.create({ ...variantData, productId: product._id })
    await Inventory.create({ variantId: variant._id, productId: product._id, stock, reserved: 0 })
    res.status(201).json({ id: String(variant._id) })
  }),
)

adminCatalogRouter.put(
  '/variants/:id',
  requirePermission('products:write'),
  validateBody(variantSchema.partial()),
  ah(async (req, res) => {
    const { stock, ...variantData } = req.body
    const variant = await ProductVariant.findByIdAndUpdate(req.params.id, { $set: variantData }, { new: true }).lean()
    if (!variant) throw notFound('Variant not found.')
    if (stock !== undefined) await adjustStock(variant._id, stock, req.auth!.id, 'Updated from the product editor')
    res.json({ ok: true })
  }),
)

const placementSchema = z.object({ topPct: z.number().min(0).max(100), leftPct: z.number().min(0).max(100), widthPct: z.number().min(1).max(100), heightPct: z.number().min(1).max(100) })

/**
 * The studio photographs of one colourway. The photos and where the print rectangle sits
 * on them are the same for every size of that colour, so they are written to all of its
 * variants at once. A side with no photograph cannot be printed on in the studio.
 */
adminCatalogRouter.put(
  '/products/:id/colors/:color/studio',
  requirePermission('products:write'),
  validateBody(
    z.object({
      mockups: z.object({ FRONT: z.string().max(500).optional(), BACK: z.string().max(500).optional() }).default({}),
      placements: z.object({ FRONT: placementSchema.optional(), BACK: placementSchema.optional() }).default({}),
    }),
  ),
  ah(async (req, res) => {
    const clean = (v: string) => (v === '' || /^\/uploads\//.test(v) || /^https:\/\//i.test(v) ? v : null)
    const mockups: Record<string, string> = {}
    for (const [side, url] of Object.entries(req.body.mockups as Record<string, string>)) {
      const ok = clean(url)
      if (ok === null) throw badRequest('Photos must be uploaded files or https URLs.')
      if (ok) mockups[side] = ok
    }
    const result = await ProductVariant.updateMany(
      { productId: req.params.id, color: req.params.color },
      { $set: { mockups, placements: req.body.placements } },
    )
    if (result.matchedCount === 0) throw notFound('Colour not found on this product.')
    res.json({ ok: true })
  }),
)

adminCatalogRouter.get(
  '/categories',
  requirePermission('products:read'),
  ah(async (_req, res) => {
    res.json({ items: await Category.find().sort({ sortOrder: 1 }).lean() })
  }),
)
