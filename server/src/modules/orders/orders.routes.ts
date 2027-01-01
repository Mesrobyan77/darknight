import { z } from 'zod'
import { Router } from 'express'
import { Types } from 'mongoose'
import { ah } from '../../lib/asyncHandler.js'
import { forbidden, notFound } from '../../lib/errors.js'
import { validateBody } from '../../middleware/validate.js'
import { requireAuth } from '../../middleware/auth.js'
import { lookupLimiter, orderLimiter } from '../../middleware/rateLimit.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { OrderStatusHistory } from '../../models/OrderStatusHistory.js'
import { Payment } from '../../models/Payment.js'
import { checkoutSchema } from './orders.schema.js'
import { createOrder, serializeOrder } from './orders.service.js'
import { trackingSteps, transitionOrder } from './orderStatus.service.js'

export const ordersRouter = Router()

ordersRouter.post(
  '/',
  orderLimiter,
  validateBody(checkoutSchema),
  ah(async (req, res) => {
    res.status(201).json(await createOrder(req.body, req))
  }),
)

ordersRouter.get(
  '/',
  requireAuth,
  ah(async (req, res) => {
    const orders = await Order.find({ userId: req.auth!.id }).sort({ createdAt: -1 }).limit(50).lean()
    const items = await OrderItem.find({ orderId: { $in: orders.map((o) => o._id) } })
      .select('orderId snapshot quantity lineTotal')
      .lean()

    const byOrder = new Map<string, typeof items>()
    for (const item of items) {
      const key = String(item.orderId)
      byOrder.set(key, [...(byOrder.get(key) ?? []), item])
    }

    res.json({
      items: orders.map((o) => ({
        ...serializeOrder(o),
        items: (byOrder.get(String(o._id)) ?? []).map((i) => ({
          name: i.snapshot.productName,
          color: i.snapshot.color,
          size: i.snapshot.size,
          // The customer follows what they designed, not the blank garment.
        image: i.designSnapshot?.preview?.front ?? i.designSnapshot?.preview?.back ?? i.snapshot.image,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
        })),
      })),
    })
  }),
)

ordersRouter.get(
  '/:id',
  requireAuth,
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) throw notFound('Order not found.')
    const order = await Order.findById(req.params.id).lean()
    if (!order) throw notFound('Order not found.')
    if (String(order.userId ?? '') !== req.auth!.id) throw forbidden('This order belongs to another account.')

    const [items, history, payment] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      OrderStatusHistory.find({ orderId: order._id }).sort({ createdAt: 1 }).lean(),
      Payment.findOne({ orderId: order._id }).select('provider status simulated redirectUrl paidAt').lean(),
    ])

    res.json({
      order: serializeOrder(order),
      items: items.map(customerItem),
      history: history.map((h) => ({ status: h.newStatus, at: h.createdAt, note: h.note })),
      payment,
    })
  }),
)

/** Cancels an order the customer placed, while it is still cancellable. */
ordersRouter.post(
  '/:id/cancel',
  requireAuth,
  ah(async (req, res) => {
    const order = await Order.findById(req.params.id).lean()
    if (!order) throw notFound('Order not found.')
    if (String(order.userId ?? '') !== req.auth!.id) throw forbidden('This order belongs to another account.')

    await transitionOrder(String(order._id), 'CANCELLED', { id: req.auth!.id, label: 'customer' }, 'Cancelled by customer')
    res.json({ ok: true })
  }),
)

/** Public order tracking. The token is unguessable and reveals no account information. */
export const trackRouter = Router()

/**
 * For a customer who lost the link: the order number together with the phone given with it. The
 * numbers run in sequence, so the number alone would open other people's orders.
 */
trackRouter.post(
  '/lookup',
  lookupLimiter,
  validateBody(z.object({ orderNumber: z.string().trim().min(3).max(40), phone: z.string().trim().min(6).max(30) })),
  ah(async (req, res) => {
    const order = await Order.findOne({ orderNumber: req.body.orderNumber.toUpperCase() }).select('trackingToken customer.phone').lean()
    // The last eight digits: with the country code, with a leading zero or without.
    const tail = (phone: string) => phone.replace(/\D/g, '').slice(-8)
    if (!order || tail(req.body.phone).length < 8 || tail(order.customer.phone) !== tail(req.body.phone)) {
      throw notFound('No order with this number and phone.')
    }
    res.json({ token: order.trackingToken })
  }),
)

trackRouter.get(
  '/:token',
  ah(async (req, res) => {
    const order = await Order.findOne({ trackingToken: req.params.token }).lean()
    if (!order) throw notFound('We could not find an order with this tracking link.')

    const [items, history] = await Promise.all([
      OrderItem.find({ orderId: order._id }).select('snapshot quantity designSnapshot').lean(),
      OrderStatusHistory.find({ orderId: order._id }).sort({ createdAt: 1 }).lean(),
    ])

    const reached = new Set(history.map((h) => h.newStatus))
    const steps = trackingSteps(order.delivery.method)
    const currentIndex = steps.findIndex((s) => s.status === order.status)

    res.json({
      order: {
        orderNumber: order.orderNumber,
        status: order.status,
        createdAt: order.createdAt,
        itemCount: order.itemCount,
        total: order.totals.total,
        cancelled: order.status === 'CANCELLED',
        delivery: { method: order.delivery.method, city: order.delivery.city },
        customerFirstName: order.customer.firstName,
      },
      steps: steps.map((step, index) => ({
        ...step,
        reached: reached.has(step.status) || (currentIndex >= 0 && index <= currentIndex),
        current: step.status === order.status,
        at: history.find((h) => h.newStatus === step.status)?.createdAt,
      })),
      items: items.map((i) => ({
        name: i.snapshot.productName,
        nameHy: i.snapshot.productNameHy,
        color: i.snapshot.color,
        colorHy: i.snapshot.colorHy,
        size: i.snapshot.size,
        quantity: i.quantity,
        image: i.snapshot.image,
      })),
    })
  }),
)

function customerItem(input: object) {
  const item = input as Record<string, unknown>
  const snapshot = item.snapshot as Record<string, unknown>
  const design = item.designSnapshot as { preview?: { front?: string; back?: string } } | undefined
  return {
    id: String(item._id),
    name: snapshot.productName,
    nameHy: snapshot.productNameHy,
    slug: snapshot.productSlug,
    color: snapshot.color,
    colorHy: snapshot.colorHy,
    size: snapshot.size,
    colorHex: snapshot.colorHex,
    image: snapshot.image,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.lineTotal,
    printConfiguration: item.printConfiguration,
    customized: Boolean(item.designSnapshot),
    designPreview: design?.preview,
  }
}
