import { Types } from 'mongoose'
import { Product, type IProduct } from '../../models/Product.js'
import { ProductVariant, type IProductVariant } from '../../models/ProductVariant.js'
import { Inventory } from '../../models/Inventory.js'
import { notFound } from '../../lib/errors.js'

export interface ColorGroup {
  color: string
  colorHy: string
  colorHex: string
  sizes: Array<{
    variantId: string
    size: string
    price: number
    sku: string
    available: number
    inStock: boolean
  }>
  mockups: Record<string, string>
  placements?: Record<string, { topPct: number; leftPct: number; widthPct: number; heightPct: number }>
  images: string[]
  fromPrice: number
}

/**
 * Groups flat variant rows into the colour/size structure the product page needs, and
 * folds live availability in from the inventory collection.
 */
export async function groupVariants(productId: Types.ObjectId | string): Promise<ColorGroup[]> {
  return (await groupVariantsOf([productId]))[0]!
}

/**
 * The same for a whole list of products, in the order given, with two questions to the database
 * however long the list is: asked one product at a time, a shop page took some fifty.
 */
export async function groupVariantsOf(productIds: Array<Types.ObjectId | string>): Promise<ColorGroup[][]> {
  const variants = await ProductVariant.find({ productId: { $in: productIds }, active: true })
    .sort({ sortOrder: 1, size: 1 })
    .lean<Array<IProductVariant & { _id: Types.ObjectId }>>()
  const stock = await Inventory.find({ variantId: { $in: variants.map((v) => v._id) } })
    .select('variantId stock reserved')
    .lean()
  const stockMap = new Map(stock.map((s) => [String(s.variantId), Math.max(0, s.stock - s.reserved)]))

  const byProduct = new Map<string, typeof variants>()
  for (const v of variants) {
    const key = String(v.productId)
    const list = byProduct.get(key)
    if (list) list.push(v)
    else byProduct.set(key, [v])
  }
  return productIds.map((id) => group(byProduct.get(String(id)) ?? [], stockMap))
}

function group(
  variants: Array<IProductVariant & { _id: Types.ObjectId }>,
  stockMap: Map<string, number>,
): ColorGroup[] {
  const bySize = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
  const groups = new Map<string, ColorGroup>()

  for (const v of variants) {
    let group = groups.get(v.color)
    if (!group) {
      group = {
        color: v.color,
        colorHy: v.colorHy,
        colorHex: v.colorHex,
        sizes: [],
        mockups: (v.mockups as unknown as Record<string, string>) ?? {},
        placements: (v.placements as ColorGroup['placements']) ?? undefined,
        images: v.images ?? [],
        fromPrice: Number.POSITIVE_INFINITY,
      }
      groups.set(v.color, group)
    }
    const available = stockMap.get(String(v._id)) ?? 0
    const price = v.price + (v.priceModifier ?? 0)
    group.sizes.push({
      variantId: String(v._id),
      size: v.size,
      price,
      sku: v.sku,
      available,
      inStock: available > 0,
    })
    group.fromPrice = Math.min(group.fromPrice, price)
    if (!Object.keys(group.mockups).length && v.mockups) {
      group.mockups = v.mockups as unknown as Record<string, string>
    }
  }

  for (const group of groups.values()) {
    group.sizes.sort((a, b) => bySize.indexOf(a.size) - bySize.indexOf(b.size))
    if (!Number.isFinite(group.fromPrice)) group.fromPrice = 0
  }

  return [...groups.values()]
}

/** Normalises a Mongoose product document into the shape the API returns. */
export function serializeProduct(product: IProduct & { _id: Types.ObjectId }) {
  const printAreas = product.customization?.printAreas
  const plainAreas =
    printAreas instanceof Map ? Object.fromEntries(printAreas) : ((printAreas ?? {}) as Record<string, unknown>)

  return {
    id: String(product._id),
    name: product.name,
    nameHy: product.nameHy,
    slug: product.slug,
    description: product.description,
    descriptionHy: product.descriptionHy,
    categoryId: String(product.categoryId),
    type: product.type,
    audience: product.audience ?? 'UNISEX',
    basePrice: product.basePrice,
    compareAtPrice: product.compareAtPrice,
    images: product.images ?? [],
    mediaStyle: product.mediaStyle ?? 'MOCKUP',
    photoCredits: product.photoCredits ?? [],
    badges: product.badges ?? [],
    materials: product.materials,
    materialsHy: product.materialsHy,
    care: product.care,
    sizeChart: product.sizeChart ?? [],
    customization: {
      enabled: product.customization?.enabled ?? false,
      sides: product.customization?.sides ?? [],
      dpi: product.customization?.dpi ?? 300,
      printAreas: plainAreas,
      pricingRules: product.customization?.pricingRules,
      /** The garment has separate side pieces that can carry their own print. */
      sidePanels: Boolean(product.production?.sidePanels),
    },
    featured: product.featured,
    bestseller: product.bestseller,
    createdAt: product.createdAt,
  }
}

export async function findProductBySlug(slug: string) {
  const product = await Product.findOne({ slug, active: true }).lean<IProduct & { _id: Types.ObjectId }>()
  if (!product) throw notFound('This product is no longer available.')
  return product
}

/** Loads product + variant together and asserts they belong to one another. */
export async function resolveProductAndVariant(
  productId: string,
  variantId: string,
): Promise<{ product: IProduct & { _id: Types.ObjectId }; variant: IProductVariant & { _id: Types.ObjectId } }> {
  const [product, variant] = await Promise.all([
    Product.findOne({ _id: productId, active: true }).lean<IProduct & { _id: Types.ObjectId }>(),
    ProductVariant.findOne({ _id: variantId, active: true }).lean<IProductVariant & { _id: Types.ObjectId }>(),
  ])
  if (!product) throw notFound('This product is no longer available.')
  if (!variant || String(variant.productId) !== String(product._id)) {
    throw notFound('The selected size or colour is no longer available.')
  }
  return { product, variant }
}
