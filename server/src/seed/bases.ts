import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { storage } from '../lib/storage/index.js'
import type { PrintAreaSpec } from '../models/Product.js'
import type { GarmentKind } from './garments.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIR = path.resolve(HERE, '../../assets/bases')

type Side = 'FRONT' | 'BACK'

/**
 * The garment on one photograph, measured on a 1000 x 1150 stage: the box around the cloth
 * and how many real millimetres one stage unit covers. The scale comes from the length of a
 * size M garment, because length is not shortened when a garment hangs at an angle.
 */
interface Spot { file: string; box: { left: number; top: number; right: number; bottom: number }; mmPerUnit: number }

const STAGE = { width: 1000, height: 1150 }
const PX_PER_MM = 300 / 25.4

const TEE = 720 / 755
const OVERSIZED = 760 / 751
const HOODIE = 680 / 790

/**
 * The real photographs the studio is built on, one per garment/colour/side. The whole garment
 * is printable, sleeves included; tools/masks.mts makes the silhouettes and the back views.
 * A colourway without a photograph is not offered for printing, because there is no honest
 * picture to put the design on.
 */
export const BASES: Partial<Record<GarmentKind, Record<string, Partial<Record<Side, Spot>>>>> = {
  tee: {
    WHITE: {
      FRONT: { file: 'tee-white-front', box: { left: 186, top: 304, right: 831, bottom: 1066 }, mmPerUnit: TEE },
      BACK: { file: 'tee-white-back', box: { left: 169, top: 304, right: 814, bottom: 1066 }, mmPerUnit: TEE },
    },
  },
  oversized: {
    ROSE: {
      FRONT: { file: 'oversized-rose-front', box: { left: 331, top: 278, right: 738, bottom: 1030 }, mmPerUnit: OVERSIZED },
      BACK: { file: 'oversized-rose-back', box: { left: 262, top: 278, right: 669, bottom: 1030 }, mmPerUnit: OVERSIZED },
    },
  },
  hoodie: {
    MOCHA: {
      FRONT: { file: 'hoodie-mocha-front', box: { left: 71, top: 1, right: 897, bottom: 1012 }, mmPerUnit: HOODIE },
      BACK: { file: 'hoodie-mocha-back', box: { left: 103, top: 1, right: 929, bottom: 1012 }, mmPerUnit: HOODIE },
    },
  },
}

/** The printable area of one photograph, in real millimetres and 300 DPI pixels. */
export function areaOf(spot: Spot): PrintAreaSpec {
  const { left, top, right, bottom } = spot.box
  const widthMm = Math.round((right - left) * spot.mmPerUnit * 10) / 10
  const heightMm = Math.round((bottom - top) * spot.mmPerUnit * 10) / 10
  return {
    widthPx: Math.round(widthMm * PX_PER_MM),
    heightPx: Math.round(heightMm * PX_PER_MM),
    widthMm,
    heightMm,
    placement: {
      topPct: (top / STAGE.height) * 100,
      leftPct: (left / STAGE.width) * 100,
      widthPct: ((right - left) / STAGE.width) * 100,
      heightPct: ((bottom - top) / STAGE.height) * 100,
    },
  }
}

export const KIDS_BASE: Record<string, Partial<Record<Side, Spot>>> = {}

export interface PublishedBase {
  mockups: Partial<Record<Side, string>>
  areas: Partial<Record<Side, PrintAreaSpec>>
  placements: Partial<Record<Side, PrintAreaSpec['placement']>>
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
export async function publishBase(spots: Partial<Record<Side, Spot>>): Promise<PublishedBase> {
  if (!meta) meta = JSON.parse(await fs.readFile(path.join(DIR, 'bases.json'), 'utf8'))
  const out: PublishedBase = { mockups: {}, areas: {}, placements: {}, credits: [] }
  for (const side of ['FRONT', 'BACK'] as const) {
    const spot = spots[side]
    if (!spot) continue
    out.mockups[side] = await publishFile(spot.file)
    const area = areaOf(spot)
    out.areas[side] = area
    out.placements[side] = area.placement
    const m = meta![spot.file] ?? meta![spot.file.replace(/-back$/, '-front')]
    if (m && side === 'FRONT') out.credits.push({ ...m, source: 'Pexels' })
  }
  return out
}

/** Every studio photograph with its storage key and bytes, for refreshing them in place. */
export async function basePhotos(): Promise<Array<{ key: string; body: Buffer }>> {
  const names = Object.values(BASES).flatMap((colours) =>
    Object.values(colours ?? {}).flatMap((sides) => Object.values(sides ?? {}).map((spot) => spot.file)),
  )
  return Promise.all(
    [...new Set(names)].map(async (name) => ({
      key: 'photos/base-' + name + '.jpg',
      body: await fs.readFile(path.join(DIR, name + '.jpg')),
    })),
  )
}
