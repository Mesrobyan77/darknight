import { rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Router } from 'express'
import { Types } from 'mongoose'
import sharp from 'sharp'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { AppError, badRequest, notFound } from '../../lib/errors.js'
import { inTurn } from '../../lib/inTurn.js'
import { storage } from '../../lib/storage/index.js'
import { requirePermission } from '../../middleware/auth.js'
import { query, validateBody, validateQuery } from '../../middleware/validate.js'
import { Order } from '../../models/Order.js'
import { OrderItem, type IOrderItem } from '../../models/OrderItem.js'
import { ProductionPackage, type IProductionPackage } from '../../models/ProductionPackage.js'
import { cancelPackage, itemFolder, packageFile, packageIsHere, queuePackage, regionFileName } from '../../exports/package.js'
import { findingKey, preflight, withEnhanced, type Preflight } from '../../exports/preflight.js'
import { pictureOf, type RegionPlan } from '../../exports/regions.js'
import { thumbnail, writeRegion } from '../../exports/regionFiles.js'
import { recordCheck } from '../../exports/recordCheck.js'

/** The print centre of an order: what will be printed, how good it is, and the files. */
export const adminPrintRouter = Router()

const LIVE = ['QUEUED', 'BUILDING'] as const

const packageView = (p: IProductionPackage) => ({
  id: String(p._id), version: p.version, status: p.status, progress: p.progress, printStatus: p.printStatus, fileName: p.fileName, size: p.size, checksum: p.checksum,
  fileCount: p.files?.length ?? 0, error: p.error, by: p.by, contents: (p.options as { contents?: string }).contents ?? 'ALL', gang: Boolean((p.options as { gang?: unknown }).gang),
  createdAt: p.createdAt, finishedAt: p.finishedAt, here: p.status === 'READY' && packageIsHere(String(p._id)),
})

const withoutPlans = ({ plans: _, ...report }: Preflight & { plans: RegionPlan[] }) => report

async function itemOf(id: string): Promise<IOrderItem> {
  const item = Types.ObjectId.isValid(id) ? ((await OrderItem.findById(id).lean()) as IOrderItem | null) : null
  if (!item?.designSnapshot) throw notFound('The design of this order was not found.')
  return item
}

adminPrintRouter.get(
  '/orders/:orderId',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const order = Types.ObjectId.isValid(req.params.orderId) ? await Order.findById(req.params.orderId).select('orderNumber').lean() : null
    if (!order) throw notFound('Order not found.')
    const items = (await OrderItem.find({ orderId: order._id }).sort({ _id: 1 }).lean()) as IOrderItem[]
    const out = []
    for (const [index, item] of items.entries()) {
      if (!item.designSnapshot) continue
      const report = await inTurn(() => check(item))
      out.push({
        id: String(item._id), index, folder: itemFolder(item, index), name: item.snapshot.productName, nameHy: item.snapshot.productNameHy, color: item.snapshot.color, colorHy: item.snapshot.colorHy,
        colorHex: item.snapshot.colorHex, size: item.snapshot.size, quantity: item.quantity, enhanced: (item.production?.enhanced ?? []).map(({ storageKey: _, ...e }) => e), report: withoutPlans(report),
      })
    }
    const packages = await ProductionPackage.find({ orderId: order._id }).select('-files').sort({ version: -1 }).limit(20).lean()
    res.set('Cache-Control', 'no-store')
    res.json({ orderNumber: order.orderNumber, items: out, packages: packages.map((p) => packageView(p as IProductionPackage)) })
  }),
)

const packageSchema = z.object({
  contents: z.enum(['ALL', 'PNG', 'PDF', 'SVG']).default('ALL'),
  tiff: z.boolean().default(false),
  gang: z
    .object({
      filmMm: z.number().min(100).max(2000),
      maxLengthMm: z.number().min(100).max(20_000),
      gapMm: z.number().min(0).max(100),
      marginMm: z.number().min(0).max(100),
      rotate: z.boolean(),
    })
    .refine((g) => g.filmMm > 2 * g.marginMm && g.maxLengthMm > 2 * g.marginMm, { message: 'The margins leave no room on the film.' })
    .optional(),
})

