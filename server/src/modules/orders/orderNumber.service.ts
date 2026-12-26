import { ORDER_PREFIX } from '../../config/brand.js'
import { nextSequence } from '../../models/Counter.js'

/**
 * Human-readable order numbers: HG-2026-000001.
 *
 * The sequence restarts each year and is generated atomically, so two simultaneous
 * checkouts can never receive the same number. The raw ObjectId is never shown to a
 * customer as their order reference.
 */
export async function generateOrderNumber(now = new Date()): Promise<string> {
  const year = now.getFullYear()
  const seq = await nextSequence('order:' + year)
  return ORDER_PREFIX + '-' + year + '-' + String(seq).padStart(6, '0')
}
