import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import type { DesignSnapshot } from '../models/OrderItem.js'
import { objectBounds } from '../services/designValidation.service.js'
import type { DesignObject } from '../types/design.js'
import type { GarmentSide } from '../types/enums.js'
import type { PrintRegion } from '../types/production.js'
import { reconstructSide, wordsOf, type Frame } from './reconstruct.js'

/**
 * Cuts an ordered design into the parts that are printed apart: body, sleeves, hood, side panels.
 *
 * Three measures meet here and are kept apart. The design is stored in units of 1/300 inch, so the
 * size of a piece on cloth comes from the piece itself. The photograph (the "stage", 1000 x 1150)
 * only says which part of the garment a piece lies on, never how large it is. Each print file then
 * has its own page that begins at the edge of the artwork.
 */

type Point = [number, number]

export interface PhotoCut {
  photo: string
  version: number
  mmPerUnit: number
  /** How far past the cloth art is kept, so that no unprinted line shows at an edge. */
  bleedMm: number
  centre: number
  neck?: number
  /** The edge of the cloth, grown by the bleed. */
  outline: Point[]
  regions: Partial<Record<PrintRegion, Point[]>>
  /** Middle of each sleeve, its lean, and how far below the middle the cuff is. */
  homes: Partial<Record<PrintRegion, { x: number; y: number; angle: number; width: number; cuff: number }>>
}

interface Atlas {
  version: number
  photos: Record<string, Omit<PhotoCut, 'photo' | 'version'>>
}

let atlas: Atlas | null = null

/** The cut lines of one garment photograph, or nothing for a photograph that was not measured. */
export function cutOf(garmentUrl?: string): PhotoCut | undefined {
  const photo = /base-([a-z0-9-]+)\.jpg/.exec(garmentUrl ?? '')?.[1]
  if (!photo) return undefined
  atlas ??= JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'assets/regions.json'), 'utf8')) as Atlas
  const found = atlas.photos[photo]
  return found && { photo, version: atlas.version, ...found }
}

export interface RegionPiece {
  id: string
  kind: DesignObject['type']
  name?: string
  text?: string
  assetId?: string
  widthMm: number
  heightMm: number
  /** As the customer turned it on the garment. */
  rotation: number
  flipX: boolean
  /** It carries on from, or on to, the other side of the garment. */
  continues: boolean
  /** Share of its ink that is cut off at the edge of the cloth, and other parts it also lies on. */
  cutShare: number
  alsoOn: PrintRegion[]
  /** Share of an uncut piece that hangs over the part it was put on. */
  overShare: number
}

export interface RegionPlan {
  /** Unique within one ordered garment. */
  id: string
  region: PrintRegion
  side: GarmentSide
  /** Said in file names: LEFT-SLEEVE, or LEFT-SLEEVE-BACK-HALF when both halves carry art. */
  name: string
  widthMm: number
  heightMm: number
  /** The file is upright; it is laid on the sleeve at this angle. */
  angle: number
  content: 'raster' | 'vector' | 'mixed'
  pieces: RegionPiece[]
  /** The artwork of this part, ready to be drawn, and the window on it. */
  snapshot: DesignSnapshot
  frame: Frame
  /** Middle of the print on the photograph, in stage units. */
  at?: { x: number; y: number }
  cut?: PhotoCut
}

const GRID = { w: 500, h: 575 }
const CODES: PrintRegion[] = ['LEFT_SLEEVE', 'RIGHT_SLEEVE', 'HOOD']
const maps = new Map<string, Uint8Array>()

