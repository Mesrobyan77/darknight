/** Cuts the studio garments out of their photographs for the storefront. Run: npx tsx tools/cutouts.mts */
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const sharp = createRequire(path.join(root, 'server/package.json'))('sharp')
const BOX: Record<string, [number, number, number, number]> = {
  'tee-white-front': [186, 304, 831, 1066],
  'tee-white-back': [169, 304, 814, 1066],
  'oversized-rose-front': [331, 278, 738, 1030],
  'oversized-rose-back': [262, 278, 669, 1030],
  'hoodie-mocha-front': [71, 1, 897, 1012],
  'hoodie-mocha-back': [103, 1, 929, 1012],
}
const out = path.join(root, 'web/public/cutouts')
mkdirSync(out, { recursive: true })

const open = (name: string, size: { width: number; height: number }, dim = 1) =>
  sharp(path.join(root, 'server/assets/bases', name + '.jpg')).resize(size.width, size.height, { fit: 'fill' }).modulate({ brightness: dim }).ensureAlpha()
const maskOf = (name: string, size: { width: number; height: number }) =>
  sharp(path.join(root, 'web/public/masks/base-' + name + '.png')).resize(size.width, size.height).png().toBuffer()

for (const [name, [left, top, right, bottom]] of Object.entries(BOX)) {
  const photo = path.join(root, 'server/assets/bases', name + '.jpg')
  const meta = await sharp(photo).metadata()
  const scale = Math.min(meta.width! / 1000, 2)
  const size = { width: Math.round(1000 * scale), height: Math.round(1150 * scale) }
  let cut = await open(name, size).composite([{ input: await maskOf(name, size), blend: 'dest-in' }]).png().toBuffer()
  if (name.startsWith('tee') && name.endsWith('front')) {
    // The back view is this photo mirrored with a closed neck, so it fills the open collar from behind.
    const back = name.replace('front', 'back')
    const inside = await open(back, size, 0.84).composite([{ input: await maskOf(back, size), blend: 'dest-in' }]).png().toBuffer()
    cut = await sharp(await sharp(inside).flop().png().toBuffer()).composite([{ input: cut }]).png().toBuffer()
  }
  const info = await sharp(cut)
    .extract({ left: Math.round(left * scale), top: Math.round(top * scale), width: Math.round((right - left) * scale), height: Math.round((bottom - top) * scale) })
    .resize({ width: 1000, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(path.join(out, name + '.webp'))
  console.log(name, info.width, info.height, info.size)
}
