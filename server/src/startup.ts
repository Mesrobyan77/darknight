import { createHash } from 'node:crypto'
import { BRAND } from './config/brand.js'
import type { Types } from 'mongoose'
import { env } from './config/env.js'
import { createLogger } from './lib/logger.js'
import { escapeRegex } from './lib/regex.js'
import { ALL_PERMISSIONS, AdminUser } from './models/AdminUser.js'
import { Category } from './models/Category.js'
import { Inventory } from './models/Inventory.js'
import { Product } from './models/Product.js'
import { ProductVariant } from './models/ProductVariant.js'
import { SETTING_KEYS, Setting } from './models/Setting.js'
import { User, hashPassword, verifyPassword } from './models/index.js'
import { CONTENT_KEY } from './modules/content/content.routes.js'
import { DEFAULT_CONTENT, type SiteContent } from './modules/content/content.defaults.js'
import { setSetting } from './modules/settings/settings.service.js'
import { BASES, NEW_GARMENTS, type NewGarment, type PublishedBase, basePhotos, publishBase } from './seed/bases.js'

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

/**
 * The test accounts of the seed have their password printed in the public repository. On a live
 * shop any that still use it are switched off; the last way into the admin is never closed.
 */
export async function closePublicAccounts(): Promise<number> {
  const accounts = await User.find({ email: /@darknight\.am$/, isActive: true }).select('+passwordHash role email')
  let closed = 0
  for (const user of accounts) {
    if (!(await verifyPassword(PUBLIC_PASSWORD, user.passwordHash))) continue
    if (user.role === 'ADMIN') {
      const others = await User.find({ role: 'ADMIN', isActive: true, _id: { $ne: user._id } }).select('+passwordHash')
      const safe = await Promise.all(others.map((other) => verifyPassword(PUBLIC_PASSWORD, other.passwordHash)))
      if (!safe.includes(false)) {
        log.error('THE ADMINISTRATOR STILL HAS THE PUBLIC PASSWORD. Set ADMIN_PASSWORD now.')
        continue
      }
    }
    await User.updateOne({ _id: user._id }, { $set: { isActive: false, sessions: [] } })
    log.warn('switched off a test account that had the public password: ' + user.role)
    closed++
  }
  return closed
}

const STUDIO_KEY = 'studio-bases-version'

/**
 * Brings an existing shop up to date when the studio photographs or print areas shipped with
 * the code change: photographs are refreshed at the same addresses, and only the studio fields
 * of the products built on them are set. Nothing is deleted and nothing else is touched.
 */
