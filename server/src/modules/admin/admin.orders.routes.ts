import { Router } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { ExportJob } from '../../models/ExportJob.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { OrderStatusHistory } from '../../models/OrderStatusHistory.js'
import { Payment } from '../../models/Payment.js'
import { ORDER_STATUSES } from '../../types/enums.js'
import { transitionOrder } from '../orders/orderStatus.service.js'
import { containsRegex, phoneRegex } from '../../lib/regex.js'

export const adminOrdersRouter = Router()

const listSchema = z.object({
  /** CASH_DUE: handed over, but nobody has said that the cash was received. */
  status: z.enum([...ORDER_STATUSES, 'CASH_DUE']).optional(),
  search: z.string().trim().max(120).optional(),
  custom: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

adminOrdersRouter.get(
  '/',
  requirePermission('orders:read'),
  validateQuery(listSchema),
  ah(async (req, res) => {
    const q = query<z.infer<typeof listSchema>>(req)
    const filter: Record<string, unknown> & { $or?: object[] } = {}
    if (q.status === 'CASH_DUE') Object.assign(filter, { status: 'DELIVERED', paymentProvider: 'CASH', paymentStatus: 'PENDING' })
    else if (q.status) filter.status = q.status
    if (q.custom) filter.hasCustomItems = q.custom === 'true'
    if (q.search) {
      const rx = containsRegex(q.search)
      filter.$or = [
        { orderNumber: rx },
        { 'customer.phone': rx },
        { 'customer.email': rx },
        { 'customer.firstName': rx },
        { 'customer.lastName': rx },
      ]
      // "Sara Testova": every word is somewhere in the name.
      const words = q.search.split(/\s+/)
      if (words.length > 1) {
        filter.$or.push({
          $and: words.map((word) => ({ $or: [{ 'customer.firstName': containsRegex(word) }, { 'customer.lastName': containsRegex(word) }] })),
        })
      }
      const phone = phoneRegex(q.search)
      if (phone) filter.$or.push({ 'customer.phone': phone })
    }

    const skip = (q.page - 1) * q.limit
    const [rows, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(q.limit).lean(),
      Order.countDocuments(filter),
    ])
    // What the courier or the shelf still owes.
    const [due] = q.status === 'CASH_DUE' ? await Order.aggregate<{ sum: number }>([{ $match: filter }, { $group: { _id: null, sum: { $sum: '$totals.total' } } }]) : []

    res.json({
      sum: due?.sum,
      items: rows.map((o) => ({
        id: String(o._id),
        orderNumber: o.orderNumber,
        customer: o.customer.firstName + ' ' + o.customer.lastName,
        phone: o.customer.phone,
        total: o.totals.total,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentProvider: o.paymentProvider,
        itemCount: o.itemCount,
        hasCustomItems: o.hasCustomItems,
        createdAt: o.createdAt,
      })),
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    })
  }),
)

const reportSchema = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine((r) => r.from <= r.to, { message: 'The first day must not be after the last day.' })

const REPORT_LIMIT = 5000
const DAY_MS = 86_400_000
/** A day in the shop starts at midnight in Yerevan, wherever the server runs. */
const yerevanMidnight = (day: string) => new Date(day + 'T00:00:00+04:00')

/** Every order placed between two days, for the accountant's table. The browser turns it into a spreadsheet. */
adminOrdersRouter.get(
  '/report',
  requirePermission('orders:read'),
  validateQuery(reportSchema),
  ah(async (req, res) => {
    const q = query<z.infer<typeof reportSchema>>(req)
    const orders = await Order.find({
      createdAt: { $gte: yerevanMidnight(q.from), $lt: new Date(yerevanMidnight(q.to).getTime() + DAY_MS) },
    })
      .sort({ createdAt: 1 })
      .limit(REPORT_LIMIT + 1)
      .select('orderNumber customer totals status paymentProvider paymentStatus itemCount createdAt deliveredAt cashReceivedAt')
      .lean()
    if (orders.length > REPORT_LIMIT) throw badRequest('Too many orders for one file. Choose fewer days.')

    // The frozen designs are heavy and are not needed here.
    const items = await OrderItem.find({ orderId: { $in: orders.map((o) => o._id) } })
      .select('orderId quantity snapshot.productName snapshot.productNameHy snapshot.color snapshot.colorHy snapshot.size')
      .lean()
    const byOrder = new Map<string, typeof items>()
    for (const item of items) {
      const key = String(item.orderId)
      byOrder.set(key, [...(byOrder.get(key) ?? []), item])
    }

    res.set('Cache-Control', 'no-store')
    res.json({
      orders: orders.map((o) => ({
        orderNumber: o.orderNumber,
        customer: o.customer.firstName + ' ' + o.customer.lastName,
        phone: o.customer.phone,
        totals: o.totals,
        status: o.status,
        paymentProvider: o.paymentProvider,
        paymentStatus: o.paymentStatus,
        itemCount: o.itemCount,
        createdAt: o.createdAt,
        deliveredAt: o.deliveredAt,
        cashReceivedAt: o.cashReceivedAt,
        items: (byOrder.get(String(o._id)) ?? []).map((i) => ({
          name: i.snapshot.productName,
          nameHy: i.snapshot.productNameHy,
          color: i.snapshot.color,
          colorHy: i.snapshot.colorHy,
          size: i.snapshot.size,
          quantity: i.quantity,
        })),
      })),
    })
  }),
)

adminOrdersRouter.get(
  '/:id',
  requirePermission('orders:read'),
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) throw notFound('Order not found.')
    const order = await Order.findById(req.params.id).lean()
    if (!order) throw notFound('Order not found.')

    const [items, history, payment, exports] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      OrderStatusHistory.find({ orderId: order._id }).sort({ createdAt: 1 }).lean(),
      Payment.findOne({ orderId: order._id }).lean(),
      ExportJob.find({ orderId: order._id }).sort({ side: 1, requestedFormat: 1 }).lean(),
    ])

    res.json({
      order: {
        id: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        customer: order.customer,
        delivery: order.delivery,
        totals: order.totals,
        paymentProvider: order.paymentProvider,
        paymentStatus: order.paymentStatus,
        trackingToken: order.trackingToken,
        customerNote: order.customerNote,
        internalNote: order.internalNote,
        createdAt: order.createdAt,
        confirmedAt: order.confirmedAt,
        shippedAt: order.shippedAt,
        deliveredAt: order.deliveredAt,
        cashReceivedAt: order.cashReceivedAt,
        cashReceivedBy: order.cashReceivedBy,
      },
      items: items.map((i) => ({
        id: String(i._id),
        snapshot: i.snapshot,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
        printConfiguration: i.printConfiguration,
        premiumPrint: i.premiumPrint,
        customized: Boolean(i.designSnapshot),
        // The frozen design is exposed so an admin can inspect exactly what will be printed.
        design: i.designSnapshot
          ? {
              name: i.designSnapshot.name,
              originals: i.designSnapshot.assets.map((a) => ({ id: String(a.assetId), mime: a.mime, width: a.width, height: a.height })),
              dpi: i.designSnapshot.dpi,
              preview: i.designSnapshot.preview,
              printAreas: i.designSnapshot.printAreas,
              printConfiguration: i.designSnapshot.printConfiguration,
              frontObjects: i.designSnapshot.front.objects.length,
              backObjects: i.designSnapshot.back.objects.length,
              fonts: i.designSnapshot.fonts.map((f) => f.family),
            }
          : null,
      })),
      history: history.map((h) => ({
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        actor: h.actorLabel,
        note: h.note,
        at: h.createdAt,
      })),
      payment,
      exports: exports.map(serializeExportJob),
    })
  }),
)

