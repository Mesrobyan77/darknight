import { Types } from 'mongoose'
import { badRequest, conflict, notFound } from '../../lib/errors.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { OrderStatusHistory } from '../../models/OrderStatusHistory.js'
import { ProductionJob } from '../../models/ProductionJob.js'
import { Shipment } from '../../models/Shipment.js'
import { deductStock, releaseStock } from '../../services/inventory.service.js'
import { ORDER_STATUS_FLOW, type OrderStatus, type ProductionStage } from '../../types/enums.js'

/** Production stage that mirrors each order status, keeping the shop floor in sync. */
const STAGE_FOR_STATUS: Partial<Record<OrderStatus, ProductionStage>> = {
  CONFIRMED: 'CONFIRMED',
  IN_PRODUCTION: 'CONFIRMED',
  PRINTING: 'PRINTING',
  QUALITY_CHECK: 'QUALITY_CHECK',
  READY: 'READY',
  SHIPPED: 'SHIPPED',
  // Fetched from the shop: it leaves the board like one that was sent.
  DELIVERED: 'SHIPPED',
}

export interface TransitionActor {
  id?: string
  label: string
}

/**
 * Moves an order to a new status.
 *
 * Only transitions declared in ORDER_STATUS_FLOW are permitted, every move is written to
 * the audit trail, and the inventory consequences are applied exactly once: delivery
 * deducts the reserved units, cancellation returns them.
 */
export async function transitionOrder(
  orderId: string,
  newStatus: OrderStatus,
  actor: TransitionActor,
  note?: string,
): Promise<void> {
  if (!Types.ObjectId.isValid(orderId)) throw notFound('Order not found.')
  const order = await Order.findById(orderId)
  if (!order) throw notFound('Order not found.')

  const previousStatus = order.status
  if (previousStatus === newStatus) return

  const allowed = [...(ORDER_STATUS_FLOW[previousStatus] ?? [])]
  // Fetched from the shop: nothing is sent.
  if (previousStatus === 'READY' && order.delivery.method === 'PICKUP') allowed.push('DELIVERED')
  if (!allowed.includes(newStatus)) {
    throw badRequest(
      'An order cannot move from ' + previousStatus + ' to ' + newStatus + '.',
      { allowed },
    )
  }

  const items = await OrderItem.find({ orderId: order._id }).select('variantId quantity snapshot designSnapshot.sourceDesignId').lean()
  const reservations = items.map((i) => ({
    variantId: i.variantId,
    quantity: i.quantity,
    label: i.snapshot.productName,
    printed: Boolean(i.designSnapshot),
  }))

  // Only the request that actually moves the order goes on: several at once must not return or
  // deduct the same stock twice.
  const moved = await Order.updateOne({ _id: order._id, status: previousStatus }, { $set: { status: newStatus } })
  if (moved.modifiedCount !== 1) {
    const now = await Order.findById(order._id).select('status').lean()
    if (now?.status === newStatus) return
    throw conflict('This order was just changed. Open it again.')
  }

  if (newStatus === 'DELIVERED') {
    await deductStock(reservations, order._id)
    order.deliveredAt = new Date()
  }
  if (newStatus === 'CANCELLED') {
    // A garment that was printed and sent comes back with somebody's picture on it: it cannot be sold again.
    const spoiled = previousStatus === 'SHIPPED' ? reservations.filter((r) => r.printed) : []
    const whole = reservations.filter((r) => !spoiled.includes(r))
    if (spoiled.length) await deductStock(spoiled, order._id)
    if (whole.length) await releaseStock(whole, order._id)
    if (previousStatus === 'SHIPPED') await Shipment.updateOne({ orderId: order._id }, { $set: { status: 'RETURNED' } })
    order.cancelledAt = new Date()
    order.cancellationReason = note
  }
  if (newStatus === 'CONFIRMED') order.confirmedAt = new Date()
  if (newStatus === 'SHIPPED') {
    order.shippedAt = new Date()
    await Shipment.updateOne(
      { orderId: order._id },
      { $set: { status: 'DISPATCHED', dispatchedAt: new Date() } },
    )
  }

  await order.save()

  const stage = STAGE_FOR_STATUS[newStatus]
  if (stage) {
    await ProductionJob.updateMany(
      { orderId: order._id },
      {
        $set: {
          stage,
          ...(stage === 'PRINTING' ? { startedAt: new Date() } : {}),
          ...(stage === 'READY' ? { completedAt: new Date() } : {}),
        },
      },
    )
  }

  await OrderStatusHistory.create({
    orderId: order._id,
    previousStatus,
    newStatus,
    actorId: actor.id,
    actorLabel: actor.label,
    note,
  })
}

/** What the customer follows; an order fetched from the shop is never on its way. */
export const trackingSteps = (method: string) =>
  method === 'PICKUP'
    ? TRACKING_STEPS.filter((step) => step.status !== 'SHIPPED').map((step) =>
        step.status === 'READY'
          ? { ...step, label: 'Ready to pick up', labelHy: 'Պատրաստ է, կարող ես վերցնել' }
          : step.status === 'DELIVERED' ? { ...step, label: 'Picked up', labelHy: 'Վերցված է' } : step)
    : TRACKING_STEPS

/** The public-facing progression shown on the tracking page. */
export const TRACKING_STEPS: Array<{ status: OrderStatus; label: string; labelHy: string }> = [
  { status: 'PENDING', label: 'Order received', labelHy: 'Պատվերն ընդունված է' },
  { status: 'CONFIRMED', label: 'Confirmed', labelHy: 'Հաստատված' },
  { status: 'PRINTING', label: 'Printing', labelHy: 'Տպագրվում է' },
  { status: 'QUALITY_CHECK', label: 'Quality check', labelHy: 'Որակի ստուգում' },
  { status: 'READY', label: 'Ready', labelHy: 'Պատրաստ է' },
  { status: 'SHIPPED', label: 'Shipped', labelHy: 'Ուղարկված' },
  { status: 'DELIVERED', label: 'Delivered', labelHy: 'Առաքված' },
]
