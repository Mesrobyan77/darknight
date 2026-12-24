import type { RequestHandler } from 'express'
import type { ZodObject, ZodSchema } from 'zod'

/** Validates and replaces req.body with the parsed, typed result. */
export function validateBody(schema: ZodSchema): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) return next(result.error)
    req.body = result.data
    next()
  }
}

/**
 * For edits: keeps only the fields the caller actually sent. `schema.partial()` on its own
 * fills every missing field with its default, which would wipe whatever was not mentioned.
 */
export function validatePatch(schema: ZodObject): RequestHandler {
  const partial = schema.partial()
  return (req, _res, next) => {
    const sent = (req.body ?? {}) as Record<string, unknown>
    const result = partial.safeParse(sent)
    if (!result.success) return next(result.error)
    req.body = Object.fromEntries(Object.entries(result.data).filter(([key]) => sent[key] !== undefined))
    next()
  }
}

/** Validates req.query. The parsed result is stashed because Express 5 makes query readonly. */
export function validateQuery(schema: ZodSchema): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query)
    if (!result.success) return next(result.error)
    ;(req as unknown as { validatedQuery: unknown }).validatedQuery = result.data
    next()
  }
}

export function query<T>(req: unknown): T {
  return (req as { validatedQuery: T }).validatedQuery
}

export function validateParams(schema: ZodSchema): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params)
    if (!result.success) return next(result.error)
    next()
  }
}