export async function syncStudioBases(): Promise<number> {
  const photos = await basePhotos()
  const colourways = [
    ...Object.values(BASES).flatMap((colours) => Object.values(colours ?? {})),
    ...NEW_GARMENTS.flatMap((g) => g.colours.map((c) => c.spots)),
  ]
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

const GARMENTS_KEY = 'new-garments'
const COLOURS_KEY = 'new-garment-colours'

/** All sizes of one colour, with no stock: only the owner knows what is on the shelf. */
async function addColour(slug: string, product: { _id: Types.ObjectId; basePrice: number }, colour: NewGarment['colours'][number], base: PublishedBase, sortOrder: number) {
  for (const size of ['S', 'M', 'L', 'XL'] as const) {
    const variant = await ProductVariant.create({
      productId: product._id,
      color: colour.color,
      colorHy: colour.colorHy,
      colorHex: colour.colorHex,
      size,
      sku: [slug, colour.color, size].join('-'),
      price: product.basePrice,
      mockups: base.mockups,
      placements: base.placements,
      sortOrder,
    })
    await Inventory.create({ variantId: variant._id, productId: product._id, stock: 0 })
  }
}

/** Colours photographed after their garment had already entered the shop join it, once each. */
export async function addGarmentColours(): Promise<number> {
  const done = ((await Setting.findOne({ key: COLOURS_KEY }).lean())?.value as string[] | undefined) ?? []
  let added = 0
  for (const garment of NEW_GARMENTS) {
    const product = await Product.findOne({ slug: garment.slug }).lean()
    if (!product) continue
    for (const [i, colour] of garment.colours.entries()) {
      const name = garment.slug + '/' + colour.color
      if (done.includes(name)) continue
      if (!(await ProductVariant.exists({ productId: product._id, color: colour.color }))) {
        await addColour(garment.slug, product, colour, await publishBase(colour.spots), i)
        added++
      }
      done.push(name)
      await Setting.updateOne({ key: COLOURS_KEY }, { $set: { value: done } }, { upsert: true })
    }
  }
  if (added) log.info(added + ' new colours wait in the admin for their stock')
  return added
}

/**
 * Puts the garments shipped with the code into an existing shop, once each: one the owner deletes
 * does not come back. They stay hidden and at zero stock until the owner says what there is, and
 * take their price from the cheapest printable product of the same kind. Nothing else is touched.
 */
export async function addGarments(): Promise<number> {
  const done = ((await Setting.findOne({ key: GARMENTS_KEY }).lean())?.value as string[] | undefined) ?? []
  let added = 0
  for (const garment of NEW_GARMENTS) {
    if (done.includes(garment.slug)) continue
    const category = await Category.findOne({ slug: garment.category }).lean()
    const like = await Product.findOne({ type: garment.type, 'customization.enabled': true }).sort({ basePrice: 1 }).lean()
    if (!category || !like) continue
    if (!(await Product.exists({ slug: garment.slug }))) {
      const bases = await Promise.all(garment.colours.map((c) => publishBase(c.spots)))
      const product = await Product.create({
        name: garment.name,
        nameHy: garment.nameHy,
        slug: garment.slug,
        categoryId: category._id,
        type: garment.type,
        audience: 'UNISEX',
        basePrice: like.basePrice,
        images: (['FRONT', 'BACK'] as const).map((side, i) => ({ url: bases[0].mockups[side]!, alt: garment.name, primary: i === 0, sortOrder: i })),
        mediaStyle: 'MOCKUP',
        customization: { enabled: true, sides: ['FRONT', 'BACK'], dpi: 300, printAreas: bases[0].areas, pricingRules: like.customization.pricingRules },
        active: false,
      })
      for (const [i, colour] of garment.colours.entries()) await addColour(garment.slug, product, colour, bases[i], i)
      added++
    }
    done.push(garment.slug)
    await Setting.updateOne({ key: GARMENTS_KEY }, { $set: { value: done } }, { upsert: true })
  }
  if (added) log.info(added + ' new garments wait hidden in the admin for their stock')
  return added
}

const PICTURES_KEY = 'pictures-december-2026'
const OLD_PICTURE = /\/uploads\/photos\/(base-(tee-white|oversized-rose|hoodie-mocha)-front|editorial-\w+)\.jpg$/

/** Texts and arrangement stay as saved; only the pictures the site first shipped with give way to the new ones. */
export function renewPictures(saved: Partial<SiteContent>): Partial<SiteContent> {
  const old = (image?: string) => OLD_PICTURE.test(image ?? '')
  const next = { ...saved }
  if (saved.tiles?.length && saved.tiles.every((t) => old(t.image))) next.tiles = DEFAULT_CONTENT.tiles
  if (saved.hero?.length && saved.hero.every((h) => old(h.image))) next.hero = DEFAULT_CONTENT.hero
  if (saved.cta && old(saved.cta.image)) next.cta = { ...saved.cta, image: DEFAULT_CONTENT.cta.image }
  if (saved.story) {
    const fresh = DEFAULT_CONTENT.story.chapters
    next.story = { ...saved.story, chapters: saved.story.chapters.map((c, i) => (old(c.image) ? { ...c, image: fresh[i % fresh.length].image } : c)) }
  }
  return next
}

export async function replacePictures(): Promise<void> {
  if (await Setting.exists({ key: PICTURES_KEY })) return
  const content = await Setting.findOne({ key: CONTENT_KEY }).lean()
  if (content) await setSetting(CONTENT_KEY, renewPictures(content.value as Partial<SiteContent>))
  await Setting.updateOne({ key: PICTURES_KEY }, { $set: { value: true } }, { upsert: true })
}

const LINKED_KEY = 'collections-and-washing'

/** Once: a menu and a list of pages saved before these two existed get them; what the owner removes later stays removed. */
export function linkNewPages(saved: Partial<SiteContent>): Partial<SiteContent> {
  const next = { ...saved }
  const collections = DEFAULT_CONTENT.menu.find((m) => m.link === '/collections')!
  const washing = DEFAULT_CONTENT.pages.find((p) => p.slug === 'washing')!
  if (saved.menu && saved.menu.length < 10 && !saved.menu.some((m) => m.link === collections.link)) next.menu = [...saved.menu.slice(0, 1), collections, ...saved.menu.slice(1)]
  if (saved.pages && saved.pages.length < 20 && !saved.pages.some((p) => p.slug === washing.slug)) next.pages = [...saved.pages, washing]
  return next
}

export async function addNewPages(): Promise<void> {
  if (await Setting.exists({ key: LINKED_KEY })) return
  const content = await Setting.findOne({ key: CONTENT_KEY }).lean()
  if (content) await setSetting(CONTENT_KEY, linkNewPages(content.value as Partial<SiteContent>))
  await Setting.updateOne({ key: LINKED_KEY }, { $set: { value: true } }, { upsert: true })
}

const RETURNS_KEY = 'returns-page'

/** Once: pages saved before get the empty page for the return terms, switched off, for the owner to write. */
export async function addReturnsPage(): Promise<void> {
  if (await Setting.exists({ key: RETURNS_KEY })) return
  const content = await Setting.findOne({ key: CONTENT_KEY }).lean()
  const saved = content?.value as Partial<SiteContent> | undefined
  const returns = DEFAULT_CONTENT.pages.find((p) => p.slug === 'returns')!
  if (saved?.pages && saved.pages.length < 20 && !saved.pages.some((p) => p.slug === returns.slug)) {
    await setSetting(CONTENT_KEY, { ...saved, pages: [...saved.pages, returns] })
  }
  await Setting.updateOne({ key: RETURNS_KEY }, { $set: { value: true } }, { upsert: true })
}

const RENAMED_KEY = 'renamed-from-darknight'
/** The old name as a word, also with an Armenian ending ("Darknight-ը"), but not inside an address. */
const OLD_NAME = /(?<![\w@/.-])darknight(?:\.am)?(?!-?\w|\.\w|@|\/)/gi
const newName = (text: string) => text.replace(OLD_NAME, (old) => (old === old.toUpperCase() ? BRAND : BRAND[0] + BRAND.slice(1).toLowerCase()))

/** Only what people read (`hy`, `en`) is changed: links and picture addresses stay as they are. */
export function renameTexts(value: unknown, key = ''): unknown {
  if (typeof value === 'string') return key === 'hy' || key === 'en' ? newName(value) : value
  if (Array.isArray(value)) return value.map((item) => renameTexts(item))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renameTexts(v, k)]))
  return value
}

/** Once, after the shop was renamed: the old name leaves the texts saved in the admin. */
export async function renameShop(): Promise<void> {
  if (await Setting.exists({ key: RENAMED_KEY })) return
  const content = await Setting.findOne({ key: CONTENT_KEY }).lean()
  if (content) await setSetting(CONTENT_KEY, renameTexts(content.value))
  await Setting.updateOne({ key: SETTING_KEYS.STORE, 'value.name': /^darknight(\.am)?$/i }, { $set: { 'value.name': BRAND } })
  await User.updateMany({ firstName: /^darknight$/i, role: { $ne: 'CUSTOMER' } }, { $set: { firstName: newName('Darknight') } })
  await Setting.updateOne({ key: RENAMED_KEY }, { $set: { value: true } }, { upsert: true })
  log.info('the old shop name was replaced in the saved texts')
}
