import type { Types } from 'mongoose'
import { inTurn } from '../lib/inTurn.js'
import { createLogger } from '../lib/logger.js'
import { OrderItem, type IOrderItem } from '../models/OrderItem.js'
import { ProductionJob } from '../models/ProductionJob.js'
import { preflight } from './preflight.js'

const log = createLogger('print-check')

/** Checks an ordered garment for printing and notes the result on its job, for the board. Never throws. */
export async function recordCheck(itemId: Types.ObjectId | string): Promise<void> {
  try {
    const item = (await OrderItem.findById(itemId).lean()) as IOrderItem | null
    if (!item?.designSnapshot) return
    const report = await inTurn(() => preflight(item))
    await ProductionJob.updateOne({ orderItemId: item._id }, { $set: { printStatus: report.status, printFiles: report.regions.length, 'sides.$[].filesReady': report.found !== 'RED' } })
  } catch (err) {
    log.error('could not check order line ' + String(itemId), err)
  }
}
