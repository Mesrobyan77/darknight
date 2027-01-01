import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { mkdir, open, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { finished } from 'node:stream/promises'
import sharp from 'sharp'
import yazl from 'yazl'
import { BRAND } from '../config/brand.js'
import { env } from '../config/env.js'
import { inTurn } from '../lib/inTurn.js'
import { createLogger } from '../lib/logger.js'
import { storage } from '../lib/storage/index.js'
import { DesignAsset } from '../models/DesignAsset.js'
import { OrderItem, type IOrderItem } from '../models/OrderItem.js'
import { ProductionPackage, type IProductionPackage } from '../models/ProductionPackage.js'
import type { PrintStatus } from '../types/production.js'
import { orderSummary, placementGuide, preflightReport, quality, nameHy, cm, type ItemPapers } from './documents.js'
import { gangPdf, gangPng, pack, type GangOptions, type GangPiece } from './gang.js'
import { preflight, withEnhanced, type RegionReport } from './preflight.js'
import { pictureOf, type RegionPlan } from './regions.js'
import { writeRegion, type RegionFormat } from './regionFiles.js'

const log = createLogger('print-package')

export interface PackageOptions {
  /** ALL is the whole package; the others are only the print files of one kind. */
  contents: 'ALL' | 'PNG' | 'PDF' | 'SVG'
  tiff?: boolean
  gang?: GangOptions
}

/** Made files wait here to be fetched. The disk is wiped at every restart, and then they are made again. */
// One folder for each running server: at its start a server empties its own, not a neighbour's.
const HOME = path.join(tmpdir(), 'hagnem-packages-' + env.PORT)
const KEEP_MS = 60 * 60_000
export const packageFile = (id: string) => path.join(HOME, id + '.zip')

const cancelled = new Set<string>()
export const cancelPackage = (id: string) => void cancelled.add(id)
class Cancelled extends Error {}

/** Packages are made one after another: each holds the disk and, by turns, the memory. */
let line: Promise<unknown> = Promise.resolve()
export function queuePackage(job: IProductionPackage): void {
  line = line.then(() => build(job)).catch((err) => log.error('package ' + job._id + ' broke', err))
}

/** A package half made by a server that stopped is said to have failed; it can be asked for again. */
export async function releaseStuckPackages(): Promise<void> {
  await rm(HOME, { recursive: true, force: true })
  await ProductionPackage.updateMany({ status: { $in: ['QUEUED', 'BUILDING'] } }, { $set: { status: 'FAILED', error: 'The server restarted while making this package.' } })
}

const plain = (text: string) => text.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase()
export const itemFolder = (item: Pick<IOrderItem, 'snapshot'>, index: number) =>
  ['ITEM', String(index + 1).padStart(2, '0'), plain(item.snapshot.productType), plain(item.snapshot.color), item.snapshot.size].join('-')

/** Every file name says the order, the line, the size, the part of the garment and the real size of the print. */
export const regionFileName = (orderNumber: string, index: number, size: string, r: Pick<RegionReport, 'name' | 'widthMm' | 'heightMm'>, ppi: number | null, extension: string) =>
  [orderNumber, String(index + 1).padStart(2, '0'), size, r.name, Math.round(r.widthMm) + 'x' + Math.round(r.heightMm) + 'mm', ppi && ppi + 'ppi'].filter(Boolean).join('-') + '.' + extension

/** A picture may fail to arrive once; an order's file should not fail for that. */
async function fetched(key: string): Promise<Buffer> {
  try {
    return await storage().get(key)
  } catch {
    await new Promise((r) => setTimeout(r, 1500))
    return storage().get(key)
  }
}

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }

