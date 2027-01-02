import { Router } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { validateBody } from '../../middleware/validate.js'
import { Cart } from '../../models/Cart.js'
import { Inventory } from '../../models/Inventory.js'
import { resolveProductAndVariant } from '../products/products.service.js'
import { loadDesignForRequester, runValidation } from '../designs/designs.service.js'
import { DELIVERY_METHODS } from '../../types/enums.js'
import { buildCart, findCart, getOrCreateCart } from './cart.service.js'
import { priceLine } from '../../services/pricing.service.js'
import { getPrintPricing } from '../settings/settings.service.js'

export const cartRouter = Router()

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid identifier')

const addItemSchema = z.object({
  productId: objectId,
  variantId: objectId,
  designId: objectId.optional(),
  quantity: z.number().int().min(1).max(99).default(1),
  printConfiguration: z.object({ front: z.boolean(), back: z.boolean() }).default({ front: false, back: false }),
  premiumPrint: z.boolean().default(false),
})

const updateItemSchema = z.object({
  quantity: z.number().int().min(1).max(99).optional(),
  printConfiguration: z.object({ front: z.boolean(), back: z.boolean() }).optional(),
  premiumPrint: z.boolean().optional(),
})

const deliveryQuery = z.enum(DELIVERY_METHODS).optional()

cartRouter.get(
  '/',
  ah(async (req, res) => {
    const cart = (await findCart(req)) ?? ({ items: [] } as never)
    const method = deliveryQuery.parse(req.query.delivery || undefined)
    res.json(await buildCart(cart, req, method))
  }),
)

/**
 * Adds a line. A customised line is validated against the product before it is accepted,
 * so an invalid design can never sit silently in the cart until checkout.
 */
cartRouter.post(
  '/items',
  validateBody(addItemSchema),
  ah(async (req, res) => {
    const body = req.body as z.infer<typeof addItemSchema>
    const { product, variant } = await resolveProductAndVariant(body.productId, body.variantId)

    let printConfiguration = body.printConfiguration
    if (body.designId) {
      const design = await loadDesignForRequester(body.designId, req, 'read')
      if (String(design.productId) !== body.productId) {
        throw badRequest('This design belongs to a different product.')
      }
      // The design decides which sides print, not the client request.
      printConfiguration = design.printConfiguration
      const validation = await runValidation(product, design)
      if (!validation.valid) {
        throw badRequest('This design cannot be ordered yet. Open the design studio to fix the issues.', {
          issues: validation.issues,
        })
      }
    } else if (printConfiguration.front || printConfiguration.back) {
      throw badRequest('Print sides can only be selected for a customised product.')
    }

    const inventory = await Inventory.findOne({ variantId: variant._id }).lean()
    const available = inventory ? Math.max(0, inventory.stock - inventory.reserved) : 0
    if (available < body.quantity) {
      throw badRequest(
        available === 0 ? 'This size is out of stock.' : 'Only ' + available + ' left in this size.',
      )
    }

    const cartDoc = await Cart.findById((await getOrCreateCart(req))._id)
    if (!cartDoc) throw notFound('Cart not found.')

    // A customised line is unique per design; only plain products merge by quantity.
    const existing = !body.designId
      ? cartDoc.items.find(
          (i) =>
            String(i.variantId) === body.variantId &&
            !i.designId &&
            i.premiumPrint === body.premiumPrint,
        )
      : undefined

    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + body.quantity)
    } else {
      cartDoc.items.push({
        _id: new Types.ObjectId(),
        productId: product._id,
        variantId: variant._id,
        designId: body.designId ? new Types.ObjectId(body.designId) : undefined,
        quantity: body.quantity,
        printConfiguration,
        premiumPrint: body.premiumPrint,
        addedAt: new Date(),
      })
    }
    await cartDoc.save()

    res.status(201).json(await buildCart(cartDoc.toObject(), req))
  }),
)

cartRouter.put(
  '/items/:itemId',
  validateBody(updateItemSchema),
  ah(async (req, res) => {
    const cart = await Cart.findById((await getOrCreateCart(req))._id)
    if (!cart) throw notFound('Cart not found.')
    const item = cart.items.find((i) => String(i._id) === req.params.itemId)
    if (!item) throw notFound('This item is no longer in your cart.')

    const body = req.body as z.infer<typeof updateItemSchema>
    if (body.quantity !== undefined) item.quantity = body.quantity
    if (body.premiumPrint !== undefined) item.premiumPrint = body.premiumPrint
    if (body.printConfiguration && !item.designId) {
      throw badRequest('Print sides can only be changed on a customised product.')
    }
    await cart.save()

    res.json(await buildCart(cart.toObject(), req))
  }),
)

cartRouter.delete(
  '/items/:itemId',
  ah(async (req, res) => {
    const cart = await Cart.findById((await getOrCreateCart(req))._id)
    if (!cart) throw notFound('Cart not found.')
    cart.items = cart.items.filter((i) => String(i._id) !== req.params.itemId)
    await cart.save()
    res.json(await buildCart(cart.toObject(), req))
  }),
)

cartRouter.delete(
  '/',
  ah(async (req, res) => {
    const cart = await Cart.findById((await getOrCreateCart(req))._id)
    if (cart) {
      cart.items = []
      await cart.save()
    }
    res.json(await buildCart({ items: [] } as never, req))
  }),
)

/**
 * Live price quote for the design studio. Same engine as the cart and the order, so the
 * number shown while designing is the number that will be charged.
 */
cartRouter.post(
  '/quote',
  validateBody(
    z.object({
      productId: objectId,
      variantId: objectId,
      quantity: z.number().int().min(1).max(99),
      printConfiguration: z.object({ front: z.boolean(), back: z.boolean() }),
      premiumPrint: z.boolean().default(false),
    }),
  ),
  ah(async (req, res) => {
    const { product, variant } = await resolveProductAndVariant(req.body.productId, req.body.variantId)
    const pricing = await getPrintPricing()
    res.json({
      quote: priceLine(
        {
          product,
          variant,
          printConfiguration: req.body.printConfiguration,
          premiumPrint: req.body.premiumPrint,
          quantity: req.body.quantity,
        },
        pricing,
      ),
      currency: 'AMD',
    })
  }),
)
