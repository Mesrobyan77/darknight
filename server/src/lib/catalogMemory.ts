import type { RequestHandler } from 'express'

/**
 * What every visitor asks for and hardly ever changes (lists of garments, filters, categories, fonts)
 * is read from the database once and kept here. The shop is one process and all changes go through
 * it, so they are forgotten the moment something is changed; the time limit is only for a change
 * made in the database by hand.
 */
const KEEP_MS = 5 * 60_000
/** Searches and filters can be endless; the answers nobody asked for lately go first. */
const MOST = 80

const kept = new Map<string, { answer: Promise<unknown>; at: number }>()

export async function remembered<T>(key: string, ask: () => Promise<T>): Promise<T> {
  const hit = kept.get(key)
  if (hit && Date.now() - hit.at < KEEP_MS) {
    kept.delete(key)
    kept.set(key, hit)
    return hit.answer as Promise<T>
  }
  // The promise itself is kept, so that many visitors at once ask the database one question.
  // A true promise: a database query kept as it is would be run again by everyone who waits for it.
  const entry = { answer: Promise.resolve().then(ask), at: Date.now() }
  kept.set(key, entry)
  if (kept.size > MOST) kept.delete(kept.keys().next().value!)
  try {
    return await entry.answer
  } catch (err) {
    if (kept.get(key) === entry) kept.delete(key)
    throw err
  }
}

export function forgetCatalog(): void {
  kept.clear()
}

/**
 * Around everything that may change a garment, its price or its stock. Forgotten just before the
 * answer leaves, so whoever made the change sees it with the very next question.
 */
export const forgetsCatalog: RequestHandler = (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next()
  const end = res.end
  res.end = function (this: typeof res, ...args: unknown[]) {
    forgetCatalog()
    return (end as (...a: unknown[]) => typeof res).apply(this, args)
  } as typeof res.end
  next()
}