async function build(job: IProductionPackage): Promise<void> {
  const id = String(job._id)
  const options = job.options as unknown as PackageOptions
  const folder = path.join(HOME, id)
  let done = 0
  let total = 1
  const step = async (words: string) => {
    if (cancelled.has(id)) throw new Cancelled()
    await ProductionPackage.updateOne({ _id: job._id }, { $set: { progress: { done, total, step: words } } })
    done++
  }

  try {
    if (cancelled.has(id)) throw new Cancelled()
    await mkdir(folder, { recursive: true })
    await clearOld()
    await ProductionPackage.updateOne({ _id: job._id }, { $set: { status: 'BUILDING' } })

    const items = (await OrderItem.find({ orderId: job.orderId }).sort({ _id: 1 }).lean()) as IOrderItem[]
    const papers: Array<ItemPapers & { index: number }> = []
    for (const [index, item] of items.entries()) {
      if (!item.designSnapshot) continue
      await step('CHECK')
      const report = await inTurn(() => preflight(item))
      papers.push({ index, item, title: itemFolder(item, index), folder: itemFolder(item, index), snapshot: withEnhanced(item.designSnapshot, item.production), report, files: new Map() })
    }
    if (!papers.length) throw new Error('This order has nothing to print.')

    const all = options.contents === 'ALL'
    const formats: RegionFormat[] = all ? ['PNG', 'PDF', 'SVG', ...(options.tiff ? (['TIFF'] as const) : [])] : [options.contents as RegionFormat]
    total = papers.length + papers.reduce((n, p) => n + p.report.regions.length * formats.length + (all ? 2 : 0), 0) + (options.gang ? 1 : 0) + 2

    const worst = papers.some((p) => p.report.status === 'RED') ? 'RED' : papers.some((p) => p.report.status === 'YELLOW') ? 'YELLOW' : 'GREEN'
    const root = job.orderNumber
    const files: Array<{ path: string; disk: string; bytes: number; sha256: string; about?: Record<string, unknown> }> = []
    /** Puts one file into the package; its sum is taken from the disk, so nothing large stays in memory. */
    const add = async (name: string, content: Buffer | string | ((disk: string) => Promise<Record<string, unknown> | void>)) => {
      const disk = path.join(folder, String(files.length))
      const about = typeof content === 'function' ? await content(disk) : await writeFile(disk, content)
      const hash = createHash('sha256')
      for await (const chunk of createReadStream(disk)) hash.update(chunk as Buffer)
      files.push({ path: root + '/' + name, disk, bytes: (await stat(disk)).size, sha256: hash.digest('hex'), about: about ?? undefined })
      return disk
    }

    let notOnFilm: IProductionPackage['notOnFilm']
    const rasters = new Map<string, string>()
    const plans = new Map<string, { plan: RegionPlan; mirrored: boolean }>()
    const pieces: GangPiece[] = []
    const table: Array<Record<string, unknown>> = []

    for (const p of papers) {
      const { profile } = p.report
      // Nothing that still waits for a person is called ready to print.
      const word = p.report.status === 'GREEN' ? 'PRINT-READY' : 'REVIEW-REQUIRED'
      const folders: Record<RegionFormat, string> = { PNG: '01-' + word + '-PNG', PDF: '02-' + word + '-PDF', SVG: '03-VECTOR', TIFF: '01-' + word + '-TIFF' }

      for (const plan of p.report.plans) {
        const r = p.report.regions.find((q) => q.id === plan.id)!
        const ref = p.index + ':' + plan.id
        plans.set(ref, { plan, mirrored: profile.mirrored })
        pieces.push({ ref, widthMm: plan.widthMm, heightMm: plan.heightMm, copies: p.item.quantity })
        for (const format of formats) {
          await step(format)
          // A picture wrapped in an SVG is not a drawing, and is not put among the drawings.
          if (format === 'SVG' && plan.content === 'raster') continue
          const mixed = format === 'SVG' && plan.content === 'mixed' ? { name: r.name + '-WITH-PICTURES' } : {}
          const raster = format === 'PNG' || format === 'TIFF'
          const name = regionFileName(job.orderNumber, p.index, p.item.snapshot.size, { ...r, ...mixed }, raster ? r.outputPpi : null, format.toLowerCase())
          const disk = await add(p.folder + '/' + folders[format] + '/' + name, (file) =>
            inTurn(async () => {
              const made = await writeRegion(plan, format, file, { ppi: profile.ppi, mirrored: profile.mirrored })
              return {
                item: p.folder, region: r.name, format, widthMm: round(r.widthMm), heightMm: round(r.heightMm),
                ...(raster ? { widthPx: made.widthPx, heightPx: made.heightPx, outputPpi: made.ppi } : {}),
                originalPpi: r.sourcePpi ?? null, content: plan.content, transparent: true, copies: p.item.quantity, mirrored: profile.mirrored, status: p.report.status, notes: made.notes,
              }
            }),
          )
          if (format === 'PNG') rasters.set(ref, disk)
          p.files.set(plan.id, [...(p.files.get(plan.id) ?? []), name])
          table.push(files[files.length - 1].about!)
        }
      }
      if (!all) continue

      await step('ORIGINALS')
      let n = 0
      for (const asset of p.item.designSnapshot!.assets) {
        n++
        const stem = 'original-artwork-' + String(n).padStart(2, '0') + '.'
        if (asset.kind === 'VECTOR' && asset.svgMarkup) {
          await add(p.folder + '/04-ORIGINAL-ASSETS/' + stem + 'svg', asset.svgMarkup)
          continue
        }
        // Orders from before the file sent was noted in them: the picture's own record knows it.
        const key = asset.originalKey ?? (asset.checksum ? undefined : (await DesignAsset.findById(asset.assetId).select('originalKey').lean())?.originalKey) ?? asset.storageKey
        await add(p.folder + '/04-ORIGINAL-ASSETS/' + stem + (EXTENSION[asset.mime] ?? 'bin'), (disk) =>
          inTurn(async () => {
            await writeFile(disk, await fetched(key))
            return { assetId: String(asset.assetId), usedForPrint: { width: asset.width, height: asset.height }, sentFile: key !== asset.storageKey }
          }),
        )
      }
      const bigger = p.item.production?.enhanced ?? []
      for (const [i, e] of bigger.entries()) {
        await add(p.folder + '/05-ENHANCED-ASSETS/enhanced-artwork-' + String(i + 1).padStart(2, '0') + '-' + e.factor + 'x.' + EXTENSION[e.mime], (disk) => inTurn(async () => writeFile(disk, await fetched(e.storageKey))))
      }
      if (bigger.length) {
        await add(p.folder + '/05-ENHANCED-ASSETS/enhancement-report.json', json(bigger.map((e) => ({
          assetId: e.assetId, method: e.method, meaning: 'Resized by calculation (Lanczos). No detail was added and no AI was used.', factor: e.factor, width: e.width, height: e.height, usedForPrint: e.use, at: e.at,
        }))))
      }

      await step('PREVIEW')
      const views: Buffer[] = []
      for (const side of ['FRONT', 'BACK'] as const) {
        if (!p.report.plans.some((q) => q.side === side)) continue
        const picture = await inTurn(() => pictureOf(p.snapshot, side))
        if (!picture) continue
        views.push(picture)
        await add(p.folder + '/06-PREVIEW/' + side + '.jpg', picture)
      }
      if (views.length === 2) {
        await add(p.folder + '/06-PREVIEW/OVERVIEW.jpg', await sharp({ create: { width: 2000, height: 1150, channels: 3, background: '#fff' } }).composite(views.map((input, i) => ({ input, left: i * 1000, top: 0 }))).jpeg({ quality: 88 }).toBuffer())
      }

      const data = p.folder + '/07-PRODUCTION-DATA/'
      const { front, back, dpi, name } = p.item.designSnapshot!
      await add(data + 'design.json', json({ name, unit: '1/' + dpi + ' inch', front, back, frozenAt: p.item.designSnapshot!.frozenAt }))
      await add(data + 'measurements.json', json({
        size: p.item.snapshot.size, unit: 'mm', calibrated: p.report.calibrated, demonstration: profile.demonstration, profileVersion: profile.version, garment: profile.sizes[p.item.snapshot.size] ?? {},
        note: p.report.calibrated ? 'Confirmed by the shop.' : 'NOT confirmed: the size of the artwork is exact, its place on the garment is estimated from a photograph.',
      }))
      await add(data + 'print-settings.json', json({
        method: profile.method, targetPpi: profile.ppi, mirrored: profile.mirrored, whiteUnderbase: profile.whiteUnderbase, colour: 'sRGB (profile embedded in PNG and TIFF)', copies: p.item.quantity,
        maxWidthMm: profile.maxWidthMm ?? null, maxHeightMm: profile.maxHeightMm ?? null, edgeBleedMm: p.report.plans[0]?.cut?.bleedMm ?? null,
      }))
      await add(data + 'quality-report.json', json({ status: p.report.status, approved: p.report.approved ? { at: p.report.approved.at } : null, findings: p.report.findings, regions: p.report.regions }))
      if (p.report.seams.length) await add(data + 'seam-mapping.json', json(p.report.seams))
      await add(data + 'placement-guide.pdf', await inTurn(() => placementGuide(job.orderNumber, [p])))
    }

    if (options.gang) {
      await step('GANG')
      const { sheets, tooLarge } = pack(pieces, options.gang)
      notOnFilm = tooLarge.map((ref) => ({ item: Number(ref.split(':')[0]) + 1, region: plans.get(ref)!.plan.region, side: plans.get(ref)!.plan.side }))
      const named = (ref: string) => papers.find((p) => ref.startsWith(p.index + ':'))!.folder + ' ' + plans.get(ref)!.plan.name
      for (const [i, sheet] of sheets.entries()) {
        const stem = '08-GANG-SHEET/gang-sheet-' + String(i + 1).padStart(2, '0') + '-' + Math.round(sheet.widthMm) + 'x' + Math.round(sheet.lengthMm) + 'mm'
        await add(stem + '.pdf', (disk) => inTurn(() => gangPdf(sheet, plans, disk)))
        if (rasters.size === plans.size && papers.every((p) => p.report.regions.every((r) => r.outputPpi === p.report.profile.ppi))) {
          const disk = path.join(folder, 'film-' + i + '.png')
          if (await inTurn(() => gangPng(sheet, rasters, papers[0].report.profile.ppi, disk))) {
            await add(stem + '-' + papers[0].report.profile.ppi + 'ppi.png', async (to) => {
              await rename(disk, to)
            })
          }
        }
      }
      await add('08-GANG-SHEET/material-report.json', json({
        options: options.gang, doesNotFit: tooLarge.map(named),
        sheets: sheets.map((s) => ({ widthMm: s.widthMm, lengthMm: round(s.lengthMm), filmUsed: Math.round(s.used * 100) + '%', prints: s.placed.map((q) => ({ print: named(q.ref), xMm: round(q.x), yMm: round(q.y), widthMm: round(q.widthMm), heightMm: round(q.heightMm), turned: q.turned })) })),
      }))
    }

    await step('PAPERS')
    if (all) {
      await add('ORDER-SUMMARY.pdf', await inTurn(() => orderSummary(job.orderNumber, papers, job.version)))
      await add('PREFLIGHT-REPORT.pdf', await inTurn(() => preflightReport(job.orderNumber, papers)))
    }
    await add('README-AM.txt', readme(job, papers, worst, 'hy'))
    await add('README-EN.txt', readme(job, papers, worst, 'en'))
    await add('manifest.json', json({
      order: job.orderNumber, packageVersion: job.version, madeAt: new Date(), madeBy: BRAND + ' Export Engine', status: worst,
      leftAndRight: 'As the person wearing the garment has them.',
      items: papers.map((p) => ({ folder: p.folder, product: p.item.snapshot.productName, slug: p.item.snapshot.productSlug, sku: p.item.snapshot.sku, colour: p.item.snapshot.color, size: p.item.snapshot.size, quantity: p.item.quantity, status: p.report.status })),
      prints: table,
      files: files.map(({ path: name, bytes, sha256 }) => ({ path: name, bytes, sha256 })),
    }))

    await step('ZIP')
    const zip = new yazl.ZipFile()
    const out = createWriteStream(packageFile(id))
    zip.outputStream.pipe(out)
    // Pictures are compressed already; pressing them again only takes time.
    for (const f of files) zip.addFile(f.disk, f.path, { compress: !/\.(png|jpg|webp|tiff|pdf)$/.test(f.path) })
    zip.end()
    await finished(out)
    await assertZip(packageFile(id), files.length)

    const suffix = all ? (worst === 'GREEN' ? 'PRODUCTION' : 'REVIEW-REQUIRED') : options.contents + (worst === 'GREEN' ? '' : '-REVIEW-REQUIRED')
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(packageFile(id))) hash.update(chunk as Buffer)
    await ProductionPackage.updateOne({ _id: job._id }, {
      $set: {
        status: 'READY', printStatus: worst, ...(notOnFilm?.length ? { notOnFilm } : {}), fileName: job.orderNumber + '-' + suffix + '.zip', size: (await stat(packageFile(id))).size, checksum: hash.digest('hex'),
        files: files.map(({ path: name, bytes, sha256 }) => ({ path: name, bytes, sha256 })), progress: { done: total, total, step: 'DONE' }, finishedAt: new Date(),
      },
    })
    log.info('package ' + job.orderNumber + ' v' + job.version + ': ' + files.length + ' files')
  } catch (err) {
    await rm(packageFile(id), { force: true })
    const stopped = err instanceof Cancelled
    await ProductionPackage.updateOne({ _id: job._id }, { $set: { status: stopped ? 'CANCELLED' : 'FAILED', error: stopped ? undefined : (err as Error).message, finishedAt: new Date() } })
    if (!stopped) log.error('package ' + job.orderNumber + ' failed: ' + (err as Error).message)
  } finally {
    cancelled.delete(id)
    await rm(folder, { recursive: true, force: true })
  }
}

