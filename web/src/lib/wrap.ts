import * as fabric from 'fabric'

import { buildFabricObject } from '../components/customizer/fabricAdapter'
import type { DesignObject } from './design'
import { homeSpot, maskUrl, outline } from './garments'
import type { PrintAreaSpec } from './types'

/**
 * Artwork that runs past the edge of the garment can carry on over the fold.
 *
 * The back photograph is the front one mirrored, so where a piece reappears is geometry:
 * past a side seam it simply slides round, keeping its height; past the shoulder it goes over
 * the top, which on the other side is upside down. A piece that covers the garment from seam to
 * seam cannot be continued from both without a join down the middle of the back, so there the
 * whole of it is shown again instead; mirrored, it meets the front at every edge.
 *
 * The continuation is an ordinary object whose id is the first one's plus the way it went, so
 * it saves, prints and is priced like any other artwork.
 */
const WAY = /-(top|left|right|whole|mirror)-wrap$/
export const isWrap = (id: string) => id.endsWith('-wrap')
export const isWrapOf = (id: string, source: string) => isWrap(id) && id.replace(WAY, '') === source

/** The piece a continuation belongs to, and which way it was carried on. */
export const sourceOf = (id: string) => id.replace(WAY, '')
export const wayOf = (id: string): Way => {
  const over = WAY.exec(id)?.[1]
  return over === 'whole' || over === 'mirror' ? over : 'edge'
}

/** What the other side shows: what was cut, all of it, or all of it mirrored. */
export type Way = 'edge' | 'whole' | 'mirror'
/** Artwork that is cut: where it folds, or nothing when only the whole of it would look right. */
export interface Cut {
  folds: Fold[]
  /** It covers the garment from one side to the other. */
  across: boolean
}

/** How a point on one side maps to the other: over a line at `at`, or sideways by `shift` (area px). */
export type Fold = { over: 'top'; at: number } | { over: 'left' | 'right'; shift: number }

/** Size of the measuring canvas: the photograph, with room around it for what hangs over. */
const W = 250
const H = Math.round(W * 1.15)
const PAD = 90
/** Less ink than this over the edge is not worth a question. */
const LEAST = 0.02

const masks = new Map<string, Promise<Uint8Array | null>>()

const pixels = (canvas: HTMLCanvasElement) => {
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
  return Uint8Array.from({ length: rgba.length / 4 }, (_, i) => rgba[i * 4 + 3])
}

function garmentMask(url: string): Promise<Uint8Array | null> {
  let hit = masks.get(url)
  if (!hit) {
    hit = Promise.resolve(outline(url)).then(
      (image) => {
        const canvas = document.createElement('canvas')
        canvas.width = W
        canvas.height = H
        canvas.getContext('2d')!.drawImage(image, 0, 0, W, H)
        return pixels(canvas)
      },
      () => {
        masks.delete(url)
        return null
      },
    )
    masks.set(url, hit)
  }
  return hit
}

/**
 * How the parts of this object that hang off the garment carry on behind it: over the shoulder,
 * or round one side. Null when it all fits.
 */
