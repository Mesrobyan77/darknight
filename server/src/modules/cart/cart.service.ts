import { Types } from 'mongoose'
import { Cart, type ICart } from '../../models/Cart.js'
import { Design } from '../../models/Design.js'
import { Inventory } from '../../models/Inventory.js'
import { Product, type IProduct } from '../../models/Product.js'
import { ProductVariant, type IProductVariant } from '../../models/ProductVariant.js'
import { computeTotals, priceLine, resolveDeliveryPrice } from '../../services/pricing.service.js'
import { getPrintPricing } from '../../modules/settings/settings.service.js'
import type { DeliveryMethod } from '../../types/enums.js'
import { runValidation } from '../designs/designs.service.js'
import type { Requester } from '../designs/designs.service.js'

const frontOf = (variant: { mockups?: unknown; images?: string[] }): string | undefined =>
  (variant.mockups instanceof Map ? variant.mockups.get('FRONT') : (variant.mockups as Record<string, string> | undefined)?.FRONT) ?? variant.images?.[0]

export interface CartLine {
  itemId: string
  productId: string
  variantId: string
  designId?: string
  name: string
  nameHy: string
  slug: string
  image?: string
  color: string
  colorHy: string
  colorHex: string
  size: string
  sku: string
  quantity: number
  unitGarmentPrice: number
  unitPrintPrice: number
  unitPrice: number
  lineTotal: number
  breakdown: Array<{ key: string; label: string; labelHy: string; amount: number }>
  printConfiguration: { front: boolean; back: boolean }
  premiumPrint: boolean
  designPreview?: { front?: string; back?: string }
  available: number
  /** Problems that must be resolved before this line can be ordered. */
  issues: Array<{ code: string; message: string; messageHy: string }>
}

export async function getOrCreateCart(req: Requester): Promise<ICart & { _id: Types.ObjectId }> {
  return (await findCart(req)) ?? ((await Cart.create(req.auth ? { userId: req.auth.id, items: [] } : { guestToken: req.guestToken, items: [] })).toObject() as ICart & { _id: Types.ObjectId })
}

/** The cart, if there is one: looking at the shop writes nothing into the database. */
export async function findCart(req: Requester): Promise<(ICart & { _id: Types.ObjectId }) | null> {
  const filter = req.auth ? { userId: new Types.ObjectId(req.auth.id) } : { guestToken: req.guestToken }
  const cart = await Cart.findOne(filter)

  // Signing in merges any cart the visitor built as a guest.
  if (req.auth && req.guestToken) {
    const guestCart = await Cart.findOne({ guestToken: req.guestToken, userId: { $exists: false } })
    if (guestCart && guestCart.items.length) {
      if (!cart) {
        guestCart.userId = new Types.ObjectId(req.auth.id)
        guestCart.guestToken = undefined
        await guestCart.save()
        return guestCart.toObject() as ICart & { _id: Types.ObjectId }
      }
      cart.items.push(...guestCart.items)
      await cart.save()
      await guestCart.deleteOne()
    }
  }

  return cart && (cart.toObject() as ICart & { _id: Types.ObjectId })
}

/**
 * Resolves a cart into priced lines.
 *
 * Every price here is computed from the database on each request. Nothing about money is
 * read from the client, and stale catalogue prices cannot linger in a long-lived cart.
 */
export async function buildCart(
  cart: ICart,
  req: Requester,
  deliveryMethod?: DeliveryMethod,
): Promise<{
  items: CartLine[]
  totals: ReturnType<typeof computeTotals>
  itemCount: number
  valid: boolean
}> {
  const pricing = await getPrintPricing()

  const productIds = [...new Set(cart.items.map((i) => String(i.productId)))]
  const variantIds = [...new Set(cart.items.map((i) => String(i.variantId)))]
  const designIds = cart.items.map((i) => i.designId).filter(Boolean) as Types.ObjectId[]

  const [products, variants, inventories, designs] = !cart.items.length ? [[], [], [], []] : await Promise.all([
    Product.find({ _id: { $in: productIds } }).lean<Array<IProduct & { _id: Types.ObjectId }>>(),
    ProductVariant.find({ _id: { $in: variantIds } }).lean<Array<IProductVariant & { _id: Types.ObjectId }>>(),
    Inventory.find({ variantId: { $in: variantIds } }).lean(),
    designIds.length ? Design.find({ _id: { $in: designIds } }).lean() : Promise.resolve([]),
  ])

  const productMap = new Map(products.map((p) => [String(p._id), p]))
  const variantMap = new Map(variants.map((v) => [String(v._id), v]))
  const stockMap = new Map(inventories.map((i) => [String(i.variantId), Math.max(0, i.stock - i.reserved)]))
  const designMap = new Map(designs.map((d) => [String(d._id), d]))

  const lines: CartLine[] = []

  for (const item of cart.items) {
    const product = productMap.get(String(item.productId))
    const variant = variantMap.get(String(item.variantId))
    if (!product || !variant || !product.active || !variant.active) continue

    const issues: CartLine['issues'] = []
    const available = stockMap.get(String(item.variantId)) ?? 0
    if (available < item.quantity) {
      issues.push({
        code: 'INSUFFICIENT_STOCK',
        message:
          available === 0
            ? 'This size is out of stock.'
            : 'Only ' + available + ' left in this size.',
        messageHy: available === 0 ? 'Այս չափսը սպառված է.' : 'Մնացել է ընդամենը ' + available + ' հատ.',
      })
    }

    const design = item.designId ? designMap.get(String(item.designId)) : undefined
    if (item.designId && !design) {
      issues.push({
        code: 'MISSING_DESIGN',
        message: 'The design for this item is no longer available.',
        messageHy: 'Այս ապրանքի դիզայնը հասանելի չէ.',
      })
    }
    if (design) {
      const validation = await runValidation(product, design)
      for (const issue of validation.issues.filter((i) => i.severity === 'ERROR')) {
        issues.push({ code: issue.code, message: issue.message, messageHy: issue.messageHy })
      }
    }

    const price = priceLine(
      {
        product,
        variant,
        printConfiguration: item.printConfiguration,
        premiumPrint: item.premiumPrint,
        quantity: item.quantity,
      },
      pricing,
    )

    lines.push({
      itemId: String(item._id),
      productId: String(product._id),
      variantId: String(variant._id),
      designId: item.designId ? String(item.designId) : undefined,
      name: product.name,
      nameHy: product.nameHy,
      slug: product.slug,
      // The product's first photograph may be of another colour.
      image: design?.preview?.front ?? frontOf(variant) ?? product.images?.find((i) => i.primary)?.url ?? product.images?.[0]?.url,
      color: variant.color,
      colorHy: variant.colorHy,
      colorHex: variant.colorHex,
      size: variant.size,
      sku: variant.sku,
      quantity: item.quantity,
      unitGarmentPrice: price.unitGarmentPrice,
      unitPrintPrice: price.unitPrintPrice,
      unitPrice: price.unitPrice,
      lineTotal: price.lineTotal,
      breakdown: price.breakdown,
      printConfiguration: item.printConfiguration,
      premiumPrint: item.premiumPrint,
      designPreview: design?.preview,
      available,
      issues,
    })
  }

  const merchandise = lines.reduce((s, l) => s + l.lineTotal, 0)
  let deliveryPrice = 0
  if (deliveryMethod) {
    deliveryPrice = (await resolveDeliveryPrice(deliveryMethod, merchandise)).price
  }

  const totals = computeTotals(lines, deliveryPrice, pricing)
  return {
    items: lines,
    totals,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    valid: lines.length > 0 && lines.every((l) => l.issues.length === 0),
  }
}
