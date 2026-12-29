import { notifyNewOrder } from '../../services/notify.service.js'
import { Types } from 'mongoose'
import { AppError, badRequest, conflict, unprocessable } from '../../lib/errors.js'
import { createLogger } from '../../lib/logger.js'
import { createTrackingToken } from '../../lib/tokens.js'
import { Cart } from '../../models/Cart.js'
import { Design } from '../../models/Design.js'
import { ExportJob } from '../../models/ExportJob.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { OrderStatusHistory } from '../../models/OrderStatusHistory.js'
import { Payment } from '../../models/Payment.js'
import { ProductionJob } from '../../models/ProductionJob.js'
import { Product, type IProduct } from '../../models/Product.js'
import { ProductVariant, type IProductVariant } from '../../models/ProductVariant.js'
import { Shipment } from '../../models/Shipment.js'
import { computeTotals, priceLine, resolveDeliveryPrice } from '../../services/pricing.service.js'
import { reserveStock, releaseStock } from '../../services/inventory.service.js'
import { getPrintPricing } from '../settings/settings.service.js'
import { getPaymentProvider } from '../payments/providers/index.js'
import { buildCart, getOrCreateCart } from '../cart/cart.service.js'
import type { Requester } from '../designs/designs.service.js'
import { env } from '../../config/env.js'
import { freezeDesign } from './snapshot.service.js'
import { cutOf } from '../../exports/regions.js'
import { printAreaFor } from '../designs/designs.service.js'
import { generateOrderNumber } from './orderNumber.service.js'
import type { CheckoutInput } from './orders.schema.js'
import type { GarmentSide } from '../../types/enums.js'

const log = createLogger('orders')

/** Production files generated for every printed side of every customised line. */
const PRODUCTION_FORMATS = ['PNG', 'SVG', 'PDF', 'AI'] as const

export async function createOrder(input: CheckoutInput, req: Requester) {
  // Asked before anything is written: an order must not hold stock for a payment that cannot start.
  if (!getPaymentProvider(input.paymentProvider).configured) {
    throw new AppError(
      503,
      'PAYMENT_PROVIDER_UNAVAILABLE',
      input.paymentProvider + ' is not connected yet. Choose cash on delivery, or contact us to complete this order.',
    )
  }

  const cartDoc = await getOrCreateCart(req)
  const cart = await buildCart(cartDoc, req, input.delivery.method)

  if (cart.items.length === 0) throw badRequest('Your cart is empty.')
  if (!cart.valid) {
    throw unprocessable('Some items in your cart need attention before you can order.', {
      items: cart.items.filter((i) => i.issues.length).map((i) => ({ itemId: i.itemId, issues: i.issues })),
    })
  }

  // Re-resolve everything from the database. Nothing about price or stock is taken from
  // the request, and the cart response computed above is treated only as a shortlist.
  const pricing = await getPrintPricing()
  const productIds = [...new Set(cart.items.map((i) => i.productId))]
  const variantIds = [...new Set(cart.items.map((i) => i.variantId))]

  const [products, variants] = await Promise.all([
    Product.find({ _id: { $in: productIds }, active: true }).lean<Array<IProduct & { _id: Types.ObjectId }>>(),
    ProductVariant.find({ _id: { $in: variantIds }, active: true }).lean<Array<IProductVariant & { _id: Types.ObjectId }>>(),
  ])
  const productMap = new Map(products.map((p) => [String(p._id), p]))
  const variantMap = new Map(variants.map((v) => [String(v._id), v]))

  const priced = cart.items.map((line) => {
    const product = productMap.get(line.productId)
    const variant = variantMap.get(line.variantId)
    if (!product || !variant) {
      throw badRequest('An item in your cart is no longer available. Please review your cart.')
    }
    const result = priceLine(
      {
        product,
        variant,
        printConfiguration: line.printConfiguration,
        premiumPrint: line.premiumPrint,
        quantity: line.quantity,
      },
      pricing,
    )
    return { line, product, variant, price: result }
  })

  const merchandise = priced.reduce((s, p) => s + p.price.lineTotal, 0)
  const { price: deliveryPrice } = await resolveDeliveryPrice(input.delivery.method, merchandise)
  const totals = computeTotals(
    priced.map((p) => ({
      unitGarmentPrice: p.price.unitGarmentPrice,
      unitPrintPrice: p.price.unitPrintPrice,
      quantity: p.line.quantity,
    })),
    deliveryPrice,
    pricing,
  )

  const reservations = priced.map((p) => ({
    variantId: p.variant._id,
    quantity: p.line.quantity,
    label: p.product.name + ' / ' + p.variant.color + ' / ' + p.variant.size,
  }))

  // The cart is taken before anything is reserved, so one cart sent twice at once makes one order.
  const taken = await Cart.findOneAndUpdate({ _id: cartDoc._id, 'items.0': { $exists: true } }, { $set: { items: [] } }).lean()
  if (!taken) throw conflict('This order is already being placed.')
  const giveBack = () => Cart.updateOne({ _id: cartDoc._id }, { $set: { items: taken.items } })

  let orderNumber: string
  try {
    orderNumber = await generateOrderNumber()
    await reserveStock(reservations, undefined)
  } catch (err) {
    await giveBack()
    throw err
  }

  let order
  try {
    order = await Order.create({
      orderNumber,
      userId: req.auth?.id,
      customer: input.customer,
      delivery: { ...input.delivery, price: deliveryPrice },
      totals: {
        subtotal: totals.subtotal,
        printTotal: totals.printTotal,
        discount: totals.discount,
        delivery: totals.delivery,
        total: totals.total,
        currency: 'AMD',
      },
      status: 'PENDING',
      paymentProvider: input.paymentProvider,
      paymentStatus: 'PENDING',
      trackingToken: createTrackingToken(),
      itemCount: totals.totalUnits,
      hasCustomItems: priced.some((p) => p.line.designId),
      customerNote: input.customerNote,
    })
  } catch (err) {
    await releaseStock(reservations, new Types.ObjectId())
    await giveBack()
    throw err
  }

  try {
    await buildOrderContents(order, priced, input)
  } catch (err) {
    // Roll back everything this order touched so a failed checkout leaves no residue.
    await Promise.all([
      releaseStock(reservations, order._id),
      OrderItem.deleteMany({ orderId: order._id }),
      ProductionJob.deleteMany({ orderId: order._id }),
      ExportJob.deleteMany({ orderId: order._id }),
      Order.deleteOne({ _id: order._id }),
      giveBack(),
    ])
    throw err
  }

  const payment = await initiatePayment(order, input)
  void notifyNewOrder({ id: String(order._id), orderNumber, total: totals.total })
  log.info('created order ' + orderNumber + ' for ' + totals.total + ' AMD')

  return {
    order: serializeOrder(order.toObject() as unknown as Record<string, unknown>),
    payment: {
      provider: payment.provider,
      status: payment.status,
      redirectUrl: payment.redirectUrl,
      simulated: payment.simulated,
    },
  }
}

