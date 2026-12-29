import type { Request } from 'express'
import rateLimit from 'express-rate-limit'
import { env } from '../config/env.js'

const disabled = env.isTest

/**
 * On Render requests come through Cloudflare, which puts the visitor's own address in this header;
 * `req.ip` there seems to be one of the proxies, so visitors would share a count. To be confirmed on
 * the live site: a made-up value sent from outside must not start a new count.
 */
function visitor(req: Request): string {
  const header = process.env.RENDER ? req.headers['cf-connecting-ip'] : undefined
  return (typeof header === 'string' && header) || req.ip || 'unknown'
}

function make(windowMs: number, max: number, message: string) {
  return rateLimit({
    windowMs,
    max: disabled ? 100_000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: visitor,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message } })
    },
  })
}

/** Broad protection for the whole API surface. */
// Local development (and its end-to-end suite) sends far more requests than any visitor would.
export const apiLimiter = make(60_000, env.isProd ? 300 : 5000, 'Too many requests. Please slow down and try again shortly.')

/** Credential endpoints get a much tighter budget to blunt brute-force attempts. */
export const authLimiter = make(
  15 * 60_000,
  20,
  'Too many authentication attempts. Please wait a few minutes before trying again.',
)

export const uploadLimiter = make(60_000, 40, 'Too many uploads in a short time. Please wait a moment.')

/** Looking an order up by number and phone: enough for a forgetful customer, too few for guessing. */
export const lookupLimiter = make(15 * 60_000, 15, 'Too many tries. Please wait a few minutes.')

export const orderLimiter = make(60_000, 12, 'Too many order attempts. Please wait a moment before retrying.')