export async function findFolds(object: DesignObject, area: PrintAreaSpec, garmentUrl?: string, otherUrl?: string, round = false): Promise<Cut | null> {
  // Art put on a sleeve goes round it, and is printed whole as it is: there is nothing to ask.
  if (object.region && !round) return null
  const url = maskUrl(garmentUrl)
  const mask = url && (await garmentMask(url))
  const behindUrl = maskUrl(otherUrl)
  const behind = behindUrl && (await garmentMask(behindUrl))
  if (!mask || !behind || object.hidden) return null

  const { leftPct, topPct, widthPct } = area.placement
  const scale = ((widthPct / 100) * W) / area.widthPx
  const left = (leftPct / 100) * W
  const top = (topPct / 100) * H

  const canvas = new fabric.StaticCanvas(document.createElement('canvas'), { width: W + 2 * PAD, height: H + 2 * PAD, enableRetinaScaling: false, renderOnAddRemove: false })
  try {
    const built = await buildFabricObject({ ...object, opacity: 1 }, { scale })
    if (!built) return null
    built.set({ left: (built.left ?? 0) + left + PAD, top: (built.top ?? 0) + top + PAD })
    built.setCoords()
    canvas.add(built)
    canvas.renderAll()
    const ink = pixels(canvas.getElement())

    // The shoulder line: the first row of cloth in each column, on either side. In the neck the
    // front hangs lower than the back; what falls in that opening is not over the shoulder.
    const first = new Int16Array(W).fill(-1)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (first[x] < 0 && (mask[y * W + x] > 127 || behind[y * W + W - 1 - x] > 127)) first[x] = y
    }

    // Ink on the cloth, and ink that is cut: over the shoulder line or past the edge of its row.
    const on: Array<[number, number]> = []
    const cut: Array<[number, number]> = []
    const over = { left: 0, right: 0 }
    const edges = { top: [] as number[], left: [] as number[], right: [] as number[] }
    for (let y = -PAD; y < H + PAD; y++) {
      let from = -1
      let to = -1
      if (y >= 0 && y < H) for (let x = 0; x < W; x++) if (mask[y * W + x] > 127) {
        if (from < 0) from = x
        to = x
      }
      for (let x = -PAD; x < W + PAD; x++) {
        if (ink[(y + PAD) * (W + 2 * PAD) + x + PAD] < 128) continue
        const above = x >= 0 && x < W && first[x] >= 0 && y < first[x]
        if (above) edges.top.push(first[x])
        if (from >= 0 && x < from) edges.left.push(from)
        if (from >= 0 && x > to) edges.right.push(to + 1)
        if (from >= 0 && !above && x < from) over.left++
        if (from >= 0 && !above && x > to) over.right++
        if (above || (from >= 0 && (x < from || x > to))) cut.push([x, y])
        else on.push([x, y])
      }
    }
    const total = on.length + cut.length
    if (cut.length < total * LEAST || cut.length === 0) return null
    if (Math.min(over.left, over.right) >= total * LEAST) return { folds: [], across: true }

    const clothBehind = (x: number, y: number) => {
      const [i, j] = [Math.round(x), Math.round(y)]
      return i >= 0 && i < W && j >= 0 && j < H && behind[j * W + i] > 127
    }
    // The true fold curves and artwork does not, so a few lines are tried for each edge. The best
    // loses the least of what was cut; showing a little of the front again matters less, so where a
    // sleeve and the body fold at different places it is the body that is right.
    const best = (values: number[], move: (line: number) => (x: number, y: number) => [number, number]) => {
      if (values.length === 0) return { line: 0, shown: 0, score: 0 }
      const sorted = [...values].sort((a, b) => a - b)
      return [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]
        .map((part) => {
          const line = sorted[Math.round(part * (sorted.length - 1))]
          const to = move(line)
          const seen = (points: Array<[number, number]>) => points.reduce((n, [x, y]) => n + Number(clothBehind(...to(x, y))), 0)
          const shown = seen(cut)
          return { line, shown, score: shown - 0.35 * seen(on) }
        })
        .reduce((a, b) => (b.score > a.score ? b : a))
    }
    const slide = (seam: number) => (x: number, y: number): [number, number] => [x + W - 2 * seam, y]
    const topFold = best(edges.top, (line) => (x, y) => [W - x, 2 * line - y])
    const leftFold = best(edges.left, slide)
    const rightFold = best(edges.right, slide)
    const worth = (f: { shown: number; score: number }) => f.score > 0 && f.shown >= total * LEAST

    const side = rightFold.score > leftFold.score ? { over: 'right' as const, ...rightFold } : { over: 'left' as const, ...leftFold }
    const folds: Fold[] = []
    if (worth(topFold) && topFold.score > side.score) folds.push({ over: 'top', at: (topFold.line - top) / scale })
    else if (worth(side)) folds.push({ over: side.over, shift: (W - 2 * side.line) / scale })
    return { folds, across: false }
  } catch {
    return null
  } finally {
    void canvas.dispose()
  }
}

const centre = (o: DesignObject) => ({ x: o.x + (o.width * o.scaleX) / 2, y: o.y + (o.height * o.scaleY) / 2 })

