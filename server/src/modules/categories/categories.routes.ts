import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { Category } from '../../models/Category.js'
import { Product } from '../../models/Product.js'
import { notFound } from '../../lib/errors.js'

export const categoriesRouter = Router()

categoriesRouter.get(
  '/',
  ah(async (_req, res) => {
    const categories = await Category.find({ active: true }).sort({ sortOrder: 1, name: 1 }).lean()
    const counts = await Product.aggregate([
      { $match: { active: true } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ])
    const countMap = new Map(counts.map((c) => [String(c._id), c.count as number]))

    res.json({
      items: categories.map((c) => ({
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
