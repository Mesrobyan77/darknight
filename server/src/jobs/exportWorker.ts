import type { Types } from 'mongoose'
import { env } from '../config/env.js'
import { createLogger } from '../lib/logger.js'
import { ExportJob } from '../models/ExportJob.js'
import { OrderItem } from '../models/OrderItem.js'
import { ProductionJob } from '../models/ProductionJob.js'
import { exportEngine } from '../exports/ExportEngine.js'

const log = createLogger('export-worker')

const MAX_ATTEMPTS = 3
let running = false
let timer: NodeJS.Timeout | null = null

/**
 * Claims one queued export and produces the file.
 *
 * The claim is a conditional update, so several workers can run without processing the
 * same job twice. A job only reaches COMPLETED after its validation gate passes.
 */
async function processNext(): Promise<boolean> {
  const job = await ExportJob.findOneAndUpdate(
    { status: 'QUEUED', attempts: { $lt: MAX_ATTEMPTS } },
    { $set: { status: 'PROCESSING', startedAt: new Date() }, $inc: { attempts: 1 } },
    { new: true, sort: { createdAt: 1 } },
  )
  if (!job) return false

  try {
    if (!job.orderItemId) throw new Error('Export job has no order item to reconstruct from.')

    const item = await OrderItem.findById(job.orderItemId).lean()
    if (!item?.designSnapshot) throw new Error('The order item has no frozen design snapshot.')

    const result = await exportEngine().export(item.designSnapshot, job.requestedFormat, job.side, {
      dpi: job.dpi,
      persist: { prefix: 'production/' + String(job.orderId) + '/' + String(job.orderItemId) },
    })

    if (!result.validation.passed) {
      const failed = result.validation.checks.filter((c) => !c.passed).map((c) => c.label)
      throw new Error('Validation failed: ' + failed.join(', '))
    }

    job.status = 'COMPLETED'
    job.actualFormat = result.actualFormat
    job.formatNotice = result.formatNotice
    job.fileKey = result.fileKey
    job.fileUrl = result.fileUrl
    job.fileSize = result.buffer.length
    job.widthPx = result.widthPx
    job.heightPx = result.heightPx
    job.widthMm = Math.round(result.widthMm * 10) / 10
    job.heightMm = Math.round(result.heightMm * 10) / 10
    job.validation = result.validation
    job.error = undefined
    job.completedAt = new Date()
    await job.save()

    await refreshProductionReadiness(job.orderItemId, job.side)
    log.info('completed ' + job.requestedFormat + ' ' + job.side + ' for job ' + job._id)
  } catch (err) {
    const message = (err as Error).message
    const exhausted = job.attempts >= MAX_ATTEMPTS
    job.status = exhausted ? 'FAILED' : 'QUEUED'
    job.error = message
    await job.save()
    log.error('export job ' + job._id + ' failed (attempt ' + job.attempts + '): ' + message)
  }

  return true
}

/** A side is ready once every one of its export formats has completed and validated. */
async function refreshProductionReadiness(orderItemId: Types.ObjectId | string, side: 'FRONT' | 'BACK'): Promise<void> {
  const jobs = await ExportJob.find({ orderItemId, side }).select('status').lean()
  const ready = jobs.length > 0 && jobs.every((j) => j.status === 'COMPLETED')
  await ProductionJob.updateOne(
    { orderItemId, 'sides.side': side },
    { $set: { 'sides.$.filesReady': ready } },
  )
}

async function tick(): Promise<void> {
  if (running) return
  running = true
  try {
    // Drain the queue rather than handling one job per interval.
    let processed = 0
    while (await processNext()) {
      if (++processed >= 20) break
    }
  } catch (err) {
    log.error('worker tick failed', err)
  } finally {
    running = false
  }
}

/**
 * A file left half made by a server that stopped would show as being made for ever. It goes back in
 * the queue, or is marked failed once it has had its tries (each was counted before it started).
 */
async function releaseStuck(): Promise<void> {
  const stuck = { status: 'PROCESSING' as const }
  await ExportJob.updateMany({ ...stuck, attempts: { $gte: MAX_ATTEMPTS } }, { $set: { status: 'FAILED', error: 'The server stopped while making this file.' } })
  await ExportJob.updateMany(stuck, { $set: { status: 'QUEUED' } })
}

export function startExportWorker(): void {
  if (!env.EXPORT_WORKER_ENABLED || timer) return
  void releaseStuck()
    .catch((err) => log.error('could not release half made files', err))
    .then(tick)
  timer = setInterval(() => void tick(), env.EXPORT_WORKER_INTERVAL_MS)
  timer.unref()
  log.info('export worker started (' + env.EXPORT_WORKER_INTERVAL_MS + 'ms interval)')
}

export function stopExportWorker(): void {
  if (timer) clearInterval(timer)
  timer = null
}

/** Runs the queue to completion once. Used by tests and by the admin retry action. */
export async function drainExportQueue(): Promise<void> {
  await tick()
}