function placed(object: DesignObject, id: string, x: number, y: number, rotation: number): DesignObject {
  return {
    ...object,
    id,
    region: undefined,
    pair: undefined,
    x: x - (object.width * object.scaleX) / 2,
    y: y - (object.height * object.scaleY) / 2,
    rotation: ((rotation + 180) % 360 + 360) % 360 - 180,
  }
}

/** The same piece as it lies on the other side of the fold. */
export function continuation(object: DesignObject, fold: Fold, from: PrintAreaSpec, to: PrintAreaSpec): DesignObject {
  const c = centre(object)
  // Both areas measured across the photograph, in area pixels.
  const across = (area: PrintAreaSpec, pct: number) => (pct / area.placement.widthPct) * area.widthPx
  const down = (area: PrintAreaSpec) => (area.placement.topPct / area.placement.heightPct) * area.heightPx
  const x = c.x + across(from, from.placement.leftPct)
  const y = c.y + down(from)
  const id = object.id + '-' + fold.over + '-wrap'
  if (fold.over !== 'top') return placed(object, id, x + fold.shift - across(to, to.placement.leftPct), y - down(to), object.rotation)
  return placed(object, id, across(from, 100) - x - across(to, to.placement.leftPct), 2 * (fold.at + down(from)) - y - down(to), object.rotation + 180)
}

/**
 * What of the sleeve pieces on one side is seen on the other. They are printed whole and laid round
 * the sleeve, so this is only for looking at: nothing here is saved, printed or charged.
 */
export async function roundSleeves(objects: DesignObject[], from: PrintAreaSpec, to: PrintAreaSpec, url?: string, otherUrl?: string): Promise<DesignObject[]> {
  const out: DesignObject[] = []
  for (const object of objects) {
    if (!object.region?.endsWith('SLEEVE') || object.hidden) continue
    const cut = await findFolds(object, from, url, otherUrl, true)
    for (const fold of cut?.folds ?? []) if (fold.over !== 'top') out.push(continuation(object, fold, from, to))
  }
  return out
}

/** All of the piece on the other side: in the middle of it, or mirrored so that the edges meet. */
export function whole(object: DesignObject, way: 'whole' | 'mirror', across: boolean, from: PrintAreaSpec, to: PrintAreaSpec, otherUrl?: string): DesignObject {
  const id = object.id + '-' + way + '-wrap'
  const c = centre(object)
  const perPct = (area: PrintAreaSpec) => ({ x: area.widthPx / area.placement.widthPct, y: area.heightPx / area.placement.heightPct })
  const y = c.y + from.placement.topPct * perPct(from).y - to.placement.topPct * perPct(to).y
  if (way === 'mirror') {
    const x = (100 - from.placement.leftPct) * perPct(from).x - c.x - to.placement.leftPct * perPct(to).x
    return { ...placed(object, id, x, y, -object.rotation), flipX: !object.flipX }
  }
  const home = homeSpot(to, otherUrl)
  return placed(object, id, home.cx, across ? y : home.cy, object.rotation)
}

/** Moves the continuation along when the piece it belongs to is moved, resized or edited. */
export function follow(before: DesignObject, after: DesignObject, wrap: DesignObject): DesignObject {
  const [a, b, w] = [centre(before), centre(after), centre(wrap)]
  const [dx, dy, turn] = [b.x - a.x, b.y - a.y, after.rotation - before.rotation]
  const way = wayOf(wrap.id)
  const upsideDown = way === 'edge' && wrap.id.endsWith('-top-wrap')
  const move =
    way === 'whole' ? { x: 0, y: 0, turn }
    : way === 'mirror' ? { x: -dx, y: dy, turn: -turn }
    : upsideDown ? { x: -dx, y: -dy, turn }
    : { x: dx, y: dy, turn }
  return {
    ...placed(after, wrap.id, w.x + move.x, w.y + move.y, wrap.rotation + move.turn),
    // Whatever way round it was turned here, it stays turned the same way against its source.
    flipX: Boolean(after.flipX) !== (Boolean(wrap.flipX) !== Boolean(before.flipX)),
    name: wrap.name,
    zIndex: wrap.zIndex,
    locked: wrap.locked,
  }
}