/** For every point of the photograph: 0 off the cloth, 1 body, 2 and up the parts in CODES. */
function mapOf(cut: PhotoCut): Uint8Array {
  const key = cut.photo + '@' + cut.version
  const known = maps.get(key)
  if (known) return known
  const map = new Uint8Array(GRID.w * GRID.h)
  const fill = (poly: Point[], paint: (i: number) => void) => {
    for (let row = 0; row < GRID.h; row++) {
      const y = row * 2 + 1
      const hits: number[] = []
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i]
        const [xj, yj] = poly[j]
        if (yi > y !== yj > y) hits.push(((xj - xi) * (y - yi)) / (yj - yi) + xi)
      }
      hits.sort((a, b) => a - b)
      for (let k = 0; k + 1 < hits.length; k += 2) {
        for (let col = Math.max(0, Math.ceil((hits[k] - 1) / 2)); col < GRID.w && col * 2 + 1 < hits[k + 1]; col++) paint(row * GRID.w + col)
      }
    }
  }
  fill(cut.outline, (i) => (map[i] = 1))
  CODES.forEach((code, n) => cut.regions[code] && fill(cut.regions[code]!, (i) => map[i] && (map[i] = n + 2)))
  maps.set(key, map)
  return map
}

interface Ink {
  /** Edges of everything drawn, in design units. */
  box: Box
  total: number
  off: number
  on: Map<PrintRegion, { count: number; box: Box }>
}
interface Box { left: number; top: number; right: number; bottom: number }

const grow = (box: Box | undefined, x: number, y: number, size: number): Box =>
  box
    ? { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x + size), bottom: Math.max(box.bottom, y + size) }
    : { left: x, top: y, right: x + size, bottom: y + size }

/** Draws one piece alone and small, and sees which parts of the garment its ink lies on. */
async function inkOf(snapshot: DesignSnapshot, side: GarmentSide, object: DesignObject, where: ((x: number, y: number) => PrintRegion | null) | null): Promise<Ink | null> {
  const key = side === 'FRONT' ? 'front' : 'back'
  const canvas = snapshot[key]
  const mmPerPx = unit(snapshot, side)
  const bounds = objectBounds(object)
  // Letters and outlines are drawn a little outside their box.
  const room = object.type === 'text' ? object.fontSize * 1.5 : object.type === 'image' || object.type === 'svg' ? 2 : 40 + Math.max(bounds.width, bounds.height) * 0.1
  const window = { x: bounds.x - room, y: bounds.y - room, width: bounds.width + 2 * room, height: bounds.height + 2 * room }
  const size = Math.max(window.width, window.height) / 600
  const [w, h] = [Math.max(1, Math.round(window.width / size)), Math.max(1, Math.round(window.height / size))]

  const { svg } = await reconstructSide({ ...snapshot, [key]: { ...canvas, objects: [{ ...object, opacity: 1 }] } }, side, {
    textMode: 'VECTOR_OUTLINES',
    embedAssets: true,
    sidePixels: 1_500_000,
    frame: { title: 'ink', ...window, widthMm: window.width * mmPerPx, heightMm: window.height * mmPerPx },
  })
  const sized = svg.replace(/width="[^"]*" height="[^"]*" viewBox/, () => 'width="' + w + '" height="' + h + '" viewBox')
  const data = await sharp(Buffer.from(sized, 'utf8'), { density: 72, unlimited: true }).resize(w, h, { fit: 'fill' }).ensureAlpha().extractChannel(3).raw().toBuffer()

  let box: Box | undefined
  let total = 0
  let off = 0
  const on: Ink['on'] = new Map()
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      if (data[row * w + col] < 24) continue
      const x = window.x + col * size
      const y = window.y + row * size
      total++
      box = grow(box, x, y, size)
      if (!where) continue
      const region = where(x + size / 2, y + size / 2)
      if (!region) off++
      else {
        const seen = on.get(region)
        on.set(region, { count: (seen?.count ?? 0) + 1, box: grow(seen?.box, x, y, size) })
      }
    }
  }
  return box ? { box, total, off, on } : null
}

/** Real millimetres in one unit of the design. */
export function unit(snapshot: DesignSnapshot, side: GarmentSide): number {
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const area = snapshot.printAreas[side]
  return area?.widthMm ? area.widthMm / canvas.width : 25.4 / (snapshot.dpi || 300)
}

const isWrap = (id: string) => id.endsWith('-wrap')
const sourceOf = (id: string) => id.replace(/-(top|left|right|whole|mirror)-wrap$/, '')
const isSleeve = (region: PrintRegion) => region === 'LEFT_SLEEVE' || region === 'RIGHT_SLEEVE'
/** Parts of the ink smaller than this are the edge of a drawing, not a drawing across a seam. */
const LEAST = 0.03