adminPrintRouter.post(
  '/orders/:orderId/packages',
  requirePermission('production:read'),
  validateBody(packageSchema),
  ah(async (req, res) => {
    const order = Types.ObjectId.isValid(req.params.orderId) ? await Order.findById(req.params.orderId).select('orderNumber').lean() : null
    if (!order) throw notFound('Order not found.')
    const active = await ProductionPackage.findOne({ orderId: order._id, status: { $in: LIVE } }).lean()
    // Pressing twice does not make two.
    if (active) return void res.status(202).json({ package: packageView(active as IProductionPackage) })

    for (let tries = 0; ; tries++) {
      const last = await ProductionPackage.findOne({ orderId: order._id }).sort({ version: -1 }).select('version').lean()
      try {
        const made = await ProductionPackage.create({ orderId: order._id, orderNumber: order.orderNumber, version: (last?.version ?? 0) + 1, options: req.body, by: req.auth!.email })
        const job = made.toObject() as IProductionPackage
        queuePackage(job)
        return void res.status(202).json({ package: packageView(job) })
      } catch (err) {
        if ((err as { code?: number }).code !== 11000 || tries > 3) throw err
      }
    }
  }),
)

async function packageOf(id: string): Promise<IProductionPackage> {
  const found = Types.ObjectId.isValid(id) ? await ProductionPackage.findById(id).lean() : null
  if (!found) throw notFound('Package not found.')
  return found as IProductionPackage
}

adminPrintRouter.get(
  '/packages/:id',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const found = await packageOf(req.params.id)
    res.set('Cache-Control', 'no-store')
    res.json({ package: { ...packageView(found), files: found.files ?? [] } })
  }),
)

adminPrintRouter.post(
  '/packages/:id/cancel',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const found = await packageOf(req.params.id)
    if ((LIVE as readonly string[]).includes(found.status)) cancelPackage(String(found._id))
    res.json({ ok: true })
  }),
)

adminPrintRouter.get(
  '/packages/:id/download',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const found = await packageOf(req.params.id)
    if (found.status !== 'READY') throw badRequest('This package is not ready.')
    if (!packageIsHere(String(found._id))) throw new AppError(410, 'PACKAGE_GONE', 'This package is no longer on the server. Make it again.')
    res.download(packageFile(String(found._id)), found.fileName!, { headers: { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store' } })
  }),
)

/** Finding where every piece lies means reading the pictures, and the screen asks for each part by
 *  itself. An ordered design never changes, so the last few answers are kept. */
const checked = new Map<string, Promise<Awaited<ReturnType<typeof preflight>>>>()
function check(item: IOrderItem) {
  const key = String(item._id) + JSON.stringify(item.production ?? null)
  let report = checked.get(key)
  if (!report) {
    report = preflight(item)
    report.catch(() => checked.delete(key))
    checked.set(key, report)
    if (checked.size > 8) checked.delete(checked.keys().next().value!)
  }
  return report
}

async function regionOf(req: { params: Record<string, string> }) {
  const item = await itemOf(req.params.itemId)
  const report = await check(item)
  const plan = report.plans.find((p) => p.id === req.params.regionId)
  const region = report.regions.find((r) => r.id === req.params.regionId)
  if (!plan || !region) throw notFound('This part has no artwork.')
  return { item, report, plan, region }
}

adminPrintRouter.get(
  '/items/:itemId/regions/:regionId/thumb',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const png = await inTurn(async () => thumbnail((await regionOf(req)).plan))
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300' }).send(png)
  }),
)

