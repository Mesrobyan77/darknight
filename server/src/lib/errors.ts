/** Errors that are safe to surface to API clients. */
export class AppError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    Error.captureStackTrace?.(this, AppError)
  }
}

export const badRequest = (m: string, d?: unknown) => new AppError(400, 'BAD_REQUEST', m, d)
export const unauthorized = (m = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', m)
export const forbidden = (m = 'You do not have access to this resource') => new AppError(403, 'FORBIDDEN', m)
export const notFound = (m = 'Resource not found') => new AppError(404, 'NOT_FOUND', m)
export const conflict = (m: string, d?: unknown) => new AppError(409, 'CONFLICT', m, d)
export const unprocessable = (m: string, d?: unknown) => new AppError(422, 'UNPROCESSABLE', m, d)
export const tooLarge = (m: string) => new AppError(413, 'PAYLOAD_TOO_LARGE', m)
export const serverError = (m = 'Unexpected server error') => new AppError(500, 'INTERNAL', m)
