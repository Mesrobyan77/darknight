import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { query, validateQuery } from '../../middleware/validate.js'
import { Product, type IProduct } from '../../models/Product.js'
import { ProductVariant } from '../../models/ProductVariant.js'
import { Category } from '../../models/Category.js'
import { AUDIENCES, PRODUCT_TYPES, SIZES } from '../../types/enums.js'
import { findProductBySlug, groupVariants, groupVariantsOf, serializeProduct } from './products.service.js'
import { exactRegex } from '../../lib/regex.js'
import { remembered } from '../../lib/catalogMemory.js'
import type { Types } from 'mongoose'

export const productsRouter = Router()

const csv = (v: unknown) =>
  typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : Array.isArray(v) ? v.map(String) : []

const listQuerySchema = z.object({
  category: z.string().optional(),
  slug: z.string().optional().transform(csv),
  audience: z.enum(AUDIENCES).optional(),
  printable: z.enum(['true', 'false']).optional(),
  type: z.string().optional().transform(csv),
  size: z.string().optional().transform(csv),
  color: z.string().optional().transform(csv),
  search: z.string().trim().max(120).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  featured: z.enum(['true', 'false']).optional(),
  bestseller: z.enum(['true', 'false']).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'name', 'featured']).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
})

type ListQuery = z.infer<typeof listQuerySchema>

/**
 * Catalogue listing. Every filter is expressible in the URL so the shop page can restore
 * its full state from a shared or refreshed link.
 */
productsRouter.get(
  '/',
  validateQuery(listQuerySchema),
  ah(async (req, res) => {
    const q = query<ListQuery>(req)
    res.json(await remembered('list ' + JSON.stringify(q), () => listProducts(q)))
  }),
)

async function listProducts(q: ListQuery) {
  const filter: Record<string, unknown> = { active: true }

  if (q.category) {
    const category = await Category.findOne({ slug: q.category, active: true }).select('_id').lean()
    // An unknown category slug yields an empty result rather than silently ignoring the filter.
    filter.categoryId = category?._id ?? null
  }
  if (q.slug.length) filter.slug = { $in: q.slug.slice(0, 48) }
  if (q.type.length) filter.type = { $in: q.type.filter((t) => (PRODUCT_TYPES as readonly string[]).includes(t)) }
  // Unisex is for grown-ups, both of them: a child's size is another garment.
  if (q.audience) filter.audience = q.audience === 'KIDS' ? 'KIDS' : { $in: [q.audience, 'UNISEX'] }
  if (q.printable) filter['customization.enabled'] = q.printable === 'true'
  if (q.featured) filter.featured = q.featured === 'true'
  if (q.bestseller) filter.bestseller = q.bestseller === 'true'
  if (q.search) filter.$text = { $search: q.search }

  // Size, colour and stock live on variants, so narrow by product ids first.
  const variantFilter: Record<string, unknown> = { active: true }
  let needVariantNarrowing = false
  if (q.size.length) {
    variantFilter.size = { $in: q.size.filter((s) => (SIZES as readonly string[]).includes(s.toUpperCase())) }
    needVariantNarrowing = true
  }
  if (q.color.length) {
    variantFilter.color = { $in: q.color.map(exactRegex) }
    needVariantNarrowing = true
  }
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    const price: Record<string, number> = {}
    if (q.minPrice !== undefined) price.$gte = q.minPrice
    if (q.maxPrice !== undefined) price.$lte = q.maxPrice
    variantFilter.price = price
    needVariantNarrowing = true
  }
  if (needVariantNarrowing) {
    const ids = await ProductVariant.distinct('productId', variantFilter)
    filter._id = { $in: ids }
  }

  const sortMap: Record<ListQuery['sort'], Record<string, 1 | -1>> = {
    newest: { createdAt: -1 },
    'price-asc': { basePrice: 1 },
    'price-desc': { basePrice: -1 },
    name: { name: 1 },
    // Printing is what the shop sells, so garments that can be printed come first.
    featured: { 'customization.enabled': -1, featured: -1, bestseller: -1, sortOrder: 1, createdAt: -1 },
  }

  if (!needVariantNarrowing) {
    // A product whose colours are all missing or hidden has nothing to buy yet.
    filter._id = { $in: await ProductVariant.distinct('productId', { active: true }) }
  }

  const skip = (q.page - 1) * q.limit
  const [rows, total] = await Promise.all([
    Product.find(filter).sort(sortMap[q.sort]).skip(skip).limit(q.limit).lean<Array<IProduct & { _id: Types.ObjectId }>>(),
    Product.countDocuments(filter),
  ])

  const colors = await groupVariantsOf(rows.map((p) => p._id))
  const items = rows.map((p, i) => ({ ...serializeProduct(p), colors: colors[i]! }))

  return {
    items,
    page: q.page,
    limit: q.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / q.limit)),
    hasMore: skip + rows.length < total,
  }
}

/** Facet values for the filter rail, derived from live data rather than hardcoded lists. */
productsRouter.get(
  '/facets',
  ah(async (_req, res) => {
    res.json(await remembered('facets', readFacets))
  }),
)

async function readFacets() {
  const activeIds = await Product.distinct('_id', { active: true })
  const [colors, sizes, priceRange, types, audiences, printable] = await Promise.all([
    ProductVariant.aggregate([
      { $match: { productId: { $in: activeIds }, active: true } },
      { $group: { _id: '$color', colorHy: { $first: '$colorHy' }, colorHex: { $first: '$colorHex' }, garments: { $addToSet: '$productId' } } },
      // Garments, as the customer counts them, not their sizes.
      { $set: { count: { $size: '$garments' } } },
      { $sort: { count: -1 } },
    ]),
    ProductVariant.distinct('size', { productId: { $in: activeIds }, active: true }),
    ProductVariant.aggregate([
      { $match: { productId: { $in: activeIds }, active: true } },
      { $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } },
    ]),
    Product.aggregate([{ $match: { active: true } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    Product.distinct('audience', { active: true }),
    Product.distinct('customization.enabled', { active: true }),
  ])

  const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
  return {
    colors: colors.map((c) => ({ color: c._id, colorHy: c.colorHy, colorHex: c.colorHex, count: c.count })),
    sizes: (sizes as string[]).sort((a, b) => order.indexOf(a) - order.indexOf(b)),
    types: types.map((t) => ({ type: t._id, count: t.count })),
    audiences,
    /** Whether some garments can be printed on and some cannot: otherwise asking changes nothing. */
    printableDiffers: printable.length > 1,
    price: { min: priceRange[0]?.min ?? 0, max: priceRange[0]?.max ?? 0 },
  }
}

productsRouter.get(
  '/:slug',
  ah(async (req, res) => {
    res.json(await remembered('product ' + req.params.slug, () => readProduct(req.params.slug)))
  }),
)

async function readProduct(slug: string) {
  const product = await findProductBySlug(slug)
  const [colors, related] = await Promise.all([
    groupVariants(product._id),
    Product.find({ categoryId: product.categoryId, active: true, _id: { $ne: product._id } })
      .sort({ featured: -1, createdAt: -1 })
      .limit(4)
      .lean<Array<IProduct & { _id: Types.ObjectId }>>(),
  ])

  const relatedColors = await groupVariantsOf(related.map((p) => p._id))
  return {
    product: { ...serializeProduct(product), colors },
    related: related.map((p, i) => ({ ...serializeProduct(p), colors: relatedColors[i]! })),
  }
}
