/**
 * Which part of each garment photograph is a sleeve, the hood or the body, and where the cloth ends.
 *
 * Writes server/assets/regions.json (print files are cut into regions by it) and
 * web/src/lib/regions.json (the studio puts artwork on a sleeve by it).
 * Run after adding a photograph:  npx tsx tools/regions.mts [folder for pictures to look at]
 *
 * Stage units: the photograph is 1000 wide and 1150 high. The seams were measured by eye.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

type Point = [number, number]
type Region = 'LEFT_SLEEVE' | 'RIGHT_SLEEVE' | 'HOOD'
/** `centre` is the middle line of the body, `neck` the height of the collar seam (on a hoodie, where the hood is sewn on). */
interface Seams { mmPerUnit: number; seenLeft: Point[]; seenRight?: Point[]; hood?: Point[]; centre: number; neck?: number }

/** Cloth that art may run past the cut edge by, so that no white line shows at the hem. */
const BLEED_MM = 5

const mirror = (points: Point[]): Point[] => points.map(([x, y]) => [1000 - x, y])
const TEE = 720 / 755, ROSE = 760 / 751, MOCHA = 680 / 790, CLASSIC = 720 / 960, WIDE = 760 / 860, HOOD = 680 / 815

const teeLeft: Point[] = [[0, 300], [262, 330], [283, 370], [292, 440], [308, 600], [302, 705], [0, 705]]
const teeRight: Point[] = [[1000, 300], [690, 330], [668, 370], [655, 440], [638, 600], [655, 760], [1000, 760]]
const roseLeft: Point[] = [[0, 440], [365, 438], [390, 446], [372, 600], [362, 697], [0, 697]]
const roseRight: Point[] = [[1000, 380], [690, 382], [625, 392], [600, 520], [570, 690], [605, 725], [740, 690], [1000, 690]]
const mochaLeft: Point[] = [[0, 268], [170, 268], [207, 278], [195, 420], [152, 700], [146, 884], [200, 890], [200, 1150], [0, 1150]]
const mochaRight: Point[] = [[1000, 322], [845, 322], [822, 330], [830, 450], [842, 700], [835, 790], [805, 895], [755, 900], [755, 1150], [1000, 1150]]
const mochaHood: Point[] = [[300, 0], [330, 72], [380, 112], [470, 140], [570, 142], [660, 112], [705, 70], [720, 0]]
const classic: Point[] = [[0, 190], [170, 190], [190, 225], [235, 320], [255, 420], [260, 500], [260, 560], [0, 560]]
const wide: Point[] = [[0, 335], [198, 340], [284, 407], [281, 600], [276, 665], [0, 665]]
const hoodFront: Point[] = [[0, 350], [172, 353], [258, 425], [262, 640], [252, 760], [250, 880], [250, 980], [242, 1150], [0, 1150]]
const hoodBack: Point[] = [[0, 320], [152, 323], [248, 410], [250, 620], [242, 790], [240, 900], [250, 1000], [250, 1150], [0, 1150]]
const topFront: Point[] = [[200, 0], [290, 225], [430, 262], [500, 284], [570, 262], [710, 225], [800, 0]]
const topBack: Point[] = [[200, 0], [278, 185], [330, 252], [500, 346], [670, 252], [722, 185], [800, 0]]

