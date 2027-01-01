import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { AppError, badRequest, conflict, notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validatePatch, validateQuery } from '../../middleware/validate.js'
import { Category } from '../../models/Category.js'
import { Inventory } from '../../models/Inventory.js'
import { Product, type IProduct } from '../../models/Product.js'
import { ProductVariant } from '../../models/ProductVariant.js'
import { OrderItem } from '../../models/OrderItem.js'
import { Cart } from '../../models/Cart.js'
import { AUDIENCES, PRODUCT_TYPES, SIZES } from '../../types/enums.js'
import { adjustStock } from '../../services/inventory.service.js'
import { isPhotoUrl } from '../../lib/photoUrl.js'
import { containsRegex } from '../../lib/regex.js'
import { groupVariants, serializeProduct } from '../products/products.service.js'
import { DEFAULT_PROFILE, isMeasured, MEASURES, PRINT_METHODS, type ProductionProfile } from '../../types/production.js'
import { NEW_GARMENTS } from '../../seed/bases.js'
import { PRODUCTS } from '../../seed/catalog.js'
import { OUTERWEAR } from '../../seed/outerwear.js'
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
  basePrice: z.number().int().min(1),
  compareAtPrice: z.number().int().min(0).nullable().optional(),
  images: z
    .array(z.object({ url: z.string().min(1), alt: z.string().optional(), primary: z.boolean().optional() }))
    .default([]),
  badges: z.array(z.string().max(40)).default([]),
  materials: z.string().max(500).optional(),
  materialsHy: z.string().max(500).optional(),
  care: z.string().max(500).optional(),
  mediaStyle: z.enum(['MOCKUP', 'STUDIO', 'LIFESTYLE']).default('LIFESTYLE'),
  sizeChart: z
    .array(
      z.object({
        size: z.string().trim().min(1).max(12),
        width: z.number().min(0).max(300).optional(),
        length: z.number().min(0).max(300).optional(),
        sleeve: z.number().min(0).max(300).optional(),
      }),
    )
    .max(12)
    .default([]),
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
  price: z.number().int().min(1),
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
    if (q.search) filter.$or = [{ name: containsRegex(q.search) }, { nameHy: containsRegex(q.search) }, { slug: containsRegex(q.search) }]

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
      product: { ...serializeProduct(product), active: product.active, sortOrder: product.sortOrder, production: { ...DEFAULT_PROFILE, ...product.production } },
      variants: variants.map((v) => ({
        id: String(v._id),
        color: v.color,
        colorHy: v.colorHy,
        colorHex: v.colorHex,
        size: v.size,
        sku: v.sku,
        price: v.price,
        priceModifier: v.priceModifier,
        sortOrder: v.sortOrder,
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

const measure = z.number().min(0).max(3000)
const profileSchema = z.object({
  calibrated: z.boolean(),
  demonstration: z.boolean(),
  method: z.enum(PRINT_METHODS),
  ppi: z.union([z.literal(150), z.literal(200), z.literal(300), z.literal(600)]),
  mirrored: z.boolean(),
  whiteUnderbase: z.boolean(),
  sidePanels: z.boolean(),
  maxWidthMm: z.number().min(50).max(5000).optional(),
  maxHeightMm: z.number().min(50).max(50_000).optional(),
  sizes: z.record(z.string().trim().min(1).max(12), z.partialRecord(z.enum(MEASURES), measure)).refine((s) => Object.keys(s).length <= 20, 'Too many sizes.'),
})

/** How this garment is printed and its true measurements. Orders placed already keep the ones they were made with. */
adminCatalogRouter.put(
  '/products/:id/production',
  requirePermission('products:write'),
  validateBody(profileSchema),
  ah(async (req, res) => {
    const body = req.body as z.infer<typeof profileSchema>
    if (body.calibrated && body.demonstration) throw badRequest('Demonstration numbers cannot be confirmed as real.')
    if (body.calibrated && !Object.values(body.sizes).some(isMeasured)) throw new AppError(400, 'NOT_MEASURED', 'Nothing is measured yet: fill in at least the width and the length of one size.')
    const before = await Product.findById(req.params.id).select('production').lean()
    if (!before) throw notFound('Product not found.')
    const production: ProductionProfile = {
      ...body,
      version: (before.production?.version ?? 0) + 1,
      ...(body.calibrated ? { calibratedAt: new Date(), calibratedBy: req.auth!.email } : {}),
    }
    await Product.updateOne({ _id: before._id }, { $set: { production } })
    res.json({ production })
  }),
)

/** What the shop was first filled with, photographed by others. */
const FIRST_PRODUCTS = [...PRODUCTS, ...OUTERWEAR].map((p) => p.slug)

/**
 * Takes the first products and their pictures out of the shop at once. They are hidden, not
 * deleted: orders and saved designs still need their photographs for the print files.
 */
adminCatalogRouter.post(
  '/products/retire-first',
  requirePermission('products:write'),
  ah(async (_req, res) => {
    const fresh = await Product.distinct('_id', { slug: { $in: NEW_GARMENTS.map((g) => g.slug) }, active: true })
    if (!(await Inventory.exists({ productId: { $in: fresh }, stock: { $gt: 0 } }))) {
      throw conflict('First show at least one of the new garments and give it stock, or the shop would be left empty.', { reason: 'NO_NEW_GARMENT' })
    }
    const result = await Product.updateMany({ slug: { $in: FIRST_PRODUCTS }, active: true }, { $set: { active: false } })
    res.json({ hidden: result.modifiedCount })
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
  validatePatch(productSchema),
  ah(async (req, res) => {
    const before = await Product.findById(req.params.id).select('basePrice').lean()
    if (!before) throw notFound('Product not found.')
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true },
    ).lean<IProduct & { _id: Types.ObjectId }>()
    if (!product) throw notFound('Product not found.')
    // Customers pay the price of the size they pick. Sizes that followed the product price keep
    // following it; a size with its own price keeps that price.
    if (product.basePrice !== before.basePrice) {
      await ProductVariant.updateMany({ productId: product._id, price: before.basePrice }, { $set: { price: product.basePrice } })
    }
    res.json({ product: serializeProduct(product) })
  }),
)

/** Sizes that were ever ordered stay in the database, hidden, so old orders keep working. */
async function dropVariants(ids: Types.ObjectId[]): Promise<void> {
  if (ids.length === 0) return
  const ordered = await OrderItem.distinct('variantId', { variantId: { $in: ids } })
  const reserved = await Inventory.distinct('variantId', { variantId: { $in: ids }, reserved: { $gt: 0 } })
  const keep = new Set([...ordered, ...reserved].map(String))
  const gone = ids.filter((id) => !keep.has(String(id)))
  await ProductVariant.updateMany({ _id: { $in: ids.filter((id) => keep.has(String(id))) } }, { $set: { active: false } })
  await Promise.all([
    ProductVariant.deleteMany({ _id: { $in: gone } }),
    Inventory.deleteMany({ variantId: { $in: gone } }),
    Cart.updateMany({ 'items.variantId': { $in: gone } }, { $pull: { items: { variantId: { $in: gone } } } }),
  ])
}

adminCatalogRouter.delete(
  '/products/:id',
  requirePermission('products:write'),
  ah(async (req, res) => {
    const product = await Product.findById(req.params.id).select('_id').lean()
    if (!product) throw notFound('Product not found.')
    if (await OrderItem.exists({ productId: product._id })) {
      throw conflict('This product has orders, so it cannot be deleted. Hide it instead.')
    }
    const variants = await ProductVariant.distinct('_id', { productId: product._id })
    await dropVariants(variants as Types.ObjectId[])
    await Product.deleteOne({ _id: product._id })
    res.json({ ok: true })
  }),
)

const photoUrl = z.string().trim().max(500).refine(isPhotoUrl, 'Photos must be uploaded files or https URLs.')

/** One colour with its sizes, as the shop thinks of it: a row per size is created underneath. */
const colorSchema = z.object({
  color: z.string().trim().min(1).max(60),
  colorHy: z.string().trim().min(1).max(60),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  images: z.array(photoUrl).max(12),
  active: z.boolean(),
  // Nothing is given away by a slip of the finger.
  sizes: z.array(z.object({ size: z.enum(SIZES), price: z.number().int().min(1) })).min(1).max(SIZES.length),
  /** Stock given to sizes that are new. */
  stock: z.number().int().min(0).max(100000).default(0),
})

async function saveColor(productId: string, current: string | null, body: z.infer<typeof colorSchema>, actorId: string) {
  const product = await Product.findById(productId).lean()
  if (!product) throw notFound('Product not found.')
  const existing = current === null ? [] : await ProductVariant.find({ productId: product._id, color: current }).sort({ sortOrder: 1 }).lean()
  if (current !== null && existing.length === 0) throw notFound('Colour not found on this product.')
  if (body.color !== current && (await ProductVariant.exists({ productId: product._id, color: body.color }))) {
    throw conflict('This product already has a colour with that name.')
  }

  const shared = { color: body.color, colorHy: body.colorHy, colorHex: body.colorHex, images: body.images }
  const wanted = new Map(body.sizes.map((s) => [s.size, s.price]))
  const sibling = existing[0]
  const last = await ProductVariant.findOne({ productId: product._id }).sort({ sortOrder: -1 }).select('sortOrder').lean()
  const order = sibling?.sortOrder ?? (last ? last.sortOrder + 1 : 0)

  await dropVariants(existing.filter((v) => !wanted.has(v.size)).map((v) => v._id))
  await ProductVariant.updateMany({ productId: product._id, color: current ?? body.color }, { $set: shared })

  for (const [size, price] of wanted) {
    const known = existing.find((v) => v.size === size)
    if (known) {
      await ProductVariant.updateOne({ _id: known._id }, { $set: { price, priceModifier: 0, active: body.active } })
      continue
    }
    const variant = await ProductVariant.create({
      ...shared,
      productId: product._id,
      size,
      price,
      active: body.active,
      sortOrder: order,
      sku: ['DN', randomUUID().slice(0, 8), size].join('-'),
      // A new size of a known colour uses the same studio photographs.
      mockups: sibling?.mockups,
      placements: sibling?.placements,
    })
    await Inventory.create({ variantId: variant._id, productId: product._id, stock: 0, reserved: 0 })
    if (body.stock > 0) await adjustStock(variant._id, body.stock, actorId, 'Added with the size')
  }

  // The cart and the admin lists show the product photo; keep it equal to the first colour's.
  const lead = await ProductVariant.findOne({ productId: product._id, active: true, 'images.0': { $exists: true } }).sort({ sortOrder: 1 }).lean()
  if (lead) {
    const images = lead.images.map((url, i) => ({ url, primary: i === 0 }))
    const changed = lead.images[0] !== product.images?.[0]?.url
    // A credit belongs to the photograph it was given for.
    await Product.updateOne({ _id: product._id }, { $set: { images, ...(changed ? { photoCredits: [] } : {}) } })
  }
}

adminCatalogRouter.post(
  '/products/:id/colors',
  requirePermission('products:write'),
  validateBody(colorSchema),
  ah(async (req, res) => {
    await saveColor(req.params.id, null, req.body, req.auth!.id)
    res.status(201).json({ ok: true })
  }),
)

adminCatalogRouter.put(
  '/products/:id/colors/:color',
  requirePermission('products:write'),
  validateBody(colorSchema),
  ah(async (req, res) => {
    await saveColor(req.params.id, req.params.color, req.body, req.auth!.id)
    res.json({ ok: true })
  }),
)

adminCatalogRouter.delete(
  '/products/:id/colors/:color',
  requirePermission('products:write'),
  ah(async (req, res) => {
    const variants = await ProductVariant.find({ productId: req.params.id, color: req.params.color }).select('_id').lean()
    if (variants.length === 0) throw notFound('Colour not found on this product.')
    await dropVariants(variants.map((v) => v._id))
    res.json({ ok: true })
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
  validatePatch(variantSchema),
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
    const clean = (v: string) => (v === '' || isPhotoUrl(v) ? v : null)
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
    const [items, counts] = await Promise.all([
      Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
      Product.aggregate([{ $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
    ])
    const countOf = new Map(counts.map((c) => [String(c._id), c.count as number]))
    res.json({ items: items.map((c) => ({ ...c, productCount: countOf.get(String(c._id)) ?? 0 })) })
  }),
)

const categorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  nameHy: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/, 'Slug may contain lowercase letters, numbers and hyphens'),
  description: z.string().trim().max(500).default(''),
  descriptionHy: z.string().trim().max(500).default(''),
  image: z.union([z.literal(''), photoUrl]).default(''),
  sortOrder: z.number().int().default(0),
  active: z.boolean().default(true),
})

adminCatalogRouter.post(
  '/categories',
  requirePermission('products:write'),
  validateBody(categorySchema),
  ah(async (req, res) => {
    const category = await Category.create(req.body)
    res.status(201).json({ id: String(category._id) })
  }),
)

adminCatalogRouter.put(
  '/categories/:id',
  requirePermission('products:write'),
  validatePatch(categorySchema),
  ah(async (req, res) => {
    const category = await Category.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true }).lean()
    if (!category) throw notFound('Category not found.')
    res.json({ ok: true })
  }),
)

adminCatalogRouter.delete(
  '/categories/:id',
  requirePermission('products:write'),
  ah(async (req, res) => {
    const count = await Product.countDocuments({ categoryId: req.params.id })
    if (count > 0) throw conflict('This category still has ' + count + ' products. Move them first, or hide the category.', { count })
    const result = await Category.deleteOne({ _id: req.params.id })
    if (result.deletedCount === 0) throw notFound('Category not found.')
    res.json({ ok: true })
  }),
)