/** The garment as the customer saw it, for the 3D view. */
adminPrintRouter.get(
  '/items/:itemId/picture',
  requirePermission('production:read'),
  validateQuery(z.object({ side: z.enum(['FRONT', 'BACK']) })),
  ah(async (req, res) => {
    const { side } = query<{ side: 'FRONT' | 'BACK' }>(req)
    const item = await itemOf(req.params.itemId)
    const picture = await inTurn(() => pictureOf(withEnhanced(item.designSnapshot!, item.production), side, 1200))
    if (!picture) throw notFound('This garment has no measured photograph.')
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=300' }).send(picture)
  }),
)

adminPrintRouter.get(
  '/items/:itemId/garment',
  requirePermission('production:read'),
  ah(async (req, res) => {
    const areas = (await itemOf(req.params.itemId)).designSnapshot!.printAreas
    res.json({ FRONT: areas.FRONT?.garmentUrl, BACK: areas.BACK?.garmentUrl })
  }),
)

const fileSchema = z.object({ format: z.enum(['PNG', 'PDF', 'SVG', 'TIFF']) })
const MIME = { PNG: 'image/png', PDF: 'application/pdf', SVG: 'image/svg+xml', TIFF: 'image/tiff' }

/** One print file by itself, the same one the package holds. */
adminPrintRouter.get(
  '/items/:itemId/regions/:regionId/file',
  requirePermission('production:read'),
  validateQuery(fileSchema),
  ah(async (req, res) => {
    const { format } = query<z.infer<typeof fileSchema>>(req)
    const file = path.join(tmpdir(), 'hagnem-region-' + randomUUID())
    try {
      const name = await inTurn(async () => {
        const { item, report, plan, region } = await regionOf(req)
        if (format === 'SVG' && plan.content === 'raster') throw badRequest('This print is a picture, so there is no vector file of it.')
        await writeRegion(plan, format, file, { ppi: report.profile.ppi, mirrored: report.profile.mirrored })
        const order = await Order.findById(item.orderId).select('orderNumber').lean()
        const before = await OrderItem.countDocuments({ orderId: item.orderId, _id: { $lt: item._id } })
        const raster = format === 'PNG' || format === 'TIFF'
        const named = format === 'SVG' && plan.content === 'mixed' ? { ...region, name: region.name + '-WITH-PICTURES' } : region
        return regionFileName(order?.orderNumber ?? 'ORDER', before, item.snapshot.size, named, raster ? region.outputPpi : null, format.toLowerCase())
      })
      await new Promise<void>((resolve, reject) =>
        res.download(file, name, { headers: { 'Content-Type': MIME[format], 'Cache-Control': 'no-store' } }, (err) => (err && !res.headersSent ? reject(err) : resolve())),
      )
    } finally {
      await rm(file, { force: true })
    }
  }),
)

/** A person has looked at everything that was found and says it may be printed. */
adminPrintRouter.post(
  '/items/:itemId/approve',
  requirePermission('production:write'),
  validateBody(z.object({ approved: z.boolean() })),
  ah(async (req, res) => {
    const item = await itemOf(req.params.itemId)
    if (req.body.approved) {
      const report = await inTurn(() => preflight(item))
      if (report.found === 'RED') throw badRequest('There are errors. They must be fixed before printing.')
      const findings = [...report.findings, ...report.regions.flatMap((r) => r.findings)].filter((f) => f.severity !== 'INFO').map(findingKey)
      await OrderItem.updateOne({ _id: item._id }, { $set: { 'production.approval': { at: new Date(), by: req.auth!.email, findings } } })
    } else await OrderItem.updateOne({ _id: item._id }, { $unset: { 'production.approval': 1 } })
    await recordCheck(item._id)
    res.json({ ok: true })
  }),
)

/** Beyond this the copy is larger than one printed side may use. */
const ENHANCED_PIXELS = 17_000_000

/**
 * Makes a larger copy of a picture by calculation. It smooths the steps between pixels and adds no
 * detail; the quality level therefore stays that of the original. The original is never changed.
 */
