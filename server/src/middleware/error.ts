import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import mongoose from 'mongoose'
import multer from 'multer'
import { AppError } from '../lib/errors.js'
import { createLogger } from '../lib/logger.js'
import { env } from '../config/env.js'

const log = createLogger('http')

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route matches ${req.method} ${req.path}` } })
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } })
    return
  }

  // A file over the upload limit is the sender's to fix, not a failure of the server.
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: { code: 'IMAGE_TOO_LARGE', message: 'This file is too large. Please choose a smaller picture.' } })
    return
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Some of the submitted values are not valid.',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    })
    return
  }

  if (err instanceof mongoose.Error.ValidationError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Some of the submitted values are not valid.',
        details: Object.entries(err.errors).map(([path, e]) => ({ path, message: e.message })),
      },
    })
    return
  }

  const mongoErr = err as { code?: number; keyValue?: Record<string, unknown> }
  if (mongoErr.code === 11000) {
    const field = Object.keys(mongoErr.keyValue ?? {})[0] ?? 'value'
    res.status(409).json({
      error: { code: 'DUPLICATE', message: `This ${field} is already in use.`, details: { field } },
    })
    return
  }

  if ((err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' } })
    return
  }

  log.error('unhandled error', err)
  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'Something went wrong on our side. Please try again.',
      ...(env.isProd ? {} : { debug: (err as Error)?.message, stack: (err as Error)?.stack }),
    },
  })
}
