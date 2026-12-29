/**
 * Work that holds full pictures in memory goes through here: a small server does it one piece after
 * another instead of running out of room when several arrive together.
 */
let queue: Promise<unknown> = Promise.resolve()

export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work)
  queue = next.catch(() => undefined)
  return next
}