type PricedLine = {
  line: { itemId: string; designId?: string; quantity: number; printConfiguration: { front: boolean; back: boolean }; premiumPrint: boolean }
  product: IProduct & { _id: Types.ObjectId }
  variant: IProductVariant & { _id: Types.ObjectId }
  price: ReturnType<typeof priceLine>
}

/**
 * Writes order lines, freezes each design, and queues the production and export work.
 * Every step here is derived from server state.
 */
async function buildOrderContents(
  order: { _id: Types.ObjectId; orderNumber: string },
  priced: PricedLine[],
  input: CheckoutInput,
): Promise<void> {
  for (const { line, product, variant, price } of priced) {
    let designSnapshot
    if (line.designId) {
      const design = await Design.findById(line.designId).lean()
      if (!design) throw badRequest('A design in your cart is no longer available.')
      designSnapshot = await freezeDesign(design as never, product)
      await Design.updateOne({ _id: line.designId }, { $set: { status: 'ORDERED' } })
    }

    const mockups = (variant.mockups instanceof Map
      ? Object.fromEntries(variant.mockups)
      : (variant.mockups as unknown as Record<string, string>)) ?? {}

    if (designSnapshot) {
      const spots = (variant.placements instanceof Map
        ? Object.fromEntries(variant.placements)
        : variant.placements) as Record<string, { topPct: number; leftPct: number; widthPct: number; heightPct: number }> | undefined
      for (const side of ['FRONT', 'BACK'] as GarmentSide[]) {
        const area = designSnapshot.printAreas[side]
        if (!area) continue
        area.placement = spots?.[side] ?? printAreaFor(product, side)?.placement
        area.garmentUrl = mockups[side]
        area.cut = cutOf(mockups[side])
      }
    }

    const item = await OrderItem.create({
      orderId: order._id,
      productId: product._id,
      variantId: variant._id,
      snapshot: {
        productName: product.name,
        productNameHy: product.nameHy,
        productSlug: product.slug,
        productType: product.type,
        color: variant.color,
        colorHy: variant.colorHy,
        colorHex: variant.colorHex,
        size: variant.size,
        sku: variant.sku,
        image: designSnapshot?.preview?.front ?? mockups.FRONT ?? product.images?.[0]?.url,
      },
      quantity: line.quantity,
      unitGarmentPrice: price.unitGarmentPrice,
      unitPrintPrice: price.unitPrintPrice,
      unitPrice: price.unitPrice,
      lineTotal: price.lineTotal,
      printConfiguration: line.printConfiguration,
      premiumPrint: line.premiumPrint,
      designSnapshot,
    })

    if (!designSnapshot) continue

    const sides = (['FRONT', 'BACK'] as GarmentSide[]).filter((side) =>
      side === 'FRONT' ? designSnapshot.printConfiguration.front : designSnapshot.printConfiguration.back,
    )

    await ProductionJob.create({
      orderId: order._id,
      orderItemId: item._id,
      orderNumber: order.orderNumber,
      stage: 'NEW',
      quantity: line.quantity,
      garment: {
        productName: product.name,
        color: variant.color,
        colorHex: variant.colorHex,
        size: variant.size,
        sku: variant.sku,
      },
      sides: sides.map((side) => ({
        side,
        widthMm: designSnapshot.printAreas[side]?.widthMm ?? 0,
        heightMm: designSnapshot.printAreas[side]?.heightMm ?? 0,
        dpi: designSnapshot.dpi,
        filesReady: false,
      })),
    })

    await ExportJob.insertMany(
      sides.flatMap((side) =>
        PRODUCTION_FORMATS.map((format) => ({
          designId: designSnapshot.sourceDesignId,
          orderId: order._id,
          orderItemId: item._id,
          requestedFormat: format,
          side,
          status: 'QUEUED',
          dpi: designSnapshot.dpi,
          widthPx: designSnapshot.printAreas[side]?.widthPx,
          heightPx: designSnapshot.printAreas[side]?.heightPx,
          widthMm: designSnapshot.printAreas[side]?.widthMm,
          heightMm: designSnapshot.printAreas[side]?.heightMm,
        })),
      ),
    )
  }

  await OrderStatusHistory.create({
    orderId: order._id,
    newStatus: 'PENDING',
    actorLabel: 'customer',
    note: 'Order placed',
  })

  if (input.delivery.method !== 'PICKUP') {
    const d = input.delivery
    await Shipment.create({
      orderId: order._id,
      method: d.method,
      addressLine: [d.street, d.building, d.apartment ? 'apt ' + d.apartment : '', d.district, d.city, d.region]
        .filter(Boolean)
        .join(', '),
      recipientName: input.customer.firstName + ' ' + input.customer.lastName,
      recipientPhone: input.customer.phone,
      cost: 0,
      status: 'PREPARING',
    })
  }
}

