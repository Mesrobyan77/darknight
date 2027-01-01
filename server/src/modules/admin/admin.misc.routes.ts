import { Router } from 'express'
import { isValidObjectId } from 'mongoose'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { ADMIN_PERMISSIONS, ALL_PERMISSIONS, AdminUser, MANAGER_PERMISSIONS } from '../../models/AdminUser.js'
import { Design } from '../../models/Design.js'
import { DesignAsset } from '../../models/DesignAsset.js'
import { Order } from '../../models/Order.js'
import { OrderItem } from '../../models/OrderItem.js'
import { Product } from '../../models/Product.js'
import { Setting, SETTING_KEYS } from '../../models/Setting.js'
import { User, hashPassword } from '../../models/User.js'
import { exportEngine } from '../../exports/ExportEngine.js'
import { GARMENT_SIDES, USER_ROLES } from '../../types/enums.js'
import { freezeDesign } from '../orders/snapshot.service.js'
import { passwordSchema } from '../auth/auth.schema.js'
import { getSetting, invalidateSettingsCache, setSetting } from '../settings/settings.service.js'
import { storage } from '../../lib/storage/index.js'
import { containsRegex, phoneRegex } from '../../lib/regex.js'

export const adminMiscRouter = Router()

/* ---------------------------------- Customers --------------------------------- */

adminMiscRouter.get(
  '/customers',
  requirePermission('customers:read'),
  validateQuery(z.object({ search: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).default(1) })),
  ah(async (req, res) => {
    const q = query<{ search?: string; page: number }>(req)
    const limit = 25
    const filter: Record<string, unknown> = { role: 'CUSTOMER' }
    if (q.search) {
      const rx = containsRegex(q.search)
      const phone = phoneRegex(q.search)
      filter.$or = [{ email: rx }, { firstName: rx }, { lastName: rx }, { phone: rx }, ...(phone ? [{ phone }] : [])]
      // "Ani Petrosyan": every word is somewhere in the name.
      const words = q.search.split(/\s+/)
      if (words.length > 1) {
        ;(filter.$or as object[]).push({ $and: words.map((word) => ({ $or: [{ firstName: containsRegex(word) }, { lastName: containsRegex(word) }] })) })
      }
    }

    const [rows, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ])

    const stats = await Order.aggregate([
      { $match: { userId: { $in: rows.map((r) => r._id) }, status: { $ne: 'CANCELLED' } } },
      { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: '$totals.total' } } },
    ])
    const statMap = new Map(stats.map((s) => [String(s._id), s]))

    res.json({
      items: rows.map((u) => ({
        id: String(u._id),
        email: u.email,
        name: u.firstName + ' ' + u.lastName,
        phone: u.phone,
        isActive: u.isActive,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        orders: statMap.get(String(u._id))?.orders ?? 0,
        spent: statMap.get(String(u._id))?.spent ?? 0,
      })),
      page: q.page,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    })
  }),
)

/* ----------------------------------- Designs ---------------------------------- */

adminMiscRouter.get(
  '/designs',
  requirePermission('designs:read'),
  validateQuery(z.object({ search: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).default(1) })),
  ah(async (req, res) => {
    const { page, search } = query<{ page: number; search?: string }>(req)
    const limit = 24
    const filter: Record<string, unknown> = {}
    if (search) {
      const rx = containsRegex(search)
      const phone = phoneRegex(search)
      const words = search.split(/\s+/).map((word) => containsRegex(word))
      const person = (first: string, last: string) => ({ $and: words.map((word) => ({ $or: [{ [first]: word }, { [last]: word }] })) })
      const [people, orders] = await Promise.all([
        User.find({ $or: [{ email: rx }, person('firstName', 'lastName'), ...(phone ? [{ phone }] : [])] }).select('_id').limit(200).lean(),
        Order.find({ $or: [{ orderNumber: rx }, person('customer.firstName', 'customer.lastName'), ...(phone ? [{ 'customer.phone': phone }] : [])] }).select('_id').limit(200).lean(),
      ])
      const bought = await OrderItem.distinct('designSnapshot.sourceDesignId', { orderId: { $in: orders.map((o) => o._id) } })
      filter.$or = [{ name: rx }, { userId: { $in: people.map((p) => p._id) } }, { _id: { $in: bought } }]
    }

    const [rows, total] = await Promise.all([
      Design.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Design.countDocuments(filter),
    ])

    const [users, products] = await Promise.all([
      User.find({ _id: { $in: rows.flatMap((r) => (r.userId ? [r.userId] : [])) } }).select('firstName lastName email').lean(),
      Product.find({ _id: { $in: rows.map((r) => r.productId) } }).select('name slug').lean(),
    ])
    const assets = await DesignAsset.find({ _id: { $in: rows.flatMap((r) => r.assets ?? []) } }).select('filename mime width height').lean()
    const assetMap = new Map(assets.map((a) => [String(a._id), { id: String(a._id), name: a.filename, mime: a.mime, width: a.width, height: a.height }]))
    const userMap = new Map(users.map((u) => [String(u._id), u]))
    const productMap = new Map(products.map((p) => [String(p._id), p]))

    res.json({
      items: rows.map((d) => ({
        id: String(d._id),
        name: d.name,
        status: d.status,
        preview: d.preview,
        printConfiguration: d.printConfiguration,
        sides: (['front', 'back'] as const).filter((s) => d.canvas[s].objects.length > 0).map((s) => s.toUpperCase()),
        originals: (d.assets ?? []).flatMap((id) => assetMap.get(String(id)) ?? []),
        objectCount: d.canvas.front.objects.length + d.canvas.back.objects.length,
        product: productMap.get(String(d.productId))?.name ?? 'Unknown',
        owner: d.userId
          ? (userMap.get(String(d.userId))?.firstName ?? '') + ' ' + (userMap.get(String(d.userId))?.lastName ?? '')
          : 'Guest',
        updatedAt: d.updatedAt,
      })),
      page,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    })
  }),
)