export function flatten(objects: DesignObject[]): DesignObject[] {
  return objects.flatMap((o) => (o.type === 'group' ? flatten(o.children) : [o]))
}

interface Lying { object: DesignObject; ink: Ink; region: PrintRegion; clipped: boolean; piece: RegionPiece }

export interface Stage {
  cut: PhotoCut
  x(v: number): number
  y(v: number): number
  fromX(v: number): number
  fromY(v: number): number
}

/** The way from the units of a design to its place on the photograph and back. */
export function stageOf(snapshot: DesignSnapshot, side: GarmentSide): Stage | null {
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const area = snapshot.printAreas[side]
  const cut = area?.cut ?? cutOf(area?.garmentUrl)
  const spot = area?.placement
  if (!cut || !spot) return null
  return {
    cut,
    x: (v) => spot.leftPct * 10 + (v / canvas.width) * spot.widthPct * 10,
    y: (v) => spot.topPct * 11.5 + (v / canvas.height) * spot.heightPct * 11.5,
    fromX: (v) => ((v - spot.leftPct * 10) / (spot.widthPct * 10)) * canvas.width,
    fromY: (v) => ((v - spot.topPct * 11.5) / (spot.heightPct * 11.5)) * canvas.height,
  }
}

/** Every part of the garment that has artwork, each with the drawing of its own print file. */
export async function planRegions(snapshot: DesignSnapshot): Promise<{ plans: RegionPlan[]; empty: Array<{ side: GarmentSide; name: string }> }> {
  const plans: RegionPlan[] = []
  const empty: Array<{ side: GarmentSide; name: string }> = []
  const everything = new Set([...snapshot.front.objects, ...snapshot.back.objects].filter((o) => !o.hidden).map((o) => o.id))
  const continued = new Set([...everything].filter(isWrap).map(sourceOf))

  for (const side of ['FRONT', 'BACK'] as const) {
    const key = side === 'FRONT' ? 'front' : 'back'
    if (!snapshot.printConfiguration[key]) continue
    const canvas = snapshot[key]
    const mm = unit(snapshot, side)
    const stage = stageOf(snapshot, side)
    const cut = stage?.cut
    const map = cut && mapOf(cut)
    const where = stage && map
      ? (x: number, y: number): PrintRegion | null => {
          const [col, row] = [Math.floor(stage.x(x) / 2), Math.floor(stage.y(y) / 2)]
          if (col < 0 || row < 0 || col >= GRID.w || row >= GRID.h) return null
          const code = map[row * GRID.w + col]
          return code === 0 ? null : code === 1 ? side : CODES[code - 2]
        }
      : null

    const lying: Lying[] = []
    for (const object of canvas.objects.filter((o) => !o.hidden)) {
      const ink = await inkOf(snapshot, side, object, where)
      if (!ink) {
        empty.push({ side, name: object.name ?? object.type })
        continue
      }
      const share = (region: PrintRegion) => (ink.on.get(region)?.count ?? 0) / ink.total
      const onCloth = [...ink.on.keys()].filter((r) => share(r) >= LEAST).sort((a, b) => share(b) - share(a))
      const chosen = !isWrap(object.id) && object.region && (isSleeve(object.region) || snapshot.production?.sidePanels) ? object.region : undefined
      const cutShare = where ? ink.off / ink.total : 0
      const piece = (region: PrintRegion): RegionPiece => ({
        id: object.id,
        kind: object.type,
        name: object.name,
        text: object.type === 'text' ? wordsOf(object) : undefined,
        assetId: 'assetId' in object ? object.assetId : undefined,
        ...(object.type === 'image' || object.type === 'svg'
          ? { widthMm: object.width * object.scaleX * mm, heightMm: object.height * object.scaleY * mm }
          : { widthMm: (ink.box.right - ink.box.left) * mm, heightMm: (ink.box.bottom - ink.box.top) * mm }),
        rotation: object.rotation ?? 0,
        flipX: Boolean(object.flipX),
        continues: isWrap(object.id) || continued.has(object.id),
        cutShare: chosen ? 0 : cutShare,
        alsoOn: chosen ? [] : onCloth.filter((r) => r !== region),
        overShare: chosen && isSleeve(chosen) ? 1 - share(chosen) : 0,
      })

      if (chosen) lying.push({ object, ink, region: chosen, clipped: false, piece: piece(chosen) })
      else if (!where || onCloth.length === 0) lying.push({ object, ink, region: side, clipped: false, piece: piece(side) })
      else {
        // A piece all on one part is printed whole. Across a seam or over the edge it is cut there.
        const clipped = onCloth.length > 1 || cutShare > 0.01
        for (const region of onCloth) lying.push({ object, ink, region, clipped, piece: piece(region) })
      }
    }

    for (const region of [...new Set(lying.map((l) => l.region))]) {
      const here = lying.filter((l) => l.region === region)
      const turn = here[0].object.rotation ?? 0
      // Artwork that leans with the sleeve gets an upright file and an angle to lay it at.
      const upright = isSleeve(region) && turn !== 0 && here.every((l) => !l.clipped && (l.object.rotation ?? 0) === turn)
      const middle = centre(here.map((l) => objectBounds(l.object)))
      const objects = here.map((l) => (upright ? turned(l.object, -turn, middle) : l.object))

      const boxes: Box[] = []
      for (const [i, l] of here.entries()) {
        const object = objects[i]
        const exact = object.type === 'image' || object.type === 'svg'
        const b = objectBounds(object)
        const own: Box = exact ? { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height } : pad(upright ? (await inkOf(snapshot, side, object, null))!.box : l.ink.box, 0.5 / mm)
        const part = l.ink.on.get(region)?.box
        boxes.push(l.clipped && part && cut ? meet(own, pad(part, cut.bleedMm / mm)) : own)
      }
      const all = boxes.reduce((a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }))
      const [width, height] = [all.right - all.left, all.bottom - all.top]

      const cuts = new Map(here.filter((l) => l.clipped).map((l) => [l.object.id, ['cloth', 'part']]))
      const mid = { x: (all.left + all.right) / 2, y: (all.top + all.bottom) / 2 }
      plans.push({
        id: region + (region === side ? '' : '_' + side),
        region,
        side,
        name: region.replace('_', '-'),
        widthMm: width * mm,
        heightMm: height * mm,
        angle: upright ? turn : 0,
        content: contentOf(objects, snapshot),
        pieces: here.map((l) => l.piece),
        snapshot: { ...snapshot, [key]: { ...canvas, objects } },
        frame: {
          title: region,
          x: all.left,
          y: all.top,
          width,
          height,
          widthMm: width * mm,
          heightMm: height * mm,
          ...(cuts.size && cut && stage ? { cuts, defs: cutLines(cut, region, side, stage) } : {}),
        },
        at: stage ? { x: stage.x(mid.x), y: stage.y(mid.y) } : undefined,
        cut,
      })
    }
  }

  // Art on both the front and the back half of one sleeve is two prints, and the names must say so.
  for (const plan of plans) {
    if (plan.region !== 'FRONT' && plan.region !== 'BACK' && plans.some((p) => p !== plan && p.region === plan.region)) plan.name += '-' + plan.side + '-HALF'
  }
  const order: PrintRegion[] = ['FRONT', 'BACK', 'LEFT_SLEEVE', 'RIGHT_SLEEVE', 'LEFT_SIDE', 'RIGHT_SIDE', 'HOOD']
  plans.sort((a, b) => order.indexOf(a.region) - order.indexOf(b.region))
  return { plans, empty }
}

