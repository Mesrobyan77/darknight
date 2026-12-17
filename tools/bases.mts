/**
 * Downloads the garment base photographs the design studio is built on.
 *
 * Each entry is a real photograph of a person wearing a plain garment, picked by eye from
 * Pexels contact sheets. Files are cropped to 4:5 where needed and stored in
 * server/assets/bases together with their credits, so seeding works offline.
 *
 *   PEXELS_API_KEY=... tsx tools/bases.mts
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const OUT = path.resolve('server/assets/bases')
const key = process.env.PEXELS_API_KEY
if (!key) throw new Error('PEXELS_API_KEY is not set')

/** file name -> Pexels id. The name says what the photograph is for. */
const BASES: Record<string, number> = {
  'tee-white-front': 18257675,
  'oversized-rose-front': 9558761,
  'hoodie-mocha-front': 6786666,
}

/** Where to start the vertical crop, 0 = keep the top, 1 = keep the bottom. */
const CROP_TOP: Record<string, number> = {}
/** Hand-picked crops (fractions of the original) for photos that need a person's hand cropped out. */
const CROP_BOX: Record<string, { x0: number; x1: number; y0: number }> = {
  'hoodie-mocha-front': { x0: 0.0, x1: 1.0, y0: 1.0 },
}

await fs.mkdir(OUT, { recursive: true })
const meta: Record<string, unknown> = {}

for (const [name, id] of Object.entries(BASES)) {
  const res = await fetch('https://api.pexels.com/v1/photos/' + id, { headers: { Authorization: key } })
  if (!res.ok) throw new Error('Pexels ' + id + ' failed: ' + res.status)
  const photo = (await res.json()) as {
    width: number; height: number; url: string; photographer: string; photographer_url: string; alt: string
    src: { large2x: string; original: string }
  }
  const raw = Buffer.from(await (await fetch(CROP_BOX[name] ? photo.src.original : photo.src.large2x)).arrayBuffer())
  const img = sharp(raw).rotate()
  const m = await img.metadata()
  // Studio canvases are 4:5. Crop from the vertical centre of the frame only when wider.
  // The studio stage is 1000:1150. Crop to that exactly so percentage placements stay true.
  const W0 = m.width ?? 1, H0 = m.height ?? 1
  const targetRatio = 1000 / 1150
  let cw = W0, ch = H0
  if (W0 / H0 > targetRatio) cw = Math.round(H0 * targetRatio)
  else ch = Math.round(W0 / targetRatio)
  let left = Math.round((W0 - cw) / 2)
  let top = Math.round((H0 - ch) * (CROP_TOP[name] ?? 0.35))
  const box = CROP_BOX[name]
  if (box) {
    cw = Math.round((box.x1 - box.x0) * W0)
    ch = Math.round(cw / targetRatio)
    left = Math.round(box.x0 * W0)
    top = Math.min(Math.round(box.y0 * H0), H0 - ch)
  }
  let buf: Buffer
  if (!box && H0 / W0 > 1 / targetRatio) {
    // Tall portrait: keep the WHOLE garment. Fit the full frame by height, fill the sides from a blurred copy.
    const OW = 1200, OH = 1380
    const bg = await sharp(raw).rotate().resize(OW, OH, { fit: 'cover' }).blur(40).modulate({ brightness: 1.0 }).toBuffer()
    const fg = await sharp(raw).rotate().resize({ height: OH }).toBuffer()
    const fm = await sharp(fg).metadata()
    // Feather the left/right seam so the blurred fill melts into the photograph.
    const fw = fm.width ?? OW
    const mask = Buffer.from(`<svg width="${fw}" height="${OH}"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset="0.06" stop-color="#fff"/><stop offset="0.94" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`)
    const fgMasked = await sharp(fg).ensureAlpha().composite([{ input: await sharp(mask).png().toBuffer(), blend: 'dest-in' }]).png().toBuffer()
    buf = await sharp(bg).composite([{ input: fgMasked, left: Math.round((OW - fw) / 2), top: 0 }]).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
  } else {
    const pipeline = img.extract({ left, top, width: cw, height: ch })
    buf = await pipeline.resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
  }
  await fs.writeFile(path.join(OUT, name + '.jpg'), buf)
  const out = await sharp(buf).metadata()
  meta[name] = {
    id,
    file: name + '.jpg',
    width: out.width,
    height: out.height,
    photographer: photo.photographer,
    photographerUrl: photo.photographer_url,
    sourceUrl: photo.url,
    alt: photo.alt || '',
  }
  console.log(name, out.width + 'x' + out.height)
}
await fs.writeFile(path.join(OUT, 'bases.json'), JSON.stringify(meta, null, 2) + '\n')