const PHOTOS: Record<string, Seams> = {
  'tee-white-front': { mmPerUnit: TEE, seenLeft: teeLeft, seenRight: teeRight, centre: 478, neck: 400 },
  'tee-white-back': { mmPerUnit: TEE, seenLeft: mirror(teeRight), seenRight: mirror(teeLeft), centre: 522, neck: 345 },
  'oversized-rose-front': { mmPerUnit: ROSE, seenLeft: roseLeft, seenRight: roseRight, centre: 520, neck: 385 },
  'oversized-rose-back': { mmPerUnit: ROSE, seenLeft: mirror(roseRight), seenRight: mirror(roseLeft), centre: 480, neck: 340 },
  'hoodie-mocha-front': { mmPerUnit: MOCHA, seenLeft: mochaLeft, seenRight: mochaRight, hood: mochaHood, centre: 490, neck: 140 },
  'hoodie-mocha-back': { mmPerUnit: MOCHA, seenLeft: mirror(mochaRight), seenRight: mirror(mochaLeft), hood: mirror(mochaHood), centre: 510, neck: 140 },
}
for (const colour of ['grey', 'black', 'white']) for (const side of ['front', 'back']) PHOTOS['classic-' + colour + '-' + side] = { mmPerUnit: CLASSIC, seenLeft: classic, centre: 500, neck: side === 'front' ? 200 : 125 }
for (const colour of ['black', 'beige', 'white']) for (const side of ['front', 'back']) PHOTOS['wide-' + colour + '-' + side] = { mmPerUnit: WIDE, seenLeft: wide, centre: 500, neck: side === 'front' ? 232 : 172 }
for (const colour of ['black', 'cream']) {
  PHOTOS['hood-' + colour + '-front'] = { mmPerUnit: HOOD, seenLeft: hoodFront, hood: topFront, centre: 500, neck: 260 }
  PHOTOS['hood-' + colour + '-back'] = { mmPerUnit: HOOD, seenLeft: hoodBack, hood: topBack, centre: 500 }
}

const W = 500
const H = 575
const inside = (poly: Point[], x: number, y: number) => {
  let odd = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd
  }
  return odd
}

/** The outer edge of the largest piece of cloth, walked round pixel by pixel. */
function trace(on: Uint8Array): Point[] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] === 1
  const start = on.indexOf(1)
  const first: Point = [start % W, Math.floor(start / W)]
  // Corner walk with the cloth on the right hand.
  const points: Point[] = []
  let [x, y] = first
  let dir = 0 // 0 right, 1 down, 2 left, 3 up
  const step: Point[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  do {
    points.push([x, y])
    const aheadRight = [() => at(x, y), () => at(x - 1, y), () => at(x - 1, y - 1), () => at(x, y - 1)][dir]()
    const aheadLeft = [() => at(x, y - 1), () => at(x, y), () => at(x - 1, y), () => at(x - 1, y - 1)][dir]()
    if (aheadLeft) dir = (dir + 3) % 4
    else if (!aheadRight) dir = (dir + 1) % 4
    x += step[dir][0]
    y += step[dir][1]
  } while ((x !== first[0] || y !== first[1]) && points.length < 20000)
  return points
}

function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points
  const [a, b] = [points[0], points[points.length - 1]]
  let far = 0, index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const d = length
      ? Math.abs((b[0] - a[0]) * (a[1] - points[i][1]) - (a[0] - points[i][0]) * (b[1] - a[1])) / length
      : Math.hypot(points[i][0] - a[0], points[i][1] - a[1])
    if (d > far) [far, index] = [d, i]
  }
  if (far <= tolerance) return [a, b]
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)]
}

const server: Record<string, unknown> = {}
const web: Record<string, unknown> = {}
const look = process.argv[2]