adminOrdersRouter.patch(
  '/:id/status',
  requirePermission('orders:write'),
  validateBody(z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(1000).optional() })),
  ah(async (req, res) => {
    await transitionOrder(req.params.id, req.body.status, { id: req.auth!.id, label: req.auth!.email }, req.body.note)
    res.json({ ok: true })
  }),
)

/** Cash is taken by a person, so a person says so here; a mistaken mark can be taken back. */
adminOrdersRouter.patch(
  '/:id/cash',
  requirePermission('orders:write'),
  validateBody(z.object({ received: z.boolean() })),
  ah(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) throw notFound('Order not found.')
    const order = await Order.findById(req.params.id).select('paymentProvider paymentStatus status').lean()
    if (!order) throw notFound('Order not found.')
    if (order.paymentProvider !== 'CASH') throw badRequest('This order is not paid in cash.')

    const { received } = req.body
    const now = new Date()
    const marked = await Order.updateOne(
      received
        ? { _id: order._id, paymentStatus: 'PENDING', status: { $ne: 'CANCELLED' } }
        : { _id: order._id, paymentStatus: 'PAID' },
      received
        ? { $set: { paymentStatus: 'PAID', cashReceivedAt: now, cashReceivedBy: req.auth!.email } }
        : { $set: { paymentStatus: 'PENDING' }, $unset: { cashReceivedAt: 1, cashReceivedBy: 1 } },
    )
    if (marked.modifiedCount === 1) {
      await Payment.updateOne(
        { orderId: order._id, provider: 'CASH' },
        {
          $set: { status: received ? 'PAID' : 'PENDING', ...(received ? { paidAt: now } : {}) },
          ...(received ? {} : { $unset: { paidAt: 1 } }),
          $push: { events: { at: now, type: received ? 'cash-received' : 'cash-mark-removed', payload: { by: req.auth!.email } } },
        },
      )
    } else if (received && order.status === 'CANCELLED') {
      throw badRequest('This order is cancelled.')
    }
    res.json({ ok: true })
  }),
)

adminOrdersRouter.patch(
  '/:id/note',
  requirePermission('orders:write'),
  validateBody(z.object({ internalNote: z.string().trim().max(2000) })),
  ah(async (req, res) => {
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { $set: { internalNote: req.body.internalNote } },
      { new: true },
    ).lean()
    if (!order) throw notFound('Order not found.')
    res.json({ ok: true })
  }),
)

export function serializeExportJob(input: object) {
  const job = input as Record<string, unknown>
  return {
    id: String(job._id),
    itemId: job.orderItemId ? String(job.orderItemId) : undefined,
    side: job.side,
    requestedFormat: job.requestedFormat,
    actualFormat: job.actualFormat,
    formatNotice: job.formatNotice,
    status: job.status,
    fileUrl: job.fileUrl,
    fileSize: job.fileSize,
    widthPx: job.widthPx,
    heightPx: job.heightPx,
    widthMm: job.widthMm,
    heightMm: job.heightMm,
    dpi: job.dpi,
    validation: job.validation,
    error: job.error,
    attempts: job.attempts,
    completedAt: job.completedAt,
  }
}
