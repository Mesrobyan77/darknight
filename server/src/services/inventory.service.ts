import { Types, type ClientSession } from 'mongoose'
import { Inventory, InventoryTransaction } from '../models/Inventory.js'
import { conflict } from '../lib/errors.js'
import { createLogger } from '../lib/logger.js'

const log = createLogger('inventory')

export interface ReservationRequest {
  variantId: Types.ObjectId
  quantity: number
  label: string
}

/**
 * Reserves stock for an order.
 *
 * Each reservation is a conditional update: it only succeeds while enough uncommitted
 * stock remains, so two concurrent checkouts cannot both claim the last unit. If any line
 * fails, every reservation already taken in this call is rolled back.
 */
export async function reserveStock(
  requests: ReservationRequest[],
  orderId: Types.ObjectId | undefined,
  session?: ClientSession,
): Promise<void> {
  const taken: ReservationRequest[] = []

  for (const req of requests) {
    const result = await Inventory.updateOne(
      { variantId: req.variantId, $expr: { $gte: [{ $subtract: ['$stock', '$reserved'] }, req.quantity] } },
      { $inc: { reserved: req.quantity } },
      { session },
    )

    if (result.modifiedCount !== 1) {
      // Undo whatever this call already reserved before reporting the failure.
      for (const done of taken) {
        await Inventory.updateOne({ variantId: done.variantId }, { $inc: { reserved: -done.quantity } }, { session })
      }
      throw conflict(
        `"${req.label}" no longer has enough stock. Please adjust the quantity and try again.`,
        { variantId: String(req.variantId) },
      )
    }
    taken.push(req)
  }

  if (taken.length) {
    await InventoryTransaction.insertMany(
      taken.map((t) => ({ variantId: t.variantId, orderId, reason: 'RESERVE', stockDelta: 0, reservedDelta: t.quantity })),
      { session },
    )
  }
}

/** Returns reserved units to the available pool, used when an order is cancelled. */
export async function releaseStock(
  requests: ReservationRequest[],
  orderId: Types.ObjectId,
  session?: ClientSession,
): Promise<void> {
  for (const req of requests) {
    await Inventory.updateOne(
      { variantId: req.variantId },
      { $inc: { reserved: -Math.min(req.quantity, Number.MAX_SAFE_INTEGER) } },
      { session },
    )
    // Guard against a negative reserved count if state ever drifted.
    await Inventory.updateOne({ variantId: req.variantId, reserved: { $lt: 0 } }, { $set: { reserved: 0 } }, { session })
  }
  await InventoryTransaction.insertMany(
    requests.map((r) => ({ variantId: r.variantId, orderId, reason: 'RELEASE', stockDelta: 0, reservedDelta: -r.quantity })),
    { session },
  )
}

/**
 * Converts a reservation into a permanent deduction once the order is delivered.
 * Stock leaves the building and the reservation is cleared in one update.
 */
export async function deductStock(
  requests: ReservationRequest[],
  orderId: Types.ObjectId,
  session?: ClientSession,
): Promise<void> {
  for (const req of requests) {
    await Inventory.updateOne(
      { variantId: req.variantId },
      { $inc: { stock: -req.quantity, reserved: -req.quantity } },
      { session },
    )
    await Inventory.updateOne({ variantId: req.variantId, stock: { $lt: 0 } }, { $set: { stock: 0 } }, { session })
    await Inventory.updateOne({ variantId: req.variantId, reserved: { $lt: 0 } }, { $set: { reserved: 0 } }, { session })
  }
  await InventoryTransaction.insertMany(
    requests.map((r) => ({
      variantId: r.variantId,
      orderId,
      reason: 'DEDUCT',
      stockDelta: -r.quantity,
      reservedDelta: -r.quantity,
    })),
    { session },
  )
  log.info(`deducted stock for order ${orderId}`)
}

export async function adjustStock(
  variantId: Types.ObjectId,
  newStock: number,
  actorId: string | undefined,
  note?: string,
): Promise<void> {
  const current = await Inventory.findOne({ variantId }).lean()
  const delta = newStock - (current?.stock ?? 0)
  await Inventory.updateOne({ variantId }, { $set: { stock: Math.max(0, newStock) } }, { upsert: true })
  await InventoryTransaction.create({
    variantId,
    reason: 'ADJUSTMENT',
    stockDelta: delta,
    reservedDelta: 0,
    note,
    actorId,
  })
}
