import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { forbidden, unauthorized } from '../lib/errors.js'
import { verifyAccessToken } from '../lib/tokens.js'
import { AdminUser, ALL_PERMISSIONS, MANAGER_PERMISSIONS, type AdminPermission } from '../models/AdminUser.js'
import { User } from '../models/User.js'
import { STAFF_ROLES, type UserRole } from '../types/enums.js'
import { createGuestToken } from '../lib/tokens.js'

export interface AuthContext {
  id: string
  role: UserRole
  email: string
  permissions: AdminPermission[]
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext
      guestToken?: string
    }
  }
}

function readBearer(req: Request): string | null {
  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) return header.slice(7).trim()
  const cookie = (req.cookies as Record<string, string> | undefined)?.dn_access
  return cookie ?? null
}

/**
 * Resolves the caller when a token is present, but never rejects. Used on public routes
 * that behave differently for signed-in customers.
 *
 * The role is re-read from the database rather than trusted from the token, so a
 * demotion or deactivation takes effect immediately.
 */
export const attachAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = readBearer(req)
    if (token) {
      const payload = verifyAccessToken(token)
      const user = await User.findById(payload.sub).select('email role isActive').lean()
      if (user && user.isActive) {
        req.auth = {
          id: String(user._id),
          role: user.role,
          email: user.email,
          permissions: await resolvePermissions(String(user._id), user.role),
        }
      }
    }
  } catch {
    // An invalid or expired token simply means "not signed in" on a public route.
  }
  next()
}

/** Permissions always come from the server; the client cannot assert them. */
export async function resolvePermissions(userId: string, role: UserRole): Promise<AdminPermission[]> {
  if (role === 'CUSTOMER') return []
  const record = await AdminUser.findOne({ userId }).select('permissions').lean()
  if (record?.permissions?.length) return record.permissions
  return role === 'ADMIN' ? ALL_PERMISSIONS : MANAGER_PERMISSIONS
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.auth) return next(unauthorized())
  next()
}

/** Requires one of the given roles. Backend authorization, not a UI hint. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized())
    if (!roles.includes(req.auth.role)) return next(forbidden())
    next()
  }
}

/** Gate for every /api/admin route: authenticated, staff role, and the specific permission. */
export function requirePermission(permission: AdminPermission): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized())
    if (!STAFF_ROLES.includes(req.auth.role)) return next(forbidden())
    if (!req.auth.permissions.includes(permission)) {
      return next(forbidden('Your account does not have the ' + permission + ' permission.'))
    }
    next()
  }
}

export const requireStaff: RequestHandler = (req, _res, next) => {
  if (!req.auth) return next(unauthorized())
  if (!STAFF_ROLES.includes(req.auth.role)) return next(forbidden())
  next()
}

/**
 * Issues a stable anonymous identity so a guest can build a cart and a design before
 * creating an account. It carries no privileges.
 */
export function guestSession(req: Request, res: Response, next: NextFunction): void {
  const existing = (req.cookies as Record<string, string> | undefined)?.dn_guest
  if (existing) {
    req.guestToken = existing
  } else {
    const token = createGuestToken()
    req.guestToken = token
    res.cookie('dn_guest', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 90,
      path: '/',
    })
  }
  next()
}
