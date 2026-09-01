import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { requireAuth } from '../../middleware/auth.js'
import { Design, SavedDesign } from '../../models/Design.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { Product } from '../../models/Product.js'
import { serializeDesign } from '../designs/designs.service.js'
import { serializeOrder } from '../orders/orders.service.js'

export const accountRouter = Router()

accountRouter.use(requireAuth)

/** Everything the account dashboard needs, in one request. */
accountRouter.get(
  '/overview',
  ah(async (req, res) => {
    const userId = req.auth!.id

    const [orders, designs, stats] = await Promise.all([
      Order.find({ userId }).sort({ createdAt: -1 }).limit(3).lean(),
      Design.find({ userId, status: { $ne: 'ARCHIVED' } }).sort({ updatedAt: -1 }).limit(4).lean(),
      Order.aggregate([
        { $match: { userId: req.auth!.id, status: { $ne: 'CANCELLED' } } },
        { $group: { _id: null, count: { $sum: 1 }, spent: { $sum: '$totals.total' } } },
      ]),
    ])

    const items = await OrderItem.find({ orderId: { $in: orders.map((o) => o._id) } })
      .select('orderId snapshot quantity')
      .lean()

    res.json({
      recentOrders: orders.map((o) => ({
        ...serializeOrder(o),
        items: items
          .filter((i) => String(i.orderId) === String(o._id))
          .map((i) => ({ name: i.snapshot.productName, image: i.snapshot.image, quantity: i.quantity })),
      })),
      recentDesigns: designs.map(serializeDesign),
      stats: { orders: stats[0]?.count ?? 0, spent: stats[0]?.spent ?? 0, designs: designs.length },
    })
  }),
)

/** The saved design library, with enough product context to reopen the studio. */
accountRouter.get(
  '/designs',
  ah(async (req, res) => {
    const designs = await Design.find({ userId: req.auth!.id, status: { $ne: 'ARCHIVED' } })
      .sort({ updatedAt: -1 })
      .lean()

    const products = await Product.find({ _id: { $in: designs.map((d) => d.productId) } })
      .select('name nameHy slug images customization')
      .lean()
    const productMap = new Map(products.map((p) => [String(p._id), p]))
    const saved = await SavedDesign.find({ userId: req.auth!.id }).lean()
    const savedMap = new Map(saved.map((s) => [String(s.designId), s]))

    res.json({
      items: designs.map((d) => {
        const product = productMap.get(String(d.productId))
        return {
          ...serializeDesign(d),
          pinned: savedMap.get(String(d._id))?.pinned ?? false,
          lastOpenedAt: savedMap.get(String(d._id))?.lastOpenedAt,
          product: product
            ? { id: String(product._id), name: product.name, nameHy: product.nameHy, slug: product.slug }
            : null,
          objectCount: d.canvas.front.objects.length + d.canvas.back.objects.length,
        }
      }),
    })
  }),
)