const pad = (b: Box, by: number): Box => ({ left: b.left - by, top: b.top - by, right: b.right + by, bottom: b.bottom + by })
const meet = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) })

function centre(boxes: Array<{ x: number; y: number; width: number; height: number }>) {
  const left = Math.min(...boxes.map((b) => b.x))
  const right = Math.max(...boxes.map((b) => b.x + b.width))
  const top = Math.min(...boxes.map((b) => b.y))
  const bottom = Math.max(...boxes.map((b) => b.y + b.height))
  return { x: (left + right) / 2, y: (top + bottom) / 2 }
}

/** The same piece after the whole arrangement is turned about a point. */
function turned(object: DesignObject, degrees: number, about: { x: number; y: number }): DesignObject {
  const [w, h] = [object.width * object.scaleX, object.height * object.scaleY]
  const [dx, dy] = [object.x + w / 2 - about.x, object.y + h / 2 - about.y]
  const r = (degrees * Math.PI) / 180
  const x = about.x + dx * Math.cos(r) - dy * Math.sin(r)
  const y = about.y + dx * Math.sin(r) + dy * Math.cos(r)
  return { ...object, x: x - w / 2, y: y - h / 2, rotation: 0 }
}

/** Says honestly what is inside: a vector file may hold a picture. */
function contentOf(objects: DesignObject[], snapshot: DesignSnapshot): RegionPlan['content'] {
  const pictures = flatten(objects).map(
    (o) => o.type === 'image' || (o.type === 'svg' && /<image[\s>]/i.test(snapshot.assets.find((a) => String(a.assetId) === o.assetId)?.svgMarkup ?? '')),
  )
  return pictures.every(Boolean) ? 'raster' : pictures.some(Boolean) ? 'mixed' : 'vector'
}