const round = (v: number) => Math.round(v * 100) / 100
const json = (value: unknown) => JSON.stringify(value, null, 2)

/** The end of the archive must be there and count every file that went in. */
async function assertZip(file: string, count: number): Promise<void> {
  const handle = await open(file)
  try {
    const { size } = await handle.stat()
    const tail = Buffer.alloc(22)
    await handle.read(tail, 0, 22, size - 22)
    if (tail.readUInt32LE(0) !== 0x06054b50 || tail.readUInt16LE(10) !== count) throw new Error('the archive came out incomplete')
  } finally {
    await handle.close()
  }
}

async function clearOld(): Promise<void> {
  for (const name of await readdir(HOME)) {
    const file = path.join(HOME, name)
    if (!name.endsWith('.zip')) continue
    const { mtimeMs } = await stat(file)
    if (Date.now() - mtimeMs > KEEP_MS) await rm(file, { force: true })
  }
}
export const packageIsHere = (id: string) => existsSync(packageFile(id))

function readme(job: IProductionPackage, papers: ItemPapers[], status: PrintStatus, language: 'hy' | 'en'): string {
  const hy = language === 'hy'
  const lines = [
    BRAND + ' · ' + job.orderNumber,
    (hy ? 'Տարբերակ ' : 'Version ') + job.version,
    '',
    hy
      ? { GREEN: 'ՎԻՃԱԿ՝ պատրաստ է տպագրության։', YELLOW: 'ՎԻՃԱԿ՝ պահանջվում է ստուգում։ Նախ կարդա PREFLIGHT-REPORT.pdf-ը։', RED: 'ՎԻՃԱԿ՝ սխալներ կան, այսպես տպել չի կարելի։ Կարդա PREFLIGHT-REPORT.pdf-ը։' }[status]
      : { GREEN: 'STATUS: ready for printing.', YELLOW: 'STATUS: review required. Read PREFLIGHT-REPORT.pdf first.', RED: 'STATUS: errors were found, do not print. Read PREFLIGHT-REPORT.pdf.' }[status],
    '',
    hy ? 'ՁԱԽ ԵՎ ԱՋ' : 'LEFT AND RIGHT',
    hy
      ? 'LEFT-SLEEVE-ը հագնողի ձախ թևն է, RIGHT-SLEEVE-ը՝ հագնողի աջ թևը։ Երբ նայում ես շապիկի դիմացին, հագնողի ձախ թևը քո աջ կողմում է։'
      : "LEFT-SLEEVE is the wearer's left sleeve, RIGHT-SLEEVE the wearer's right. Looking at the front of the shirt, the wearer's left is on your right.",
    '',
    hy ? 'ՉԱՓԵՐ' : 'SIZES',
    hy
      ? 'Ամեն ֆայլ մեկ տպվածք է և ունի իր իրական չափը։ Տպիր 100%, առանց «հարմարեցնելու»։ Ֆայլի անվան մեջ չափը միլիմետրով է (լայնք x բարձրություն)։'
      : 'Each file is one print at its real size. Print at 100%, without fitting to page. The size in a file name is in millimetres (width x height).',
    hy ? 'PNG-ի 300 PPI-ն ֆայլի խտությունն է։ Նկարի սեփական խտությունը ներքևում է և PREFLIGHT-REPORT.pdf-ում։' : 'The PPI of a PNG is that of the file. The resolution of the picture itself is given below and in PREFLIGHT-REPORT.pdf.',
    '',
  ]
  for (const p of papers) {
    lines.push(p.folder + '   ' + (hy ? 'քանակ՝ ' : 'copies: ') + p.item.quantity)
    for (const r of p.report.regions) {
      const own = r.sourcePpi === undefined ? (hy ? 'գծային' : 'vector') : (hy ? 'նկարը՝ ' : 'picture: ') + r.sourcePpi + ' PPI, ' + quality(r.sourcePpi)[language]
      lines.push('  ' + r.name + (hy ? ' (' + nameHy(r) + ')' : '') + ': ' + cm(r.widthMm) + ' x ' + cm(r.heightMm) + (hy ? ' սմ, ' : ' cm, ') + r.widthPx + ' x ' + r.heightPx + ' px, ' + own)
    }
    lines.push('')
  }
  lines.push(
    hy
      ? 'PDF-ը և SVG-ն բացվում են Adobe Illustrator-ով։ Բնիկ .ai ֆայլ այստեղ չկա։ Եթե PDF-ի մեջ միայն նկար է, այն Illustrator-ում էլ նկար է մնում։'
      : 'The PDF and SVG files open in Adobe Illustrator. There is no native .ai file here. A PDF that holds only a picture stays a picture in Illustrator.',
    hy ? 'Տեղադրման չափերը՝ 07-PRODUCTION-DATA/placement-guide.pdf։' : 'Where each print goes: 07-PRODUCTION-DATA/placement-guide.pdf.',
    '',
  )
  return '\uFEFF' + lines.join('\r\n')
}