for (const [name, seams] of Object.entries(PHOTOS)) {
  const { data } = await sharp(path.resolve('web/public/masks/base-' + name + '.png')).resize(W, H, { fit: 'fill' }).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
  const cloth = Uint8Array.from(data, (v) => Number(v > 127))
  // Grown by the bleed.
  const reach = BLEED_MM / seams.mmPerUnit / 2
  const r = Math.ceil(reach)
  const grown = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!cloth[y * W + x]) continue
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= reach * reach && x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H) grown[(y + dy) * W + x + dx] = 1
    }
  }
  const outline = simplify([...trace(grown), trace(grown)[0]], 1.2).slice(0, -1).map(([x, y]): Point => [x * 2, y * 2])

  const seen = { left: seams.seenLeft, right: seams.seenRight ?? mirror(seams.seenLeft) }
  const front = name.endsWith('front')
  // Left and right are those of the person wearing it: on the front photograph their left is on our right.
  const polys: Partial<Record<Region, Point[]>> = {
    LEFT_SLEEVE: front ? seen.right : seen.left,
    RIGHT_SLEEVE: front ? seen.left : seen.right,
    ...(seams.hood ? { HOOD: seams.hood } : {}),
  }

  const homes: Partial<Record<Region, { x: number; y: number; angle: number; width: number; cuff: number }>> = {}
  const turned = (h: { x: number; y: number; angle: number }, x: number, y: number) => {
    const r = (h.angle * Math.PI) / 180
    // How far down the arm from the middle of the sleeve.
    return -(x - h.x) * Math.sin(r) + (y - h.y) * Math.cos(r)
  }
  for (const region of ['LEFT_SLEEVE', 'RIGHT_SLEEVE'] as const) {
    const rows: Array<{ y: number; from: number; to: number }> = []
    for (let y = 0; y < H; y++) {
      let from = -1, to = -1
      for (let x = 0; x < W; x++) if (cloth[y * W + x] && inside(polys[region]!, x * 2 + 1, y * 2 + 1)) { if (from < 0) from = x; to = x }
      if (from >= 0) rows.push({ y: y * 2, from: from * 2, to: to * 2 })
    }
    const mean = (part: typeof rows) => {
      const n = part.reduce((s, q) => s + q.to - q.from, 0) || 1
      return { x: part.reduce((s, q) => s + ((q.from + q.to) / 2) * (q.to - q.from), 0) / n, y: part.reduce((s, q) => s + q.y * (q.to - q.from), 0) / n }
    }
    // On a long sleeve the upper arm; a short one all of it.
    const height = rows[rows.length - 1].y - rows[0].y
    const upper = height > 450 ? rows.filter((q) => q.y < rows[0].y + 330) : rows
    const middle = mean(upper)
    const [a, b] = [mean(upper.slice(0, Math.ceil(upper.length / 2))), mean(upper.slice(Math.floor(upper.length / 2)))]
    const angle = (Math.atan2(a.x - b.x, b.y - a.y) * 180) / Math.PI
    const row = rows.reduce((p, q) => (Math.abs(q.y - middle.y) < Math.abs(p.y - middle.y) ? q : p))
    homes[region] = { x: Math.round(middle.x), y: Math.round(middle.y), angle: Math.round(angle), width: Math.round((row.to - row.from) * Math.cos((angle * Math.PI) / 180)), cuff: 0 }
    // The cuff: where only the last hundredth of the sleeve lies further down.
    const down = rows.flatMap((q) => [turned(homes[region]!, q.from, q.y), turned(homes[region]!, (q.from + q.to) / 2, q.y), turned(homes[region]!, q.to, q.y)]).sort((p, q) => p - q)
    homes[region]!.cuff = Math.round(down[Math.floor(down.length * 0.95)])
  }

  server[name] = { mmPerUnit: Math.round(seams.mmPerUnit * 1e5) / 1e5, bleedMm: BLEED_MM, centre: seams.centre, neck: seams.neck, outline, regions: polys, homes }
  web[name] = { centre: seams.centre, neck: seams.neck, regions: polys, homes }

  if (look) {
    const draw = (p: Point[], colour: string) => '<polygon points="' + p.map((q) => q.join()).join(' ') + '" fill="' + colour + '" fill-opacity="0.3" stroke="' + colour + '" stroke-width="3"/>'
    const spots = Object.values(homes).map((h) => `<g transform="translate(${h!.x} ${h!.y}) rotate(${h!.angle})"><rect x="${-h!.width / 2}" y="-40" width="${h!.width}" height="80" fill="none" stroke="#f0f" stroke-width="4"/><path d="M0 -40V-80" stroke="#f0f" stroke-width="4"/></g>`)
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="575" viewBox="0 0 1000 1150">' + draw(outline, '#0c0').replace('0.3', '0') + draw(polys.LEFT_SLEEVE!, '#06f') + draw(polys.RIGHT_SLEEVE!, '#f30') + (polys.HOOD ? draw(polys.HOOD, '#a0a') : '') + spots.join('') + '</svg>'
    await fs.mkdir(look, { recursive: true })
    await sharp('server/assets/bases/' + name + '.jpg').resize(500, 575, { fit: 'fill' }).composite([{ input: Buffer.from(svg) }]).jpeg().toFile(path.join(look, name + '.jpg'))
  }
  console.log(name, outline.length, 'points', JSON.stringify(homes))
}

await fs.writeFile('server/assets/regions.json', JSON.stringify({ version: 1, stage: { width: 1000, height: 1150 }, photos: server }))
await fs.writeFile('web/src/lib/regions.json', JSON.stringify(web))
