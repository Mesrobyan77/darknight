import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { ExportJob } from '../../models/ExportJob.js'
import { OrderItem } from '../../models/OrderItem.js'
import { ProductionJob } from '../../models/ProductionJob.js'
import { exportEngine } from '../../exports/ExportEngine.js'
import { PRODUCTION_STAGES } from '../../types/enums.js'
import { drainExportQueue } from '../../jobs/exportWorker.js'
import { serializeExportJob } from './admin.orders.routes.js'

export const adminProductionRouter = Router()

const listSchema = z.object({
  stage: z.enum(PRODUCTION_STAGES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

/** The shop-floor board, grouped by stage. */
adminProductionRouter.get(
  '/',
  requirePermission('production:read'),
  validateQuery(listSchema),
  ah(async (req, res) => {
    const q = query<z.infer<typeof listSchema>>(req)
    const filter = q.stage ? { stage: q.stage } : {}

    const [jobs, counts] = await Promise.all([
      ProductionJob.find(filter)
        .sort({ priority: -1, createdAt: 1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      ProductionJob.aggregate([{ $group: { _id: '$stage', count: { $sum: 1 } } }]),
    ])

    const exportJobs = await ExportJob.find({ orderItemId: { $in: jobs.map((j) => j.orderItemId) } })
      .select('orderItemId side requestedFormat status')
      .lean()

    const byItem = new Map<string, typeof exportJobs>()
    for (const e of exportJobs) {
      const key = String(e.orderItemId)
      byItem.set(key, [...(byItem.get(key) ?? []), e])
    }

    res.json({
      items: jobs.map((j) => {
        const files = byItem.get(String(j.orderItemId)) ?? []
        return {
          id: String(j._id),
          orderId: String(j.orderId),
          orderItemId: String(j.orderItemId),
          orderNumber: j.orderNumber,
          stage: j.stage,
          quantity: j.quantity,
          garment: j.garment,
          sides: j.sides,
          filesTotal: files.length,
          filesReady: files.filter((f) => f.status === 'COMPLETED').length,
          filesFailed: files.filter((f) => f.status === 'FAILED').length,
          createdAt: j.createdAt,
        }
      }),
      stageCounts: Object.fromEntries(PRODUCTION_STAGES.map((s) => [s, counts.find((c) => c._id === s)?.count ?? 0])),
      page: q.page,
      total: await ProductionJob.countDocuments(filter),
    })
  }),
)

adminProductionRouter.get(
  '/:id',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const job = await ProductionJob.findById(req.params.id).lean()
    if (!job) throw notFound('Production job not found.')

    const [item, exports] = await Promise.all([
      OrderItem.findById(job.orderItemId).lean(),
      ExportJob.find({ orderItemId: job.orderItemId }).sort({ side: 1, requestedFormat: 1 }).lean(),
    ])

    res.json({
      job: {
        id: String(job._id),
        orderNumber: job.orderNumber,
        orderId: String(job.orderId),
        stage: job.stage,
        quantity: job.quantity,
        garment: job.garment,
        sides: job.sides,
        notes: job.notes,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
      },
      design: item?.designSnapshot
        ? {
            name: item.designSnapshot.name,
            dpi: item.designSnapshot.dpi,
            preview: item.designSnapshot.preview,
            printAreas: item.designSnapshot.printAreas,
            printConfiguration: item.designSnapshot.printConfiguration,
            fonts: item.designSnapshot.fonts,
            front: { ...item.designSnapshot.front, objectCount: item.designSnapshot.front.objects.length },
            back: { ...item.designSnapshot.back, objectCount: item.designSnapshot.back.objects.length },
          }
        : null,
      exports: exports.map(serializeExportJob),
    })
  }),
)

adminProductionRouter.patch(
  '/:id/stage',
  requirePermission('production:write'),
  validateBody(z.object({ stage: z.enum(PRODUCTION_STAGES) })),
  ah(async (req, res) => {
    const job = await ProductionJob.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          stage: req.body.stage,
          ...(req.body.stage === 'PRINTING' ? { startedAt: new Date() } : {}),
          ...(req.body.stage === 'READY' ? { completedAt: new Date() } : {}),
        },
      },
      { new: true },
    ).lean()
    if (!job) throw notFound('Production job not found.')
    res.json({ ok: true, stage: job.stage })
  }),
)

adminProductionRouter.post(
  '/:id/notes',
  requirePermission('production:write'),
  validateBody(z.object({ text: z.string().trim().min(1).max(1000) })),
  ah(async (req, res) => {
    const job = await ProductionJob.findByIdAndUpdate(
      req.params.id,
      { $push: { notes: { at: new Date(), authorId: req.auth!.id, authorLabel: req.auth!.email, text: req.body.text } } },
      { new: true },
    ).lean()
    if (!job) throw notFound('Production job not found.')
    res.json({ notes: job.notes })
  }),
)

/** Re-queues a failed export so the operator can retry without touching the database. */
adminProductionRouter.post(
  '/exports/:id/retry',
  requirePermission('production:write'),
  ah(async (req, res) => {
    const job = await ExportJob.findById(req.params.id)
    if (!job) throw notFound('Export job not found.')
    job.status = 'QUEUED'
    job.attempts = 0
    job.error = undefined
    await job.save()
    await drainExportQueue()
    const refreshed = await ExportJob.findById(req.params.id).lean()
    res.json({ job: serializeExportJob(refreshed as never) })
  }),
)

/**
 * Streams a production file to the operator, made anew from the frozen design each time. The
 * stored copy may be from before a fix to the exporter, and some storage plans refuse to hand
 * PDF files back.
 */
adminProductionRouter.get(
  '/exports/:id/download',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const job = await ExportJob.findById(req.params.id).lean()
    if (!job) throw notFound('Export job not found.')
    if (job.status !== 'COMPLETED' || !job.fileKey) {
      throw badRequest('This file is not ready yet. Current status: ' + job.status + '.')
    }

    const item = await OrderItem.findById(job.orderItemId).select('designSnapshot').lean()
    if (!item?.designSnapshot) throw notFound('The design of this order was not found.')
    const file = await exportEngine().export(item.designSnapshot, job.requestedFormat, job.side, { dpi: job.dpi })
    if (!file.validation.passed) throw badRequest('This file did not pass its checks: ' + file.validation.checks.filter((c) => !c.passed).map((c) => c.label).join(', '))
    await ExportJob.updateOne({ _id: job._id }, { $set: { validation: file.validation, formatNotice: file.formatNotice, fileSize: file.buffer.length } })

    res.setHeader('Content-Type', file.contentType)
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="' + job.side.toLowerCase() + '-' + job.requestedFormat.toLowerCase() + '.' + file.extension + '"',
    )
    if (file.formatNotice) res.setHeader('X-Export-Format-Notice', encodeURIComponent(file.formatNotice))
    res.send(file.buffer)
  }),
)
