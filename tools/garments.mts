/**
 * Prepares the owner's flat garment pictures for the studio: the same frame for every colour and
 * side of a garment, its silhouette, and a cut-out for the home page.
 *
 *   npx tsx tools/garments.mts <folder with 01.png … 12.png and 37.png … 40.png>
 *
 * All pictures of one garment are brought to the same height and centre, so its colours share one
 * print area and a design does not move when the colour or the side changes. The boxes printed at
 * the end belong in server/src/seed/bases.ts.
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const sharp = createRequire(path.join(root, 'server/package.json'))('sharp')
const from = process.argv[2]
if (!from) throw new Error('Give the folder with the pictures')

const W = 1000
const H = 1150
/** The photograph is kept a little larger than the stage it is measured on. */
const K = 1.2

/** Where the garment is put on the stage: its height and the middle of its box. */
const FRAME = { tee: 960, wide: 860, hood: 1040 }
/** The widest its first colours came out: a wider one would stick out of the shared print box. */
const WIDEST = { tee: 855, wide: 843, hood: 875 }
/** Inside of the neck or hood on the front, on the stage: not cloth anyone prints on. */
const HOLE: Record<string, string> = {
  tee: 'M398 88 L400 100 C412 150 455 173 501 173 C548 173 590 150 602 100 L604 88 Z',
  wide: 'M413 140 L416 150 C426 186 458 205 501 205 C544 205 578 186 588 150 L591 140 Z',
  hood: 'M338 112 C350 90 420 78 505 78 C590 78 655 90 664 112 C640 150 560 205 505 240 C450 205 365 150 338 112 Z',
}
const PICTURES: Array<{ n: string; name: string; kind: keyof typeof FRAME; tolerance?: number; warmer?: number }> = [
  { n: '01', name: 'classic-black-front', kind: 'tee', tolerance: 60 },
  { n: '02', name: 'classic-black-back', kind: 'tee', tolerance: 60 },
  { n: '03', name: 'classic-grey-front', kind: 'tee', tolerance: 26 },
  { n: '04', name: 'classic-grey-back', kind: 'tee', tolerance: 26 },
  { n: '05', name: 'wide-black-front', kind: 'wide', tolerance: 60 },
  { n: '06', name: 'wide-black-back', kind: 'wide', tolerance: 60 },
  { n: '07', name: 'wide-beige-front', kind: 'wide', tolerance: 26 },
  { n: '08', name: 'wide-beige-back', kind: 'wide', tolerance: 26 },
  { n: '09', name: 'hood-black-front', kind: 'hood', tolerance: 60 },
  { n: '10', name: 'hood-black-back', kind: 'hood', tolerance: 60 },
  { n: '11', name: 'hood-cream-front', kind: 'hood', tolerance: 13 },
  { n: '12', name: 'hood-cream-back', kind: 'hood', tolerance: 13 },
  // The folds of white cloth are as bright as the ground, but the ground is a little warmer.
  { n: '37', name: 'classic-white-front', kind: 'tee', warmer: 3 },
  { n: '38', name: 'classic-white-back', kind: 'tee', warmer: 3 },
  { n: '39', name: 'wide-white-front', kind: 'wide', warmer: 4 },
  { n: '40', name: 'wide-white-back', kind: 'wide', warmer: 4 },
]

/** Everything reachable from the frame without crossing the garment's edge is background. */
function silhouette(px: Buffer, w: number, h: number, { tolerance = 0, warmer }: { tolerance?: number; warmer?: number }): Uint8Array {
  // The ground is almost flat; its colour is read along the top and both sides.
  const ground = [0, 1, 2].map((c) => {
    const v: number[] = []
    for (let x = 0; x < w; x += 7) v.push(px[(x + 3 * w) * 3 + c])
    for (let y = 0; y < h; y += 7) v.push(px[(y * w + 3) * 3 + c], px[(y * w + w - 4) * 3 + c])
    return v.sort((a, b) => a - b)[v.length >> 1]
  })
  const apart = (i: number) => {
    const d = [0, 1, 2].map((c) => px[i * 3 + c] - ground[c])
    // A change of tint tells pale cloth from pale ground better than brightness does.
    return Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])) + 1.5 * (Math.max(...d) - Math.min(...d))
  }
  const isGround = (i: number) => (warmer === undefined ? apart(i) < tolerance : px[i * 3] + px[i * 3 + 1] - 2 * px[i * 3 + 2] >= warmer)
  const out = new Uint8Array(w * h)
  const queue: number[] = []
  const visit = (i: number) => { if (!out[i] && isGround(i)) { out[i] = 1; queue.push(i) } }
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1) }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q], x = i % w
    if (x > 0) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
  }
  // The garment is the largest piece that is left; specks on the ground are not.
  const seen = new Uint8Array(w * h)
  let best: number[] = []
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || out[s]) continue
    const piece = [s]
    seen[s] = 1
    for (let q = 0; q < piece.length; q++) {
      const i = piece[q], x = i % w
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && !seen[n] && !out[n]) { seen[n] = 1; piece.push(n) }
    }
    if (piece.length > best.length) best = piece
  }
  const on = new Uint8Array(w * h)
  for (const i of best) on[i] = 255
  return on
}