/** Starts the payment through the selected provider and records the attempt. */
async function initiatePayment(
  order: { _id: Types.ObjectId; orderNumber: string; totals: { total: number }; customer: CheckoutInput['customer'] },
  input: CheckoutInput,
) {
  const provider = getPaymentProvider(input.paymentProvider)
  const result = await provider.initiate({
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    amount: order.totals.total,
    currency: 'AMD',
    customer: input.customer,
    returnUrl: env.PUBLIC_BASE_URL + '/checkout/complete?order=' + order.orderNumber,
    cancelUrl: env.PUBLIC_BASE_URL + '/checkout?cancelled=1',
  })

  await Payment.create({
    orderId: order._id,
    provider: provider.name,
    status: result.status,
    amount: order.totals.total,
    providerRef: result.providerRef,
    redirectUrl: result.redirectUrl,
    simulated: result.simulated,
  })

  return { provider: provider.name, status: result.status, redirectUrl: result.redirectUrl, simulated: result.simulated }
}

export function serializeOrder(input: object) {
  const order = input as Record<string, unknown>
  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    status: order.status,
    paymentProvider: order.paymentProvider,
    paymentStatus: order.paymentStatus,
    customer: order.customer,
    delivery: order.delivery,
    totals: order.totals,
    itemCount: order.itemCount,
    hasCustomItems: order.hasCustomItems,
    trackingToken: order.trackingToken,
    customerNote: order.customerNote,
    createdAt: order.createdAt,
    confirmedAt: order.confirmedAt,
    shippedAt: order.shippedAt,
    deliveredAt: order.deliveredAt,
  }
}
