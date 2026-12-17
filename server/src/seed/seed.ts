import mongoose from 'mongoose'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { env } from '../config/env.js'
import { createLogger } from '../lib/logger.js'
import { storage } from '../lib/storage/index.js'
import { AdminUser, ALL_PERMISSIONS, MANAGER_PERMISSIONS } from '../models/AdminUser.js'
import { Category } from '../models/Category.js'
import { Font } from '../models/Font.js'
import { Inventory } from '../models/Inventory.js'
import { Product } from '../models/Product.js'
import { ProductVariant } from '../models/ProductVariant.js'
import { Setting, SETTING_KEYS } from '../models/Setting.js'
import { User, hashPassword } from '../models/User.js'
import { DEFAULT_DELIVERY, DEFAULT_PAYMENTS, DEFAULT_PRINT_PRICING, DEFAULT_STORE } from '../modules/settings/settings.service.js'
import { COLORS, CATEGORIES, PRINT_AREAS, PRODUCTS, SIZES_FOR, SIZE_MODIFIER } from './catalog.js'
import { renderGarment, type GarmentKind, type View } from './garments.js'
import { OUTERWEAR, OUTERWEAR_CATEGORIES } from './outerwear.js'
import { seedOuterwear } from './seedOuterwear.js'
import { creditsFor, publishPhotos, type PublishedPhoto } from './seedPhotos.js'

const log = createLogger('seed')

/** Writes one garment mockup to storage and returns its public URL. */
async function writeMockup(kind: GarmentKind, view: View, colorKey: string, colorHex: string): Promise<string> {
  const svg = renderGarment({ kind, view, colorHex })
  const key = 'mockups/' + kind + '-' + colorKey.toLowerCase() + '-' + view.toLowerCase() + '.svg'
  await storage().put(key, Buffer.from(svg, 'utf8'), {
    contentType: 'image/svg+xml',
    visibility: 'public',
    cacheControl: 'public, max-age=604800',
  })
  return storage().url(key, 'public')
}

const FONTS = [
  {
    family: 'Noto Sans Armenian',
    displayName: 'Noto Sans Armenian',
    fileUrl: '/fonts/NotoSansArmenian-Regular.ttf',
    serverFile: 'NotoSansArmenian-Regular.ttf',
    supportedLanguages: ['HY', 'EN'],
    weights: ['400', '500', '700', '900'],
    category: 'sans' as const,
    sortOrder: 1,
  },
  {
    family: 'Noto Sans Armenian Black',
    displayName: 'Noto Sans Armenian / Black',
    fileUrl: '/fonts/NotoSansArmenian-Black.ttf',
    serverFile: 'NotoSansArmenian-Black.ttf',
    supportedLanguages: ['HY', 'EN'],
    weights: ['900'],
    category: 'display' as const,
    sortOrder: 2,
  },
  {
    family: 'Noto Serif Armenian',
    displayName: 'Noto Serif Armenian',
    fileUrl: '/fonts/NotoSerifArmenian-Regular.ttf',
    serverFile: 'NotoSerifArmenian-Regular.ttf',
    supportedLanguages: ['HY', 'EN'],
    weights: ['400', '700'],
    category: 'serif' as const,
    sortOrder: 3,
  },
  {
    // Latin only. Declared honestly so the editor can warn before Armenian text is set in it.
    family: 'Anton',
    displayName: 'Anton / Display',
    fileUrl: '/fonts/Anton-Regular.ttf',
    serverFile: 'Anton-Regular.ttf',
    supportedLanguages: ['EN'],
    weights: ['400'],
    category: 'display' as const,
    sortOrder: 4,
  },
]