/** A picture exactly as the customer sent it, at its full size. */
adminMiscRouter.get(
  '/design-assets/:id/original',
  requirePermission('designs:read'),
  ah(async (req, res) => {
    const asset = isValidObjectId(req.params.id) ? await DesignAsset.findById(req.params.id).lean() : null
    if (!asset) throw notFound('This picture no longer exists.')
    res.setHeader('Content-Type', asset.mime)
    res.setHeader('Content-Disposition', 'attachment')
    res.send(await storage().get(asset.originalKey ?? asset.storageKey))
  }),
)

/** The artwork of any design, ordered or not, as a file for the print shop's own programs. */
adminMiscRouter.get(
  '/designs/:id/export',
  requirePermission('designs:read'),
  validateQuery(z.object({ format: z.enum(['PDF', 'SVG', 'PNG']).default('PDF'), side: z.enum(GARMENT_SIDES).default('FRONT') })),
  ah(async (req, res) => {
    const { format, side } = query<{ format: 'PDF' | 'SVG' | 'PNG'; side: 'FRONT' | 'BACK' }>(req)
    const design = isValidObjectId(req.params.id) ? await Design.findById(req.params.id).lean() : null
    if (!design) throw notFound('Design not found.')
    const product = await Product.findById(design.productId).lean()
    if (!product) throw notFound('This product is no longer available.')
    if (!(side === 'FRONT' ? design.canvas.front : design.canvas.back).objects.length) throw badRequest('This side is empty.')

    const result = await exportEngine().export(await freezeDesign(design, product), format, side, { textMode: 'VECTOR_OUTLINES' })
    res.setHeader('Content-Type', result.contentType)
    res.setHeader('Content-Disposition', 'attachment')
    res.send(result.buffer)
  }),
)

/* ----------------------------------- Settings --------------------------------- */

const amount = z.number().int().min(0).max(10_000_000)
const label = z.string().trim().min(1).max(80)

/** The settings the admin screens edit, checked so a typo cannot stop the checkout. */
const SETTING_SCHEMAS: Record<string, z.ZodType> = {
  [SETTING_KEYS.DELIVERY]: z.object({
    methods: z
      .array(
        z.object({
          method: z.enum(['YEREVAN', 'REGIONS', 'PICKUP']),
          label,
          labelHy: label,
          price: amount,
          freeAbove: amount,
          estimatedDays: z.string().trim().max(80),
          estimatedDaysHy: z.string().trim().max(80),
          active: z.boolean(),
        }),
      )
      .min(1)
      .refine((m) => m.some((x) => x.active), 'At least one delivery method must stay on.'),
  }),
  [SETTING_KEYS.PRINT_PRICING]: z.object({
    frontPrint: amount,
    backPrint: amount,
    premiumPrint: amount,
    quantityTiers: z
      .array(z.object({ minQuantity: z.number().int().min(2).max(999), discountPercent: z.number().min(0).max(90) }))
      .max(10)
      .refine((t) => new Set(t.map((x) => x.minQuantity)).size === t.length, 'Each quantity can appear once.'),
  }),
}

const SETTING_KEY_VALUES = Object.values(SETTING_KEYS) as [string, ...string[]]

adminMiscRouter.get(
  '/settings',
  requirePermission('settings:write'),
  ah(async (_req, res) => {
    const entries = await Promise.all(
      SETTING_KEY_VALUES.map(async (key) => [key, await getSetting(key)] as const),
    )
    res.json({ settings: Object.fromEntries(entries) })
  }),
)

