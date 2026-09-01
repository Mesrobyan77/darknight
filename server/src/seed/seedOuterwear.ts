import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import type { Types } from 'mongoose'

import { createLogger } from '../lib/logger.js'
import { storage } from '../lib/storage/index.js'
import { Inventory } from '../models/Inventory.js'
import { Product } from '../models/Product.js'
import { ProductVariant } from '../models/ProductVariant.js'
import { OUTERWEAR, OUTERWEAR_COLORS, OUTERWEAR_SIZES } from './outerwear.js'

const log = createLogger('seed:outerwear')

const HERE = path.dirname(fileURLToPath(import.meta.url))
/** Resolved from the source tree so it works from both src and the compiled dist. */
const TILES = path.resolve(HERE, '../../assets/sheet')

/** Edge length the catalogue photographs are served at, comfortable on a retina card. */
const SERVED_SIZE = 1200

/** Larger sizes cost more to make; the surcharge is data, not a hardcoded UI rule. */
const SIZE_MODIFIER: Record<string, number> = { S: 0, M: 0, L: 0, XL: 1500, XXL: 3000 }

/**
 * Publishes one cut-out garment.
 *
 * The tiles are written as PNG so the slicing stays lossless, but PNG is the wrong format
 * to serve: these are photographs, and JPEG is roughly a tenth of the size at a quality
 * nobody can distinguish. The conversion happens here rather than in the slicer so the
 * source of truth on disk stays lossless.
 */
async function publishTile(tile: string, slug: string, ground: string): Promise<{ url: string; width: number; height: number }> {
  const source = path.join(TILES, tile)

  let raw: Buffer
  try {
    raw = await fs.readFile(source)
  } catch {
    throw new Error(
      'Missing garment image "' + tile + '". Run: tsx tools/sheet.ts <sheet.jpg> --cols 13 --rows 5',
    )
  }

  // The stored tile is the sheet's own resolution, so the enlargement to display size
  // happens here. Lanczos rather than the default: on a low-resolution source it holds the
  // garment's edge together instead of turning it into a soft smear.
  const encoded = await sharp(raw)
    .flatten({ background: ground })
    .resize(SERVED_SIZE, SERVED_SIZE, { fit: 'contain', background: ground, kernel: 'lanczos3' })
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toBuffer()
  const meta = await sharp(encoded).metadata()

  const key = 'catalogue/' + slug + '.jpg'
  await storage().put(key, encoded, {
    contentType: 'image/jpeg',
    visibility: 'public',
    cacheControl: 'public, max-age=604800',
  })

  return { url: storage().url(key, 'public'), width: meta.width ?? 1200, height: meta.height ?? 1200 }
}

/**
 * Seeds the outerwear and knitwear line.
 *
 * Customization is off for every product here. The print areas in this codebase are
 * calibrated against the generated flat mockups, and nothing has been measured against
 * these photographs — offering the studio would place artwork at a position no one has
 * verified, and the print shop would be the first to find out.
 */
export async function seedOuterwear(categoryMap: Map<string, Types.ObjectId>): Promise<number> {
  let variantCount = 0

  // The slicer records the exact background it painted. Reading it here rather than
  // repeating the value keeps the seeded images and the tool from drifting apart; the
  // interface puts the same colour behind them via --photo-ground.
  const manifest = JSON.parse(await fs.readFile(path.join(TILES, 'sheet.json'), 'utf8')) as { ground?: string }
  const ground = manifest.ground ?? '#f2f0eb'

  for (const [index, item] of OUTERWEAR.entries()) {
    const categoryId = categoryMap.get(item.category)
    if (!categoryId) throw new Error('Unknown category "' + item.category + '" for ' + item.slug)

    const color = OUTERWEAR_COLORS[item.colorKey]
    if (!color) throw new Error('Unknown colour "' + item.colorKey + '" for ' + item.slug)

    const image = await publishTile(item.tile, item.slug, ground)

    const product = await Product.create({
      name: item.name,
      nameHy: item.nameHy,
      slug: item.slug,
      description:
        item.name.replace(/[A-Z]+ /, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()) +
        ' in ' + color.color.toLowerCase() + '. ' + item.materials + '.',
      descriptionHy: item.materialsHy + '։ Գույնը՝ ' + color.colorHy.toLowerCase() + '։',
      categoryId,
      type: item.type,
      basePrice: item.basePrice,
      compareAtPrice: item.compareAtPrice,
      images: [{ url: image.url, alt: item.name + ' — ' + color.color, primary: true, sortOrder: 0 }],
      mediaStyle: 'STUDIO',
      badges: item.badges ?? [],
      materials: item.materials,
      materialsHy: item.materialsHy,
      care: 'Follow the garment label. Do not tumble dry.',
      customization: {
        enabled: false,
        sides: [],
        dpi: 300,
        printAreas: undefined,
        pricingRules: { frontPrint: 0, backPrint: 0, premiumPrint: 0, minimumDpi: 150 },
      },
      featured: item.featured ?? false,
      bestseller: item.bestseller ?? false,
      active: true,
      // Sorted after the printable range, which stays the front of the catalogue.
      sortOrder: 100 + index,
    })

    for (const size of OUTERWEAR_SIZES) {
      const variant = await ProductVariant.create({
        productId: product._id,
        color: color.color,
        colorHy: color.colorHy,
        colorHex: color.colorHex,
        size,
        sku: [item.slug.slice(0, 14).toUpperCase().replace(/-/g, ''), item.colorKey.slice(0, 3), size].join('-'),
        price: item.basePrice,
        priceModifier: SIZE_MODIFIER[size] ?? 0,
        mockups: undefined,
        images: [image.url],
        active: true,
        sortOrder: 0,
      })

      // Uneven starting stock, weighted to the middle sizes, so the low-stock report has
      // something real to show on day one.
      const stock = size === 'S' || size === 'XXL' ? 2 + (index % 4) : 6 + ((index * 3 + size.length) % 11)
      await Inventory.create({
        variantId: variant._id,
        productId: product._id,
        stock,
        reserved: 0,
        lowStockThreshold: 4,
      })
      variantCount++
    }
  }

  log.info('created ' + OUTERWEAR.length + ' outerwear products, ' + variantCount + ' variants')
  return variantCount
}
