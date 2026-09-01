import { createHash, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import type { UserRole } from '../types/enums.js'

export interface AccessTokenPayload {
  sub: string
  role: UserRole
  email: string
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
    issuer: 'darknight.am',
  } as jwt.SignOptions)
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'darknight.am' }) as AccessTokenPayload
}

/**
 * Refresh tokens are opaque random strings, not JWTs: they must be revocable. Only the
 * SHA-256 hash is stored, so a database leak cannot be replayed as a live session.
 */
export function createRefreshToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(48).toString('base64url')
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
  return { token, tokenHash: hashToken(token), expiresAt }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Public, unguessable identifier for the order tracking page. */
export function createTrackingToken(): string {
  return randomBytes(16).toString('base64url')
}

export function createGuestToken(): string {
  return randomBytes(24).toString('base64url')
}
