import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { Category } from '../../models/Category.js'
import { Product } from '../../models/Product.js'
import { notFound } from '../../lib/errors.js'
import { remembered } from '../../lib/catalogMemory.js'

export const categoriesRouter = Router()

categoriesRouter.get(
  '/',
  ah(async (_req, res) => {
    const [categories, counts] = await remembered('categories', () => Promise.all([
      Category.find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      Product.aggregate([{ $group: { _id: '$categoryId', count: { $sum: { $cond: ['$active', 1, 0] } } } }]),
    ]))
    const countMap = new Map(counts.map((c) => [String(c._id), c.count as number]))

    res.json({
      // Left out while all its products are hidden. A new one, still without any, is shown.
      items: categories.filter((c) => countMap.get(String(c._id)) !== 0).map((c) => ({
        id: String(c._id),
        name: c.name,
        nameHy: c.nameHy,
        slug: c.slug,
        description: c.description,
        descriptionHy: c.descriptionHy,
        image: c.image,
        productCount: countMap.get(String(c._id)) ?? 0,
      })),
    })
  }),
)

categoriesRouter.get(
  '/:slug',
  ah(async (req, res) => {
    const category = await Category.findOne({ slug: req.params.slug, active: true }).lean()
    if (!category) throw notFound('This collection does not exist.')
    res.json({
      category: {
        id: String(category._id),
        name: category.name,
        nameHy: category.nameHy,
        slug: category.slug,
        description: category.description,
        descriptionHy: category.descriptionHy,
        image: category.image,
      },
    })
  }),
)
