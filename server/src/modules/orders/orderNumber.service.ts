import { nextSequence } from '../../models/Counter.js'

/**
 * Human-readable order numbers: DN-2026-000001.
 *
 * The sequence restarts each year and is generated atomically, so two simultaneous
 * checkouts can never receive the same number. The raw ObjectId is never shown to a
 * customer as their order reference.
 */
export async function generateOrderNumber(now = new Date()): Promise<string> {
  const year = now.getFullYear()
  const seq = await nextSequence('order:' + year)
  return 'DN-' + year + '-' + String(seq).padStart(6, '0')
}
