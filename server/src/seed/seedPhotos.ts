import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createLogger } from '../lib/logger.js'
import { storage } from '../lib/storage/index.js'
import { CATALOGUE_PHOTOS, EDITORIAL_PHOTOS, type CataloguePhoto } from './photos.js'

const log = createLogger('seed:photos')

const HERE = path.dirname(fileURLToPath(import.meta.url))
/** Resolved from the source tree so it works from both src and the compiled dist. */
const SOURCE = path.resolve(HERE, '../../assets/catalogue')

export interface PublishedPhoto {
  url: string
  alt: string
  credit: { photographer: string; photographerUrl: string; sourceUrl: string; source: string }
}

/** Copies one downloaded photograph into storage, unchanged. */
async function publish(photo: CataloguePhoto): Promise<PublishedPhoto> {
  const file = path.join(SOURCE, photo.file)

  let bytes: Buffer
  try {
    bytes = await fs.readFile(file)
  } catch {
    throw new Error(
      'Missing catalogue photograph "' + photo.file + '". Run: tsx tools/pexels.ts sync',
    )
  }

  const key = 'photos/' + photo.file
  await storage().put(key, bytes, {
    contentType: 'image/jpeg',
    visibility: 'public',
    cacheControl: 'public, max-age=604800',
  })

  return {
    url: storage().url(key, 'public'),
    alt: photo.alt,
    credit: {
      photographer: photo.photographer,
      photographerUrl: photo.photographerUrl,
      sourceUrl: photo.sourceUrl,
      source: 'Pexels',
    },
  }
}

export interface PhotoLibrary {
  /** Product photography keyed by `<garment kind>:<colour key>`. */
  forColourway(kind: string, colorKey: string): PublishedPhoto[]
  /** Editorial plates keyed by name, for the home, collections and story pages. */
  editorial: Record<string, PublishedPhoto>
  count: number
}

/**
 * Publishes every curated photograph and returns them ready to attach.
 *
 * Nothing here reaches the network: `tools/pexels.ts sync` already downloaded and cropped
 * these, so seeding works offline and produces the same catalogue every time.
 */
export async function publishPhotos(): Promise<PhotoLibrary> {
  const byKey = new Map<string, PublishedPhoto[]>()
  let count = 0

  for (const [key, photos] of Object.entries(CATALOGUE_PHOTOS)) {
    const published: PublishedPhoto[] = []
    for (const photo of photos) {
      published.push(await publish(photo))
      count++
    }
    byKey.set(key, published)
  }

  const editorial: Record<string, PublishedPhoto> = {}
  for (const [key, photo] of Object.entries(EDITORIAL_PHOTOS)) {
    editorial[key] = await publish(photo)
    count++
  }

  log.info('published ' + count + ' photographs')

  return {
    forColourway: (kind, colorKey) => byKey.get(kind + ':' + colorKey) ?? [],
    editorial,
    count,
  }
}

/** Collapses a product's photographs to one credit per photographer, in first-seen order. */
export function creditsFor(photos: PublishedPhoto[]): PublishedPhoto['credit'][] {
  const seen = new Set<string>()
  const credits: PublishedPhoto['credit'][] = []
  for (const photo of photos) {
    if (seen.has(photo.credit.photographer)) continue
    seen.add(photo.credit.photographer)
    credits.push(photo.credit)
  }
  return credits
}