const trace = (points: Point[], stage: Stage) => 'M' + points.map(([x, y]) => stage.fromX(x).toFixed(1) + ' ' + stage.fromY(y).toFixed(1)).join('L') + 'Z'

/** The garment photograph with the artwork on it, as the customer saw it. For looking at, not for printing. */
export async function pictureOf(snapshot: DesignSnapshot, side: GarmentSide, width = 1000): Promise<Buffer | null> {
  const stage = stageOf(snapshot, side)
  if (!stage) return null
  const height = Math.round(width * 1.15)
  const canvas = side === 'FRONT' ? snapshot.front : snapshot.back
  const [x, y] = [stage.fromX(0), stage.fromY(0)]
  const { svg } = await reconstructSide(snapshot, side, {
    textMode: 'VECTOR_OUTLINES',
    embedAssets: true,
    sidePixels: 3_000_000,
    frame: {
      title: side, x, y, width: stage.fromX(1000) - x, height: stage.fromY(1150) - y, widthMm: 1000, heightMm: 1150,
      cuts: new Map(canvas.objects.map((o) => [o.id, ['cloth']])),
      defs: '<clipPath id="cloth"><path d="' + trace(stage.cut.outline, stage) + '"/></clipPath>',
    },
  })
  const art = await sharp(Buffer.from(svg.replace(/width="[^"]*" height="[^"]*" viewBox/, () => 'width="' + width + '" height="' + height + '" preserveAspectRatio="none" viewBox')), { density: 72, unlimited: true })
    .resize(width, height, { fit: 'fill' }).png().toBuffer()
  return sharp(path.resolve(process.cwd(), 'assets/bases', stage.cut.photo + '.jpg')).resize(width, height, { fit: 'fill' }).composite([{ input: art }]).jpeg({ quality: 88 }).toBuffer()
}

/** The edge of the cloth and the seam round this part, both a little further out than they are. */
function cutLines(cut: PhotoCut, region: PrintRegion, side: GarmentSide, stage: Stage): string {
  const draw = (points: Point[]) => trace(points, stage)
  const over = cut.bleedMm / cut.mmPerUnit
  // Points on the seam move towards the body (by +1) or away from it (by -1); those on the edge of the photograph stay.
  const moved = (points: Point[], by: number, hood: boolean): Point[] =>
    points.map(([x, y]) => (hood ? (y <= 0 ? [x, y] : [x, y + by * over]) : x <= 0 || x >= 1000 ? [x, y] : [x + by * over * (x < cut.centre ? 1 : -1), y]))
  const others = CODES.filter((code) => cut.regions[code])
  const part =
    region === side
      ? 'M-99999 -99999H99999V99999H-99999Z' + others.map((code) => draw(moved(cut.regions[code]!, -1, code === 'HOOD'))).join('')
      : draw(moved(cut.regions[region]!, 1, region === 'HOOD'))
  return '<clipPath id="cloth"><path d="' + draw(cut.outline) + '"/></clipPath><clipPath id="part"><path clip-rule="evenodd" d="' + part + '"/></clipPath>'
}
