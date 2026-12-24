/**
 * Builds the garment silhouettes and the back views from the studio photographs.
 *
 *   npx tsx tools/masks.mts
 *
 * A silhouette (web/public/masks/<photo>.png, opaque where there is cloth) lets artwork run
 * to the edge of the garment and stop there. Back views are the same garment mirrored, with
 * the neck opening closed: there is no separate photograph of the back.
 */
import sharp from 'sharp'

const W = 1000
const H = 1150
const BASES = 'server/assets/bases/'

type Test = (r: number, g: number, b: number, x: number, y: number) => boolean
type Garment = {
  file: string
  back: string
  cloth: Test
  outline?: string
  /** Inside of the neck opening on the front: not cloth anyone prints on. */
  hole?: string
  /** What closes the neck on the back: the area, where its cloth is copied from, and the seams. */
  close: { area: string; from: { left: number; top: number; width: number; height: number }; to: { left: number; top: number }; seams: string; ink: string }
}

const GARMENTS: Garment[] = [
  {
    file: 'tee-white-front',
    back: 'tee-white-back',
    // White on pale grey cannot be told apart by colour alone, so the edge is traced.
    cloth: () => true,
    outline:
      'M399 304 L330 341 Q292 360 278 402 L186 596 Q184 608 194 616 L270 686 Q284 692 298 678 L312 640 L306 800 L286 1024 Q380 1036 470 1032 Q560 1048 632 1066 L642 900 L640 640 L690 708 Q696 714 706 710 L826 632 Q834 626 828 616 L726 418 Q706 372 668 350 L578 304 Q490 332 399 304 Z',
    hole: 'M409 300 Q424 384 490 391 Q552 388 568 300 Z',
    close: {
      area: 'M401 306 Q490 334 576 306 L590 330 Q570 414 490 414 Q408 408 388 330 Z',
      from: { left: 380, top: 416, width: 220, height: 124 },
      to: { left: 380, top: 296 },
      seams: 'M392 322 Q490 354 585 322 M394 326 Q490 358 583 326',
      ink: '#a9a3a0',
    },
  },
  {
    file: 'oversized-rose-front',
    back: 'oversized-rose-back',
    cloth: (r, g, b) => r - g > 22 && r - b > 14,
    hole: 'M462 311 Q505 325 560 284 Q548 342 510 352 Q474 346 462 311 Z',
    close: {
      area: 'M450 312 Q505 322 562 281 L580 300 Q560 380 505 378 Q452 372 438 324 Z',
      from: { left: 430, top: 384, width: 160, height: 110 },
      to: { left: 430, top: 276 },
      seams: 'M444 330 Q508 342 574 298 M446 334 Q508 346 575 302',
      ink: '#a4505c',
    },
  },
  {
    file: 'hoodie-mocha-front',
    back: 'hoodie-mocha-back',
    cloth: (r, _g, b) => r - b > 16,
    close: {
      area: 'M452 4 Q540 24 640 28 L640 60 L560 150 L520 150 L430 40 Z',
      from: { left: 420, top: 200, width: 230, height: 160 },
      to: { left: 420, top: 0 },
      seams: 'M545 20 Q540 80 541 136',
      ink: '#9a6f59',
    },
  },
]

async function mask(g: Garment, photo: Buffer): Promise<Buffer> {
  if (g.outline) {
    return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path d="${g.outline}" fill="#fff"/></svg>`))
      .png()
      .toBuffer()
  }
  const { data } = await sharp(photo).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const on = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) on[i] = g.cloth(data[i * 3], data[i * 3 + 1], data[i * 3 + 2], i % W, (i / W) | 0) ? 1 : 0
  // Keep the garment itself: the largest connected region, with its inner holes filled.
  const largest = (value: number, keepBorder: boolean) => {
    const seen = new Uint8Array(W * H)
    let best: number[] = []
    const border: number[] = []
    for (let s = 0; s < W * H; s++) {
      if (seen[s] || on[s] !== value) continue
      const region = [s]
      let edge = false
      seen[s] = 1
      for (let q = 0; q < region.length; q++) {
        const p = region[q], x = p % W, y = (p / W) | 0
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true
        for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
          if (n >= 0 && n < W * H && !seen[n] && on[n] === value) { seen[n] = 1; region.push(n) }
        }
      }
      if (keepBorder && edge) for (const p of region) border.push(p)
      if (region.length > best.length) best = region
    }
    return keepBorder ? border : best
  }
  const body = new Set(largest(1, false))
  for (let i = 0; i < W * H; i++) on[i] = body.has(i) ? 1 : 0
  const outside = largest(0, true)
  const alpha = Buffer.alloc(W * H, 255)
  for (const p of outside) alpha[p] = 0
  return sharp(alpha, { raw: { width: W, height: H, channels: 1 } }).blur(1.6).linear(2.4, -190).png().toBuffer()
}

const svg = (body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`)

async function closeNeck(g: Garment, photo: Buffer): Promise<Buffer> {
  const c = g.close
  // Copied upside down, so the folds carry on from the cloth just below.
  const patch = await sharp(photo).extract(c.from).flip().toBuffer()
  const layer = await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } })
    .composite([{ input: patch, left: c.to.left, top: c.to.top }])
    .png()
    .toBuffer()
  const shape = await sharp(svg(`<path d="${c.area}" fill="#fff"/>`)).blur(2).png().toBuffer()
  const cover = await sharp(layer).ensureAlpha().composite([{ input: shape, blend: 'dest-in' }]).png().toBuffer()
  const seams = await sharp(svg(`<path d="${c.seams}" fill="none" stroke="${c.ink}" stroke-width="1.6" opacity="0.75"/>`)).blur(0.5).png().toBuffer()
  return sharp(photo).composite([{ input: cover }, { input: seams }]).png().toBuffer()
}

async function save(name: string, m: Buffer, hole?: string): Promise<void> {
  const flat = await sharp(m).flatten({ background: '#000' }).composite(hole ? [{ input: svg(`<path d="${hole}" fill="#000"/>`) }] : []).png().toBuffer()
  const grey = await sharp(flat).extractChannel(0).raw().toBuffer()
  const rgba = Buffer.alloc(W * H * 4, 255)
  let x0 = W, x1 = 0, y0 = H, y1 = 0
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4 + 3] = grey[i]
    if (grey[i] > 128) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  }
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(`web/public/masks/base-${name}.png`)
  console.log(name, 'x', x0, x1, 'y', y0, y1)
}

for (const g of GARMENTS) {
  const photo = await sharp(BASES + g.file + '.jpg').resize(W, H, { fit: 'fill' }).png().toBuffer()
  await save(g.file, await mask(g, photo), g.hole)

  const closed = await closeNeck(g, photo)
  await save(g.back, await sharp(await mask(g, closed)).flop().png().toBuffer())
  await sharp(closed).flop().resize(1200, 1380, { fit: 'fill' }).jpeg({ quality: 88 }).toFile(BASES + g.back + '.jpg')
}
