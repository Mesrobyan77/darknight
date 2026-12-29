import regions from './regions.json'
import type { DesignObject, PlacedRegion } from './design'
import type { PrintAreaSpec } from './types'

/** Where the sleeves and sides lie on each photograph (measured by tools/regions.mts), and how art is laid there. */

interface Photo {
  centre: number
  neck?: number
  regions: Partial<Record<'LEFT_SLEEVE' | 'RIGHT_SLEEVE' | 'HOOD', number[][]>>
  homes: Partial<Record<'LEFT_SLEEVE' | 'RIGHT_SLEEVE', { x: number; y: number; angle: number; width: number; cuff: number }>>
}

const photoOf = (url?: string): Photo | undefined => (regions as unknown as Record<string, Photo>)[/base-([a-z0-9-]+)\.jpg/.exec(url ?? '')?.[1] ?? '']

export const OPPOSITE: Record<PlacedRegion, PlacedRegion> = { LEFT_SLEEVE: 'RIGHT_SLEEVE', RIGHT_SLEEVE: 'LEFT_SLEEVE', LEFT_SIDE: 'RIGHT_SIDE', RIGHT_SIDE: 'LEFT_SIDE' }

export function regionsHere(url: string | undefined, sidePanels: boolean): PlacedRegion[] {
  const homes = photoOf(url)?.homes
  if (!homes?.LEFT_SLEEVE || !homes.RIGHT_SLEEVE) return []
  return ['LEFT_SLEEVE', 'RIGHT_SLEEVE', ...(sidePanels ? (['LEFT_SIDE', 'RIGHT_SIDE'] as const) : [])]
}

/** Photograph units (1000 wide) to the units of the design and back. */
const toArea = (area: PrintAreaSpec) => {
  const [kx, ky] = [area.widthPx / (area.placement.widthPct * 10), area.heightPx / (area.placement.heightPct * 11.5)]
  return {
    k: kx,
    x: (v: number) => (v - area.placement.leftPct * 10) * kx,
    y: (v: number) => (v - area.placement.topPct * 11.5) * ky,
    fromX: (v: number) => v / kx + area.placement.leftPct * 10,
    fromY: (v: number) => v / ky + area.placement.topPct * 11.5,
  }
}

/** Where a side panel shows: along the edge of the body, from the armpit down. */
function sideEdge(photo: Photo, region: PlacedRegion) {
  const poly = photo.regions[region === 'LEFT_SIDE' ? 'LEFT_SLEEVE' : 'RIGHT_SLEEVE']
  if (!poly) return null
  const onRight = photo.homes[region === 'LEFT_SIDE' ? 'LEFT_SLEEVE' : 'RIGHT_SLEEVE']!.x > photo.centre
  const xs = poly.map(([x]) => x)
  return { edge: onRight ? Math.min(...xs) : Math.max(...xs), top: Math.max(...poly.map(([, y]) => y)), inward: onRight ? -1 : 1 }
}

/** Place, turn and size for a piece on a sleeve or a side. It is made smaller when it would not fit, never stretched. */
export function spotOn(object: DesignObject, region: PlacedRegion, area: PrintAreaSpec, url?: string): Partial<DesignObject> | null {
  const photo = photoOf(url)
  if (!photo) return null
  const to = toArea(area)
  const [w, h] = [object.width * object.scaleX, object.height * object.scaleY]
  const sized = (cx: number, cy: number, room: { w: number; h: number }, rotation: number): Partial<DesignObject> => {
    const k = Math.min(1, room.w / w, room.h / h)
    const patch = { x: cx - (w * k) / 2, y: cy - (h * k) / 2, rotation }
    // Words are as large as their letters, not as their box.
    return object.type === 'text'
      ? ({ ...patch, width: object.width * k, height: object.height * k, fontSize: object.fontSize * k } as Partial<DesignObject>)
      : { ...patch, scaleX: object.scaleX * k, scaleY: object.scaleY * k }
  }
  if (region === 'LEFT_SLEEVE' || region === 'RIGHT_SLEEVE') {
    const home = photo.homes[region]
    if (!home) return null
    // One sleeve may be turned away from the camera; both are as wide as the one that is seen better.
    const width = Math.max(photo.homes.LEFT_SLEEVE?.width ?? 0, photo.homes.RIGHT_SLEEVE?.width ?? 0)
    return sized(to.x(home.x), to.y(home.y), { w: width * 0.8 * to.k, h: Math.min(home.cuff * 1.6, 260) * to.k }, home.angle)
  }
  const side = sideEdge(photo, region)
  if (!side) return null
  const room = { w: 110 * to.k, h: 330 * to.k }
  const k = Math.min(1, room.w / w, room.h / h)
  return sized(to.x(side.edge) + side.inward * ((w * k) / 2 + 6 * to.k), to.y(side.top + 8) + (h * k) / 2, room, 0)
}

/** The spot on the opposite sleeve or side, as far from its middle as this one is from its own. */
export function mirroredSpot(object: DesignObject, area: PrintAreaSpec, url?: string): { x: number; y: number; rotation: number } | null {
  const photo = photoOf(url)
  if (!photo || !object.region) return null
  const to = toArea(area)
  const [w, h] = [object.width * object.scaleX, object.height * object.scaleY]
  const middle = { x: object.x + w / 2, y: object.y + h / 2 }
  const own = object.region.endsWith('SLEEVE') ? photo.homes[object.region as 'LEFT_SLEEVE'] : undefined
  const other = object.region.endsWith('SLEEVE') ? photo.homes[OPPOSITE[object.region] as 'LEFT_SLEEVE'] : undefined
  if (own && other) {
    const at = { x: to.x(other.x) - (middle.x - to.x(own.x)), y: to.y(other.y) + (middle.y - to.y(own.y)) }
    return { x: at.x - w / 2, y: at.y - h / 2, rotation: other.angle - (object.rotation - own.angle) }
  }
  return { x: 2 * to.x(photo.centre) - middle.x - w / 2, y: object.y, rotation: -object.rotation }
}

/** Whether the middle of a piece is still on the part it was put on. Sides have no line to cross but the sleeve and the middle. */
export function onRegion(object: DesignObject, area: PrintAreaSpec, url?: string): boolean {
  const photo = photoOf(url)
  if (!photo || !object.region) return false
  const to = toArea(area)
  const x = to.fromX(object.x + (object.width * object.scaleX) / 2)
  const y = to.fromY(object.y + (object.height * object.scaleY) / 2)
  if (!object.region.endsWith('SLEEVE')) {
    const side = sideEdge(photo, object.region)
    return Boolean(side) && Math.abs(x - side!.edge) < 130
  }
  const poly = photo.regions[object.region as 'LEFT_SLEEVE']
  if (!poly) return false
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [[ax, ay], [bx, by]] = [poly[i], poly[j]]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}
