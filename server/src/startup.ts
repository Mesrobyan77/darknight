import { createHash } from 'node:crypto'
import { env } from './config/env.js'
import { createLogger } from './lib/logger.js'
import { escapeRegex } from './lib/regex.js'
import { ALL_PERMISSIONS, AdminUser } from './models/AdminUser.js'
import { Product } from './models/Product.js'
import { ProductVariant } from './models/ProductVariant.js'
import { Setting } from './models/Setting.js'
import { User, hashPassword, verifyPassword } from './models/index.js'
import { BASES, basePhotos, publishBase } from './seed/bases.js'

const log = createLogger('startup')

/** Printed in the public README for local development, so never acceptable on a live shop. */
const PUBLIC_PASSWORD = 'Darknight2026!'

/**
 * Lets the owner in from the hosting settings, which only they control. ADMIN_PASSWORD sets the
 * password of the administrator; with ADMIN_EMAIL it is that address, and the account is made
 * if there is none yet. Existing sessions of the account end when anything changes.
 */
export async function ensureAdminAccess(
  password = env.ADMIN_PASSWORD,
  owner = env.ADMIN_EMAIL,
): Promise<'unset' | 'refused' | 'missing' | 'same' | 'changed' | 'created'> {
  if (!password) return 'unset'
  if (password.length < 12 || password === PUBLIC_PASSWORD) {
    log.error('ADMIN_PASSWORD ignored: use at least 12 characters, and not the one from the README')
    return 'refused'
  }
  const email = (owner || env.SEED_ADMIN_EMAIL).trim().toLowerCase()
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || (user.role !== 'ADMIN' && !owner)) {
    if (!owner || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      log.error('ADMIN_PASSWORD ignored: there is no such administrator account. Check ADMIN_EMAIL.')
      return 'missing'
    }
    const created = await User.create({ email, passwordHash: await hashPassword(password), firstName: 'Admin', lastName: '-', role: 'ADMIN' })
    await AdminUser.create({ userId: created._id, permissions: ALL_PERMISSIONS })
    log.info('administrator account created from ADMIN_EMAIL')
    return 'created'
  }
  if (user.role === 'ADMIN' && user.isActive && (await verifyPassword(password, user.passwordHash))) return 'same'
  await User.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(password), role: 'ADMIN', isActive: true, sessions: [] } })
  await AdminUser.updateOne({ userId: user._id }, { $set: { permissions: ALL_PERMISSIONS } }, { upsert: true })
  log.info('administrator password set from ADMIN_PASSWORD')
  return 'changed'
}

const STUDIO_KEY = 'studio-bases-version'

/**
 * Brings an existing shop up to date when the studio photographs or print areas shipped with
 * the code change: photographs are refreshed at the same addresses, and only the studio fields
 * of the products built on them are set. Nothing is deleted and nothing else is touched.
 */
export async function syncStudioBases(): Promise<number> {
  const photos = await basePhotos()
  const colourways = Object.values(BASES).flatMap((colours) => Object.values(colours ?? {}))
  const hash = createHash('sha256').update(JSON.stringify(colourways))
  for (const photo of photos) hash.update(photo.key).update(photo.body)
  const version = hash.digest('hex')

  const current = await Setting.findOne({ key: STUDIO_KEY }).lean()
  if (current?.value === version) return 0

  let updated = 0
  let found = 0
  for (const spots of colourways) {
    if (!spots.FRONT) continue
    const base = await publishBase(spots)
    const variants = { 'mockups.FRONT': { $regex: 'photos/base-' + escapeRegex(spots.FRONT.file) + '\\.jpg(\\?|$)' } }
    const productIds = await ProductVariant.distinct('productId', variants)
    if (productIds.length === 0) continue
    found += productIds.length

    const set: Record<string, unknown> = { placements: base.placements }
    for (const [side, url] of Object.entries(base.mockups)) set['mockups.' + side] = url
    await ProductVariant.updateMany(variants, { $set: set })
    const result = await Product.updateMany(
      { _id: { $in: productIds } },
      { $set: { 'customization.printAreas': base.areas, 'customization.dpi': 300 } },
    )
    updated += result.modifiedCount
  }
  if (found === 0) {
    log.error('no studio products matched the shipped photographs; will look again at the next start')
    return 0
  }
  // Recorded last: an interrupted update is simply repeated at the next start.
  await Setting.updateOne({ key: STUDIO_KEY }, { $set: { value: version } }, { upsert: true })
  log.info('studio photos and print areas refreshed for ' + updated + ' products')
  return updated
}

let keepAwake: NodeJS.Timeout | undefined

/** The free hosting plan stops a quiet site, and the next visitor then waits most of a minute. */
export function startKeepAwake(): void {
  if (!env.RENDER_EXTERNAL_URL) return
  keepAwake = setInterval(() => {
    fetch(env.RENDER_EXTERNAL_URL + '/api/health', { signal: AbortSignal.timeout(20_000) }).catch(() => undefined)
  }, 10 * 60_000)
  keepAwake.unref()
}

export function stopKeepAwake(): void {
  clearInterval(keepAwake)
}
