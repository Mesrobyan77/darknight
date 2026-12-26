import type { PrintAreaSpec } from './types'
import type { DesignObject } from './design'

/**
 * What the studio knows about its own garment photographs: the silhouette that artwork is
 * clipped to, and where the chest (or upper back) is, so new artwork lands in a sensible
 * place even though the whole garment is printable. Positions are fractions of the photo.
 */
const CHEST: Record<string, { x: number; y: number }> = {
  'tee-white-front': { x: 0.478, y: 0.49 },
  'tee-white-back': { x: 0.522, y: 0.47 },
  'oversized-rose-front': { x: 0.52, y: 0.46 },
  'oversized-rose-back': { x: 0.48, y: 0.44 },
  'hoodie-mocha-front': { x: 0.49, y: 0.42 },
  'hoodie-mocha-back': { x: 0.51, y: 0.4 },
  'classic-black-front': { x: 0.5, y: 0.366 },
  'classic-white-front': { x: 0.5, y: 0.366 },
  'classic-black-back': { x: 0.5, y: 0.35 },
  'classic-white-back': { x: 0.5, y: 0.35 },
  'classic-grey-front': { x: 0.5, y: 0.366 },
  'classic-grey-back': { x: 0.5, y: 0.35 },
  'wide-black-front': { x: 0.5, y: 0.39 },
  'wide-white-front': { x: 0.5, y: 0.39 },
  'wide-black-back': { x: 0.5, y: 0.37 },
  'wide-white-back': { x: 0.5, y: 0.37 },
  'wide-beige-front': { x: 0.5, y: 0.39 },
  'wide-beige-back': { x: 0.5, y: 0.37 },
  'hood-black-front': { x: 0.5, y: 0.42 },
  'hood-black-back': { x: 0.5, y: 0.45 },
  'hood-cream-front': { x: 0.5, y: 0.42 },
  'hood-cream-back': { x: 0.5, y: 0.45 },
}

const nameOf = (url?: string) => /base-([a-z0-9-]+)\.jpg/.exec(url ?? '')?.[1]

/** Alpha mask of the garment on this photograph; undefined for photographs without one. */
export function maskUrl(garmentUrl?: string): string | undefined {
  const name = nameOf(garmentUrl)
  return name && CHEST[name] ? '/masks/base-' + name + '.png' : undefined
}

const outlines = new Map<string, HTMLImageElement | Promise<HTMLImageElement>>()

/**
 * The outline artwork is cut to. It is fetched once and kept: asking for it at every turn of the
 * garment meant that one lost request left pictures hanging in the air beside the shirt.
 * Ready ones come back at once, so the first thing drawn is already cut.
 */
export function outline(url: string): HTMLImageElement | Promise<HTMLImageElement> {
  const known = outlines.get(url)
  if (known) return known
  const load = async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const image = new Image()
        await new Promise((resolve, reject) => {
          image.onload = resolve
          image.onerror = reject
          image.src = url
        })
        outlines.set(url, image)
        return image
      } catch (error) {
        if (attempt === 5) {
          // The next one to ask starts afresh.
          outlines.delete(url)
          throw error
        }
        await new Promise((r) => setTimeout(r, 300 * 2 ** attempt))
      }
    }
  }
  const pending = load()
  outlines.set(url, pending)
  return pending
}

export interface HomeSpot {
  /** Centre for new artwork, in print-area pixels. */
  cx: number
  cy: number
  /** Width of a normal chest print (about 25 cm), in print-area pixels. */
  widthPx: number
}

const CHEST_MM = 254

export function homeSpot(area: PrintAreaSpec, garmentUrl?: string): HomeSpot {
  const widthPx = Math.min(area.widthPx, (CHEST_MM / area.widthMm) * area.widthPx)
  const chest = CHEST[nameOf(garmentUrl) ?? '']
  if (!chest) return { cx: area.widthPx / 2, cy: area.heightPx / 2, widthPx }
  const { leftPct, topPct, widthPct, heightPct } = area.placement
  return {
    cx: ((chest.x * 100 - leftPct) / widthPct) * area.widthPx,
    cy: ((chest.y * 100 - topPct) / heightPct) * area.heightPx,
    widthPx,
  }
}

/** Carries artwork to another garment (or a redrawn area), keeping its size and its place on the chest. */
export function moveArtwork<T extends DesignObject>(objects: T[], from: { cx: number; cy: number }, to: { cx: number; cy: number }): T[] {
  const dx = to.cx - from.cx
  const dy = to.cy - from.cy
  return objects.map((object) => ({ ...object, x: object.x + dx, y: object.y + dy }))
}
