import regions from './regions.json'

/**
 * Two points on each garment photograph the print shop measures from, on the studio's
 * 1000 x 1150 stage: the middle line of the body and the height of the collar seam
 * (on a hoodie, where the hood is sewn on). They are measured in tools/regions.mts.
 */
export function placeOf(garmentUrl?: string): { centre: number; neck: number } | undefined {
  const name = /base-([a-z0-9-]+)\.jpg/.exec(garmentUrl ?? '')?.[1] ?? ''
  const photo = (regions as Record<string, { centre: number; neck?: number }>)[name]
  return photo?.neck === undefined ? undefined : { centre: photo.centre, neck: photo.neck }
}