adminPrintRouter.post(
  '/items/:itemId/enhance',
  requirePermission('production:write'),
  validateBody(z.object({ assetId: z.string().regex(/^[a-f0-9]{24}$/i), factor: z.union([z.literal(2), z.literal(4)]) })),
  ah(async (req, res) => {
    const { assetId, factor } = req.body as { assetId: string; factor: 2 | 4 }
    const item = await itemOf(req.params.itemId)
    const asset = item.designSnapshot!.assets.find((a) => String(a.assetId) === assetId)
    if (!asset || asset.kind === 'VECTOR') throw notFound('Picture not found.')
    const [width, height] = [asset.width * factor, asset.height * factor]
    if (width * height > ENHANCED_PIXELS) throw badRequest('The picture is already large enough for this.')
    const made = await inTurn(async () => {
      const image = sharp(await storage().get(asset.storageKey)).resize(width, height, { fit: 'fill', kernel: 'lanczos3' }).toColourspace('srgb')
      const png = asset.hasTransparency !== false && asset.mime !== 'image/jpeg'
      const mime = png ? 'image/png' : 'image/jpeg'
      const key = 'production/enhanced/' + String(item._id) + '-' + assetId + '-' + factor + 'x-' + Date.now() + (png ? '.png' : '.jpg')
      await storage().put(key, await (png ? image.png() : image.jpeg({ quality: 95, chromaSubsampling: '4:4:4', optimiseCoding: false })).toBuffer(), { contentType: mime, visibility: 'private' })
      return { storageKey: key, mime }
    })
    const kept = (item.production?.enhanced ?? []).filter((e) => !(e.assetId === assetId && e.factor === factor)).map((e) => (e.assetId === assetId ? { ...e, use: false } : e))
    await OrderItem.updateOne({ _id: item._id }, { $set: { 'production.enhanced': [...kept, { assetId, ...made, width, height, factor, method: 'RESAMPLED', use: true, at: new Date(), by: req.auth!.email }] } })
    res.json({ ok: true })
  }),
)

/** Prints the original again, or the larger copy again. Neither is deleted. */
adminPrintRouter.patch(
  '/items/:itemId/enhance',
  requirePermission('production:write'),
  validateBody(z.object({ assetId: z.string().regex(/^[a-f0-9]{24}$/i), factor: z.number().nullable() })),
  ah(async (req, res) => {
    const item = await itemOf(req.params.itemId)
    const next = (item.production?.enhanced ?? []).map((e) => (e.assetId === req.body.assetId ? { ...e, use: e.factor === req.body.factor } : e))
    await OrderItem.updateOne({ _id: item._id }, { $set: { 'production.enhanced': next } })
    res.json({ ok: true })
  }),
)

/** Before and after: the picture as it was sent and the larger copy, the same piece of both. */
adminPrintRouter.get(
  '/items/:itemId/enhance/:assetId',
  requirePermission('production:read'),
  validateQuery(z.object({ which: z.enum(['before', 'after']) })),
  ah(async (req, res) => {
    const { which } = query<{ which: 'before' | 'after' }>(req)
    const item = await itemOf(req.params.itemId)
    const asset = item.designSnapshot!.assets.find((a) => String(a.assetId) === req.params.assetId)
    const copy = (item.production?.enhanced ?? []).filter((e) => e.assetId === req.params.assetId).sort((a, b) => Number(b.use) - Number(a.use))[0]
    if (!asset || !copy) throw notFound('Picture not found.')
    const from = which === 'before' ? asset : copy
    const side = Math.max(1, Math.round(Math.min(from.width, from.height) / 4))
    const png = await inTurn(async () =>
      sharp(await storage().get(from.storageKey))
        .extract({ left: Math.round((from.width - side) / 2), top: Math.round((from.height - side) / 2), width: side, height: side })
        .resize(480, 480, { kernel: 'nearest' })
        .png()
        .toBuffer(),
    )
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'no-store' }).send(png)
  }),
)
