import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, unauthorized } from '../../lib/errors.js'
import { authLimiter } from '../../middleware/rateLimit.js'
import { requireAuth } from '../../middleware/auth.js'
import { validateBody } from '../../middleware/validate.js'
import { User, hashPassword, verifyPassword } from '../../models/User.js'
import { AdminUser } from '../../models/AdminUser.js'
import { STAFF_ROLES } from '../../types/enums.js'
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from './auth.schema.js'
import {
  REFRESH_COOKIE,
  authenticate,
  clearSessionCookies,
  issueSession,
  registerUser,
  revokeSession,
  rotateRefreshToken,
} from './auth.service.js'

export const authRouter = Router()

const meta = (req: { headers: Record<string, unknown>; ip?: string }) => ({
  userAgent: String(req.headers['user-agent'] ?? '').slice(0, 200),
  ip: req.ip,
})

authRouter.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  ah(async (req, res) => {
    const user = await registerUser(req.body)
    const session = await issueSession(user, res, meta(req))
    res.status(201).json(session)
  }),
)

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  ah(async (req, res) => {
    const user = await authenticate(req.body.email, req.body.password)
    res.json(await issueSession(user, res, meta(req)))
  }),
)

/**
 * Admin sign-in. Credentials are checked first, then staff role. A customer using the
 * admin form receives the same generic failure as a wrong password, so the endpoint does
 * not reveal which accounts are staff accounts.
 */
authRouter.post(
  '/admin/login',
  authLimiter,
  validateBody(loginSchema),
  ah(async (req, res) => {
    const user = await authenticate(req.body.email, req.body.password)
    if (!STAFF_ROLES.includes(user.role)) throw unauthorized('Email or password is incorrect.')
    await AdminUser.updateOne({ userId: user._id }, { $set: { lastLoginAt: new Date() } })
    res.json(await issueSession(user, res, meta(req)))
  }),
)

authRouter.post(
  '/refresh',
  ah(async (req, res) => {
    const token = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE]
    if (!token) throw unauthorized('No active session.')
    const user = await rotateRefreshToken(token)
    res.json(await issueSession(user, res, meta(req)))
  }),
)

authRouter.post(
  '/logout',
  ah(async (req, res) => {
    const token = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE]
    if (req.auth) await revokeSession(req.auth.id, token)
    clearSessionCookies(res)
    res.json({ ok: true })
  }),
)

authRouter.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const user = await User.findById(req.auth!.id)
    if (!user) throw unauthorized()
    res.json({ user: user.toJSON(), permissions: req.auth!.permissions })
  }),
)

authRouter.patch(
  '/me',
  requireAuth,
  validateBody(updateProfileSchema),
  ah(async (req, res) => {
    const update: Record<string, unknown> = {}
    for (const key of ['firstName', 'lastName', 'phone'] as const) {
      if (req.body[key] !== undefined) update[key] = req.body[key]
    }
    if (req.body.preferences?.theme) update['preferences.theme'] = req.body.preferences.theme
    if (req.body.preferences?.language) update['preferences.language'] = req.body.preferences.language

    const user = await User.findByIdAndUpdate(req.auth!.id, { $set: update }, { new: true, runValidators: true })
    if (!user) throw unauthorized()
    res.json({ user: user.toJSON() })
  }),
)

authRouter.post(
  '/change-password',
  requireAuth,
  authLimiter,
  validateBody(changePasswordSchema),
  ah(async (req, res) => {
    const user = await User.findById(req.auth!.id).select('+passwordHash +sessions')
    if (!user) throw unauthorized()
    if (!(await verifyPassword(req.body.currentPassword, user.passwordHash))) {
      throw badRequest('Your current password is incorrect.')
    }
    user.passwordHash = await hashPassword(req.body.newPassword)
    // Changing a password invalidates every other session.
    user.sessions = []
    await user.save()
    clearSessionCookies(res)
    res.json({ ok: true, message: 'Password updated. Please sign in again.' })
  }),
)