const boxes: Record<string, number[]> = {}
for (const p of PICTURES) {
  const file = path.join(from, p.n + '.png')
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = info.width, h = info.height
  // Tint is read from a slightly blurred picture: single pixels carry too much noise for it.
  const read = p.warmer === undefined ? data : await sharp(file).removeAlpha().blur(2).raw().toBuffer()
  let on = silhouette(read, w, h, p)
  // Tint is stored in coarse blocks, which leaves the edge wavy: smooth it.
  if (p.warmer !== undefined) on = new Uint8Array(await sharp(Buffer.from(on), { raw: { width: w, height: h, channels: 1 } }).blur(5).threshold(128).extractChannel(0).raw().toBuffer())
  let x0 = w, x1 = 0, y0 = h, y1 = 0
  for (let i = 0; i < w * h; i++) if (on[i]) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }

  // Stage pixels per picture pixel, and where the picture's corner lands on the stage.
  const scale = Math.min(FRAME[p.kind] / (y1 - y0), WIDEST[p.kind] / (x1 - x0))
  const left = W / 2 - ((x0 + x1) / 2) * scale
  const top = H / 2 - ((y0 + y1) / 2) * scale
  /** Lays a picture on the stage at `k` times its size, its edge carried outwards where it is too small. */
  const lay = async (input: unknown, k: number, extend: 'copy' | 'background') => {
    const sw = Math.round(w * scale * k), sh = Math.round(h * scale * k)
    const l = Math.round(left * k), t = Math.round(top * k), fw = Math.round(W * k), fh = Math.round(H * k)
    const pad = { left: Math.max(0, l), top: Math.max(0, t), right: Math.max(0, fw - l - sw), bottom: Math.max(0, fh - t - sh) }
    const wide = await sharp(input as Buffer).resize(sw, sh, { fit: 'fill' }).extend({ ...pad, extendWith: extend, background: '#000' }).png().toBuffer()
    return sharp(wide).extract({ left: Math.max(0, -l), top: Math.max(0, -t), width: fw, height: fh }).png().toBuffer()
  }

  const photo = await lay(file, K, 'copy')
  await sharp(photo).jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(root, 'server/assets/bases', p.name + '.jpg'))

  const flat = await sharp(Buffer.from(on), { raw: { width: w, height: h, channels: 1 } }).png().toBuffer()
  // Drawn in by about a pixel, so no line of the ground shows along the edge.
  const soft = (b: Buffer) => sharp(b).extractChannel(0).blur(1.4).linear(2.2, -190).raw().toBuffer()
  const alphaOf = async (k: number, hole?: string) => {
    let m = await lay(flat, k, 'background')
    const size = { width: Math.round(W * k), height: Math.round(H * k) }
    if (hole) m = await sharp(m).toColourspace('srgb').composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${W} ${H}"><path d="${hole}"/></svg>`) }]).png().toBuffer()
    return { raw: await soft(m), ...size }
  }

  const front = p.name.endsWith('front')
  const stencil = ({ raw, width, height }: { raw: Buffer; width: number; height: number }) => {
    const rgba = Buffer.alloc(width * height * 4, 255)
    for (let i = 0; i < width * height; i++) rgba[i * 4 + 3] = raw[i]
    return sharp(rgba, { raw: { width, height, channels: 4 } })
  }
  await stencil(await alphaOf(1, front ? HOLE[p.kind] : '')).png({ compressionLevel: 9 }).toFile(path.join(root, 'web/public/masks/base-' + p.name + '.png'))

  const box = [x0 * scale + left, y0 * scale + top, x1 * scale + left, y1 * scale + top].map(Math.round)
  boxes[p.name] = box
  const whole = await alphaOf(K)
  const cut = await sharp(photo).ensureAlpha().composite([{ input: await stencil(whole).png().toBuffer(), blend: 'dest-in' }]).png().toBuffer()
  const [l, t, r, b] = box
  await sharp(cut)
    .extract({ left: Math.round(l * K), top: Math.round(t * K), width: Math.round((r - l) * K), height: Math.round((b - t) * K) })
    .resize({ width: 1000, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(path.join(root, 'web/public/cutouts', p.name + '.webp'))
  console.log(p.name, 'box', box.join(' '), 'size', r - l, b - t)
}
