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

  const allowed = ORDER_STATUS_FLOW[previousStatus] ?? []
  if (!allowed.includes(newStatus)) {
    throw badRequest(
      'An order cannot move from ' + previousStatus + ' to ' + newStatus + '.',
      { allowed },
    )
  }

  const items = await OrderItem.find({ orderId: order._id }).select('variantId quantity snapshot').lean()
  const reservations = items.map((i) => ({
    variantId: i.variantId,
    quantity: i.quantity,
    label: i.snapshot.productName,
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
    await releaseStock(reservations, order._id)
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
