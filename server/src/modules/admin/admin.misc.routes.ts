import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { AdminUser, ADMIN_PERMISSIONS } from '../../models/AdminUser.js'
import { Design } from '../../models/Design.js'
import { Order } from '../../models/Order.js'
import { Product } from '../../models/Product.js'
import { Setting, SETTING_KEYS } from '../../models/Setting.js'
import { User } from '../../models/User.js'
import { USER_ROLES } from '../../types/enums.js'
import { getSetting, invalidateSettingsCache, setSetting } from '../settings/settings.service.js'
import { containsRegex } from '../../lib/regex.js'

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
      filter.$or = [{ email: rx }, { firstName: rx }, { lastName: rx }, { phone: rx }]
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
  validateQuery(z.object({ page: z.coerce.number().int().min(1).default(1) })),
  ah(async (req, res) => {
    const { page } = query<{ page: number }>(req)
    const limit = 24

    const [rows, total] = await Promise.all([
      Design.find().sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Design.countDocuments(),
    ])

    const [users, products] = await Promise.all([
      User.find({ _id: { $in: rows.flatMap((r) => (r.userId ? [r.userId] : [])) } }).select('firstName lastName email').lean(),
      Product.find({ _id: { $in: rows.map((r) => r.productId) } }).select('name slug').lean(),
    ])
    const userMap = new Map(users.map((u) => [String(u._id), u]))
    const productMap = new Map(products.map((p) => [String(p._id), p]))

    res.json({
      items: rows.map((d) => ({
        id: String(d._id),
        name: d.name,
        status: d.status,
        preview: d.preview,
        printConfiguration: d.printConfiguration,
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

/* ----------------------------------- Settings --------------------------------- */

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

    await setSetting(req.params.key, req.body.value, req.auth!.id)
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

    const user = await User.findById(req.params.id)
    if (!user) throw notFound('User not found.')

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