adminMiscRouter.put(
  '/settings/:key',
  requirePermission('settings:write'),
  validateBody(z.object({ value: z.unknown() })),
  ah(async (req, res) => {
    if (!SETTING_KEY_VALUES.includes(req.params.key)) throw badRequest('Unknown settings key.')
    if (req.body.value === undefined || req.body.value === null) throw badRequest('A settings value is required.')

    const value = SETTING_SCHEMAS[req.params.key]?.parse(req.body.value) ?? req.body.value
    if (req.params.key === SETTING_KEYS.PRINT_PRICING) {
      // Every product carries its own print prices, so a new general price is written to them.
      const before = await getSetting<Record<string, unknown>>(req.params.key)
      const next = value as Record<string, unknown>
      const changed = ['frontPrint', 'backPrint', 'premiumPrint'].filter((k) => before[k] !== next[k])
      if (changed.length) {
        await Product.updateMany({}, { $set: Object.fromEntries(changed.map((k) => ['customization.pricingRules.' + k, next[k]])) })
      }
    }
    await setSetting(req.params.key, value, req.auth!.id)
    invalidateSettingsCache()
    res.json({ ok: true, value: await getSetting(req.params.key) })
  }),
)

/* ------------------------------------ Users ----------------------------------- */

adminMiscRouter.get(
  '/users',
  requirePermission('users:write'),
  ah(async (_req, res) => {
    const staff = await User.find({ role: { $in: ['ADMIN', 'MANAGER'] } }).sort({ createdAt: -1 }).lean()
    const records = await AdminUser.find({ userId: { $in: staff.map((s) => s._id) } }).lean()
    const recordMap = new Map(records.map((r) => [String(r.userId), r]))

    res.json({
      items: staff.map((u) => ({
        id: String(u._id),
        email: u.email,
        name: u.firstName + ' ' + u.lastName,
        role: u.role,
        isActive: u.isActive,
        permissions: recordMap.get(String(u._id))?.permissions ?? [],
        lastLoginAt: u.lastLoginAt,
      })),
      availablePermissions: ADMIN_PERMISSIONS,
    })
  }),
)

/** Gives someone access to the admin. An existing customer keeps their own password. */
adminMiscRouter.post(
  '/users',
  requirePermission('users:write'),
  validateBody(
    z.object({
      email: z.string().trim().toLowerCase().email('Enter a valid email address'),
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().max(60).default(''),
      password: passwordSchema.optional(),
      role: z.enum(['ADMIN', 'MANAGER']),
    }),
  ),
  ah(async (req, res) => {
    const { email, firstName, lastName, password, role } = req.body
    // Giving access is the owner's side of the shop: a permission to manage people is not enough.
    if (req.auth!.role !== 'ADMIN') throw forbidden('Only an administrator can give staff access.')

    let user = await User.findOne({ email })
    if (user && user.role !== 'CUSTOMER') throw conflict('This person already has access.')
    const existed = Boolean(user)
    if (user) {
      user.role = role
      user.isActive = true
      // Whatever is signed in now was signed in as a customer.
      user.sessions = []
      await user.save()
    } else {
      if (!password) throw badRequest('Choose a password for the new account.')
      user = await User.create({ email, firstName, lastName: lastName || '-', role, passwordHash: await hashPassword(password) })
    }
    await AdminUser.updateOne({ userId: user._id }, { $set: { permissions: role === 'ADMIN' ? ALL_PERMISSIONS : MANAGER_PERMISSIONS } }, { upsert: true })
    res.status(201).json({ id: String(user._id), existed })
  }),
)

adminMiscRouter.patch(
  '/users/:id',
  requirePermission('users:write'),
  validateBody(
    z.object({
      role: z.enum(USER_ROLES).optional(),
      isActive: z.boolean().optional(),
      permissions: z.array(z.enum(ADMIN_PERMISSIONS)).optional(),
    }),
  ),
  ah(async (req, res) => {
    // An admin cannot demote or deactivate their own account and lock everyone out.
    if (req.params.id === req.auth!.id && (req.body.role || req.body.isActive === false)) {
      throw badRequest('You cannot change your own role or deactivate your own account.')
    }

    const user = isValidObjectId(req.params.id) ? await User.findById(req.params.id) : null
    if (!user) throw notFound('User not found.')
    if (req.auth!.role !== 'ADMIN' && (req.body.role || req.body.permissions || user.role === 'ADMIN')) {
      throw forbidden('Only an administrator can change roles, permissions or another administrator.')
    }

    if (req.body.role) user.role = req.body.role
    if (req.body.isActive !== undefined) {
      user.isActive = req.body.isActive
      // Deactivating an account revokes its live sessions immediately.
      if (!req.body.isActive) user.sessions = []
    }
    await user.save()

    if (req.body.permissions) {
      await AdminUser.updateOne(
        { userId: user._id },
        { $set: { permissions: req.body.permissions } },
        { upsert: true },
      )
    }

    res.json({ ok: true })
  }),
)

/* ----------------------------------- Health ----------------------------------- */

adminMiscRouter.get(
  '/settings/raw',
  requirePermission('settings:write'),
  ah(async (_req, res) => {
    res.json({ items: await Setting.find().lean() })
  }),
)
