import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateQuery } from '../../middleware/validate.js'
import { Inventory } from '../../models/Inventory.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { ProductionJob } from '../../models/ProductionJob.js'
import { User } from '../../models/User.js'

export const adminAnalyticsRouter = Router()

/** Orders that represent real revenue: cancelled orders are excluded everywhere. */
const REVENUE_MATCH = { status: { $ne: 'CANCELLED' as const } }

/**
 * Dashboard overview. Every figure answers an operational question the shop actually has:
 * what came in, what must be produced, and what is about to run out.
 */
adminAnalyticsRouter.get(
  '/overview',
  requirePermission('analytics:read'),
  ah(async (_req, res) => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const [revenueAll, revenueToday, revenueMonth, newOrders, production, lowStock, customers] = await Promise.all([
      Order.aggregate([{ $match: REVENUE_MATCH }, { $group: { _id: null, total: { $sum: '$totals.total' }, count: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: { ...REVENUE_MATCH, createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$totals.total' }, count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { ...REVENUE_MATCH, createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$totals.total' }, count: { $sum: 1 } } },
      ]),
      Order.countDocuments({ status: 'PENDING' }),
      ProductionJob.countDocuments({ stage: { $in: ['CONFIRMED', 'PRINTING', 'QUALITY_CHECK'] }, orderId: { $nin: await Order.distinct('_id', { status: 'CANCELLED' }) } }),
      Inventory.countDocuments({ $expr: { $lte: [{ $subtract: ['$stock', '$reserved'] }, '$lowStockThreshold'] } }),
      User.countDocuments({ role: 'CUSTOMER' }),
    ])

    const totalRevenue = revenueAll[0]?.total ?? 0
    const totalOrders = revenueAll[0]?.count ?? 0

    res.json({
      revenue: {
        total: totalRevenue,
        today: revenueToday[0]?.total ?? 0,
        month: revenueMonth[0]?.total ?? 0,
        averageOrderValue: totalOrders ? Math.round(totalRevenue / totalOrders) : 0,
      },
      orders: { total: totalOrders, today: revenueToday[0]?.count ?? 0, pending: newOrders },
      production: { active: production },
      inventory: { lowStock },
      customers: { total: customers },
    })
  }),
)

adminAnalyticsRouter.get(
  '/revenue',
  requirePermission('analytics:read'),
  validateQuery(z.object({ months: z.coerce.number().int().min(1).max(24).default(8) })),
  ah(async (req, res) => {
    const { months } = query<{ months: number }>(req)
    const since = new Date()
    since.setMonth(since.getMonth() - (months - 1), 1)
    since.setHours(0, 0, 0, 0)

    const rows = await Order.aggregate([
      { $match: { ...REVENUE_MATCH, createdAt: { $gte: since } } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          revenue: { $sum: '$totals.total' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ])

    // Fill gaps so the chart shows a continuous timeline rather than skipping quiet months.
    const series: Array<{ label: string; year: number; month: number; revenue: number; orders: number }> = []
    const cursor = new Date(since)
    for (let i = 0; i < months; i++) {
      const year = cursor.getFullYear()
      const month = cursor.getMonth() + 1
      const hit = rows.find((r) => r._id.year === year && r._id.month === month)
      series.push({
        label: cursor.toLocaleString('en', { month: 'short' }),
        year,
        month,
        revenue: hit?.revenue ?? 0,
        orders: hit?.orders ?? 0,
      })
      cursor.setMonth(cursor.getMonth() + 1)
    }

    res.json({ series })
  }),
)

/** What actually sells: products, sizes, colours, and custom versus ready-made. */
adminAnalyticsRouter.get(
  '/products',
  requirePermission('analytics:read'),
  ah(async (_req, res) => {
    const liveOrderIds = await Order.distinct('_id', REVENUE_MATCH)
    const match = { orderId: { $in: liveOrderIds } }

    const [topProducts, sizes, colors, customSplit] = await Promise.all([
      OrderItem.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$snapshot.productName',
            units: { $sum: '$quantity' },
            revenue: { $sum: '$lineTotal' },
            nameHy: { $last: '$snapshot.productNameHy' },
            productId: { $last: '$productId' },
          },
        },
        { $sort: { units: -1 } },
        { $limit: 8 },
        // The garment's photograph today, not the customer's design on it.
        { $lookup: { from: 'products', localField: 'productId', foreignField: '_id', pipeline: [{ $project: { slug: 1, colors: 1, images: 1 } }], as: 'product' } },
      ]),
      OrderItem.aggregate([
        { $match: match },
        { $group: { _id: '$snapshot.size', units: { $sum: '$quantity' } } },
        { $sort: { units: -1 } },
      ]),
      OrderItem.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$snapshot.color',
            colorHex: { $first: '$snapshot.colorHex' },
            units: { $sum: '$quantity' },
          },
        },
        { $sort: { units: -1 } },
        { $limit: 8 },
      ]),
      OrderItem.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $cond: [{ $ifNull: ['$designSnapshot', false] }, 'CUSTOM', 'READY_MADE'] },
            units: { $sum: '$quantity' },
            revenue: { $sum: '$lineTotal' },
          },
        },
      ]),
    ])

    const sizeOrder = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
    res.json({
      topProducts: topProducts.map((p) => {
        const color = p.product[0]?.colors?.[0]
        return { name: p._id, nameHy: p.nameHy, units: p.units, revenue: p.revenue, image: color?.images?.[0] ?? color?.mockups?.FRONT ?? p.product[0]?.images?.[0]?.url }
      }),
      sizes: sizes
        .map((s) => ({ size: s._id as string, units: s.units as number }))
        .sort((a, b) => sizeOrder.indexOf(a.size) - sizeOrder.indexOf(b.size)),
      colors: colors.map((c) => ({ color: c._id, colorHex: c.colorHex, units: c.units })),
      custom: {
        custom: customSplit.find((c) => c._id === 'CUSTOM') ?? { units: 0, revenue: 0 },
        readyMade: customSplit.find((c) => c._id === 'READY_MADE') ?? { units: 0, revenue: 0 },
      },
    })
  }),
)

/** How orders are distributed across the fulfilment pipeline right now. */
adminAnalyticsRouter.get(
  '/status-distribution',
  requirePermission('analytics:read'),
  ah(async (_req, res) => {
    const rows = await Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }])
    res.json({ items: rows.map((r) => ({ status: r._id, count: r.count })) })
  }),
)

/** Recent activity feed for the dashboard. */
adminAnalyticsRouter.get(
  '/activity',
  requirePermission('analytics:read'),
  ah(async (_req, res) => {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(10).lean()
    res.json({
      items: orders.map((o) => ({
        orderId: String(o._id),
        orderNumber: o.orderNumber,
        customer: o.customer.firstName + ' ' + o.customer.lastName,
        total: o.totals.total,
        status: o.status,
        hasCustomItems: o.hasCustomItems,
        at: o.createdAt,
      })),
    })
  }),
)
