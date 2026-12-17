import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { storage } from '../lib/storage/index.js'
import { PRINT_AREAS } from './catalog.js'
import type { GarmentKind } from './garments.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIR = path.resolve(HERE, '../../assets/bases')

type Side = 'FRONT' | 'BACK'

/** Where the print rectangle sits on one photograph: centre x, top y and width, all in %. */
interface Spot { file: string; cx: number; top: number; width: number }

/**
 * The real photographs the studio is built on, one per garment/colour/side.
 * Positions were calibrated by eye against a percentage grid laid over each photograph
 * (tools/bases.mts downloads them). A colourway without a photograph is not offered for
 * printing, because there is no honest picture to put the design on.
 */
export const BASES: Partial<Record<GarmentKind, Record<string, Partial<Record<Side, Spot>>>>> = {
  tee: { WHITE: { FRONT: { file: 'tee-white-front', cx: 50, top: 30, width: 52 } } },
  oversized: { ROSE: { FRONT: { file: 'oversized-rose-front', cx: 53, top: 31, width: 40 } } },
  hoodie: { MOCHA: { FRONT: { file: 'hoodie-mocha-front', cx: 49, top: 28, width: 62 } } },
}

export const KIDS_BASE: Record<string, Partial<Record<Side, Spot>>> = {}

export interface PublishedBase {
  mockups: Partial<Record<Side, string>>
  placements: Partial<Record<Side, { topPct: number; leftPct: number; widthPct: number; heightPct: number }>>
  credits: Array<{ photographer: string; photographerUrl: string; sourceUrl: string; source: string }>
}

let meta: Record<string, { photographer: string; photographerUrl: string; sourceUrl: string }> | null = null
const published = new Map<string, string>()

async function publishFile(name: string): Promise<string> {
  const hit = published.get(name)
  if (hit) return hit
  const key = 'photos/base-' + name + '.jpg'
  await storage().put(key, await fs.readFile(path.join(DIR, name + '.jpg')), {
    contentType: 'image/jpeg',
    visibility: 'public',
    cacheControl: 'public, max-age=604800',
  })
  const url = storage().url(key, 'public')
  published.set(name, url)
  return url
}

/** Publishes the photographs for one colourway and derives its print placements. */
export async function publishBase(
  kind: GarmentKind,
  spots: Partial<Record<Side, Spot>>,
): Promise<PublishedBase> {
  if (!meta) meta = JSON.parse(await fs.readFile(path.join(DIR, 'bases.json'), 'utf8'))
  const out: PublishedBase = { mockups: {}, placements: {}, credits: [] }
  for (const side of ['FRONT', 'BACK'] as const) {
    const spot = spots[side]
    if (!spot) continue
    out.mockups[side] = await publishFile(spot.file)
    const area = PRINT_AREAS[kind][side]
    // Stage is 1000:1150; derive the height so the rectangle keeps the production aspect.
    const heightPct = spot.width * (1000 / 1150) * (area.heightPx / area.widthPx)
    out.placements[side] = {
      topPct: spot.top,
      leftPct: Math.round((spot.cx - spot.width / 2) * 10) / 10,
      widthPct: spot.width,
      heightPct: Math.round(heightPct * 10) / 10,
    }
    const m = meta![spot.file]
    if (m) out.credits.push({ ...m, source: 'Pexels' })
  }
  return out
}
