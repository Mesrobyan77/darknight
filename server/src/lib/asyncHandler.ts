import type { NextFunction, Request, RequestHandler, Response } from 'express'

/** Wraps an async route handler so rejected promises reach the Express error middleware. */
export function ah<T extends (req: Request, res: Response, next: NextFunction) => Promise<unknown>>(
  fn: T,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next)
  }
}
