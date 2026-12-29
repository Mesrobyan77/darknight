/**
 * Two points on each garment photograph the print shop measures from, on the studio's
 * 1000 x 1150 stage: the middle line of the body and the height of the collar seam
 * (on a hoodie, where the hood is sewn on). Measured by eye on the photographs.
 */
const PLACES: Array<[RegExp, { centre: number; neck: number }]> = [
  [/^tee-white-front$/, { centre: 478, neck: 400 }],
  [/^tee-white-back$/, { centre: 522, neck: 345 }],
  [/^oversized-rose-front$/, { centre: 520, neck: 385 }],
  [/^oversized-rose-back$/, { centre: 480, neck: 340 }],
  [/^hoodie-mocha-front$/, { centre: 490, neck: 140 }],
  [/^hoodie-mocha-back$/, { centre: 510, neck: 140 }],
  [/^classic-\w+-front$/, { centre: 500, neck: 200 }],
  [/^classic-\w+-back$/, { centre: 500, neck: 125 }],
  [/^wide-\w+-front$/, { centre: 500, neck: 232 }],
  [/^wide-\w+-back$/, { centre: 500, neck: 172 }],
  [/^hood-\w+-front$/, { centre: 500, neck: 260 }],
]

export function placeOf(garmentUrl?: string) {
  const name = /base-([a-z0-9-]+)\.jpg/.exec(garmentUrl ?? '')?.[1] ?? ''
  return PLACES.find(([pattern]) => pattern.test(name))?.[1]
}
