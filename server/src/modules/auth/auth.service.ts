import type { Response } from 'express'
import { env } from '../../config/env.js'
import { conflict, unauthorized } from '../../lib/errors.js'
import { createRefreshToken, hashToken, signAccessToken } from '../../lib/tokens.js'
import { User, hashPassword, verifyPassword, type UserDoc } from '../../models/User.js'
import { resolvePermissions } from '../../middleware/auth.js'
import type { RegisterInput } from './auth.schema.js'

const ACCESS_COOKIE = 'dn_access'
const REFRESH_COOKIE = 'dn_refresh'

function cookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.isProd,
    domain: env.COOKIE_DOMAIN,
    maxAge: maxAgeMs,
    path: '/',
  }
}

export interface SessionResult {
  accessToken: string
  user: ReturnType<UserDoc['toJSON']>
  permissions: string[]
}

/** Issues a new access/refresh pair and records the session against the user. */
export async function issueSession(
  user: UserDoc,
  res: Response,
  meta: { userAgent?: string; ip?: string },
): Promise<SessionResult> {
  const accessToken = signAccessToken({ sub: String(user._id), role: user.role, email: user.email })
  const refresh = createRefreshToken()

  // One update in the database, so two tabs signing in or refreshing at once cannot trip each
  // other. The list is bounded so one account cannot gather sessions without end.
  user.lastLoginAt = new Date()
  const session = { tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt, createdAt: new Date(), ...meta }
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: user.lastLoginAt }, $push: { sessions: { $each: [session], $slice: -10 } } })

  res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(1000 * 60 * 15))
  res.cookie(REFRESH_COOKIE, refresh.token, cookieOptions(env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000))

  return {
    accessToken,
    user: user.toJSON(),
    permissions: await resolvePermissions(String(user._id), user.role),
  }
}

export function clearSessionCookies(res: Response): void {
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: env.isProd, domain: env.COOKIE_DOMAIN, path: '/' }
  res.clearCookie(ACCESS_COOKIE, base)
  res.clearCookie(REFRESH_COOKIE, base)
}

export async function registerUser(input: RegisterInput): Promise<UserDoc> {
  const existing = await User.findOne({ email: input.email }).select('_id').lean()
  if (existing) {
    throw conflict('An account with this email already exists. Try signing in instead.')
  }
  return User.create({
    email: input.email,
    passwordHash: await hashPassword(input.password),
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    role: 'CUSTOMER',
  })
}

/**
 * Verifies credentials. The same message is returned for an unknown email and a wrong
 * password so the endpoint cannot be used to enumerate accounts. Deactivated accounts are
 * refused even with correct credentials.
 */
export async function authenticate(email: string, password: string): Promise<UserDoc> {
  const user = await User.findOne({ email }).select('+passwordHash +sessions')
  const invalid = unauthorized('Email or password is incorrect.')
  if (!user) {
    // Equalise timing so a missing account is not distinguishable by response latency.
    await hashPassword(password)
    throw invalid
  }
  if (!(await verifyPassword(password, user.passwordHash))) throw invalid
  if (!user.isActive) throw unauthorized('This account has been deactivated. Please contact support.')
  return user
}

/** Rotates a refresh token: the presented token is consumed and replaced. */
export async function rotateRefreshToken(rawToken: string): Promise<UserDoc> {
  const tokenHash = hashToken(rawToken)
  // Taken out as it is read, so a token works once even when it is presented twice at once.
  const user = await User.findOneAndUpdate(
    { 'sessions.tokenHash': tokenHash },
    { $pull: { sessions: { tokenHash } } },
    { returnDocument: 'before' },
  ).select('+sessions')
  const session = user?.sessions.find((s) => s.tokenHash === tokenHash)
  if (!user || !session || session.expiresAt < new Date()) throw unauthorized('Your session has expired. Please sign in again.')
  if (!user.isActive) throw unauthorized('This account has been deactivated.')
  return user
}

export async function revokeSession(userId: string, rawToken?: string): Promise<void> {
  if (!rawToken) {
    await User.updateOne({ _id: userId }, { $set: { sessions: [] } })
    return
  }
  await User.updateOne({ _id: userId }, { $pull: { sessions: { tokenHash: hashToken(rawToken) } } })
}

export { ACCESS_COOKIE, REFRESH_COOKIE }