async function seed(): Promise<void> {
  await connectDatabase()
  log.info('seeding ' + mongoose.connection.name)

  await Promise.all([
    User.deleteMany({}),
    AdminUser.deleteMany({}),
    Category.deleteMany({}),
    Product.deleteMany({}),
    ProductVariant.deleteMany({}),
    Inventory.deleteMany({}),
    Font.deleteMany({}),
    Setting.deleteMany({}),
  ])

  /* ------------------------------------ Users ----------------------------------- */

  if (!env.SEED_ADMIN_PASSWORD) {
    throw new Error('SEED_ADMIN_PASSWORD must be set to seed a production database.')
  }
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD)
  const admin = await User.create({
    email: env.SEED_ADMIN_EMAIL,
    passwordHash,
    firstName: 'Darknight',
    lastName: 'Admin',
    role: 'ADMIN',
    phone: '+37477000000',
  })
  await AdminUser.create({ userId: admin._id, permissions: ALL_PERMISSIONS })

  // Demo staff and customer accounts are for local development only.
  if (!env.isProd) {
    const manager = await User.create({
      email: 'manager@darknight.am',
      passwordHash,
      firstName: 'Studio',
      lastName: 'Manager',
      role: 'MANAGER',
      phone: '+37477000001',
    })
    await AdminUser.create({ userId: manager._id, permissions: MANAGER_PERMISSIONS })

    await User.create({
      email: 'customer@darknight.am',
      passwordHash,
      firstName: 'Ani',
      lastName: 'Grigoryan',
      role: 'CUSTOMER',
      phone: '+37493123456',
    })
  }

  /* ---------------------------------- Settings ---------------------------------- */

  await Setting.insertMany([
    { key: SETTING_KEYS.DELIVERY, value: DEFAULT_DELIVERY, description: 'Delivery methods and pricing' },
    { key: SETTING_KEYS.PRINT_PRICING, value: DEFAULT_PRINT_PRICING, description: 'Print surcharges and quantity tiers' },
    { key: SETTING_KEYS.PAYMENTS, value: DEFAULT_PAYMENTS, description: 'Enabled payment providers' },
    { key: SETTING_KEYS.STORE, value: DEFAULT_STORE, description: 'Store identity and contact details' },
  ])

  await Font.insertMany(FONTS)
  log.info('created ' + FONTS.length + ' fonts, ' + (env.isProd ? 1 : 3) + ' users, 4 settings groups')

  /* --------------------------------- Categories --------------------------------- */

  const categories = await Category.insertMany(
    [...CATEGORIES, ...OUTERWEAR_CATEGORIES].map((c) => ({ ...c, active: true })),
  )
  const categoryMap = new Map(categories.map((c) => [c.slug, c._id]))

  /* ---------------------------------- Products ---------------------------------- */

  // Mockups are generated once per garment/colour pair and reused across products.
  const mockupCache = new Map<string, { FRONT: string; BACK: string }>()
  const mockupFor = async (kind: GarmentKind, colorKey: string) => {
    const cacheKey = kind + ':' + colorKey
    const hit = mockupCache.get(cacheKey)
    if (hit) return hit
    const hex = COLORS[colorKey].colorHex
    const value = {
      FRONT: await writeMockup(kind, 'FRONT', colorKey, hex),
      BACK: await writeMockup(kind, 'BACK', colorKey, hex),
    }
    mockupCache.set(cacheKey, value)
    return value
  }

  // Photography for the printable range. The flat mockups stay: the studio needs them,
  // because the print areas are calibrated against that exact geometry. Photographs are
  // what the catalogue shows; mockups are what the design surface is built on.
  const photos = await publishPhotos()

  let variantCount = 0

  for (const [index, seedProduct] of PRODUCTS.entries()) {
    const areas = PRINT_AREAS[seedProduct.kind]
    const primaryColor = seedProduct.colors[0]
    const primaryMockup = await mockupFor(seedProduct.kind, primaryColor)

    const productPhotos: PublishedPhoto[] = seedProduct.colors.flatMap((colorKey) =>
      photos.forColourway(seedProduct.kind, colorKey),
    )
    const primaryPhotos = photos.forColourway(seedProduct.kind, primaryColor)

    const product = await Product.create({
      name: seedProduct.name,
      nameHy: seedProduct.nameHy,
      slug: seedProduct.slug,
      description: seedProduct.description,
      descriptionHy: seedProduct.descriptionHy,
      categoryId: categoryMap.get(seedProduct.category),
      type: seedProduct.type,
      basePrice: seedProduct.basePrice,
      compareAtPrice: seedProduct.compareAtPrice,
      images: [
        ...primaryPhotos.map((photo, i) => ({
          url: photo.url,
          alt: photo.alt || seedProduct.name,
          primary: i === 0,
          sortOrder: i,
        })),
        { url: primaryMockup.FRONT, alt: seedProduct.name + ' front', primary: primaryPhotos.length === 0, sortOrder: primaryPhotos.length },
        { url: primaryMockup.BACK, alt: seedProduct.name + ' back', sortOrder: primaryPhotos.length + 1 },
      ],
      mediaStyle: primaryPhotos.length > 0 ? 'LIFESTYLE' : 'MOCKUP',
      photoCredits: creditsFor(productPhotos),
      badges: seedProduct.badges,
      materials: seedProduct.materials,
      materialsHy: seedProduct.materialsHy,
      care: 'Wash inside out at 30 degrees. Do not tumble dry. Do not iron the print.',
      customization: {
        enabled: true,
        sides: ['FRONT', 'BACK'],
        dpi: 300,
        printAreas: { FRONT: areas.FRONT, BACK: areas.BACK },
        pricingRules: {
          frontPrint: seedProduct.type === 'HOODIE' ? 2500 : 2000,
          backPrint: seedProduct.type === 'HOODIE' ? 3000 : 2500,
          premiumPrint: 1500,
          minimumDpi: 150,
        },
      },
      featured: seedProduct.featured ?? false,
      bestseller: seedProduct.bestseller ?? false,
      active: true,
      sortOrder: index,
    })

    for (const [colorIndex, colorKey] of seedProduct.colors.entries()) {
      const color = COLORS[colorKey]
      const mockups = await mockupFor(seedProduct.kind, colorKey)

      for (const size of SIZES_FOR(seedProduct.type)) {
        const variant = await ProductVariant.create({
          productId: product._id,
          color: color.color,
          colorHy: color.colorHy,
          colorHex: color.colorHex,
          size,
          sku: [seedProduct.slug.slice(0, 12).toUpperCase().replace(/-/g, ''), colorKey.slice(0, 3), size].join('-'),
          price: seedProduct.basePrice,
          priceModifier: SIZE_MODIFIER[size] ?? 0,
          mockups,
          // Photography for this exact colourway, so changing colour changes the
          // photograph rather than tinting one.
          images: photos.forColourway(seedProduct.kind, colorKey).map((photo) => photo.url),
          active: true,
          sortOrder: colorIndex,
        })

        // Realistic, uneven starting stock so low-stock reporting has something to show.
        const stock = size === 'XS' || size === 'XXL' ? 3 + (colorIndex % 3) : 8 + ((colorIndex * 5 + size.length) % 14)
        await Inventory.create({
          variantId: variant._id,
          productId: product._id,
          stock,
          reserved: 0,
          lowStockThreshold: 5,
        })
        variantCount++
      }
    }

    log.info('created ' + product.name)
  }

  /* --------------------------- Outerwear and knitwear --------------------------- */

  const outerwearVariants = await seedOuterwear(categoryMap)

  log.info(
    'seed complete: ' + (PRODUCTS.length + OUTERWEAR.length) + ' products, ' +
      (variantCount + outerwearVariants) + ' variants, ' + mockupCache.size * 2 + ' mockups',
  )
  log.info('admin login: ' + env.SEED_ADMIN_EMAIL + (env.isProd ? '' : ' / ' + env.SEED_ADMIN_PASSWORD))

  await disconnectDatabase()
}

seed().catch(async (err) => {
  log.error('seed failed', err)
  await disconnectDatabase().catch(() => undefined)
  process.exit(1)
})
