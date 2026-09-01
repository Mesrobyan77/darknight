import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { renderGarment, type GarmentKind, type View } from '../seed/garments.js'

/**
 * Renders a contact sheet of every garment/colour combination.
 *
 * Used while tuning the mockup geometry: `npm run preview:garments -w server`.
 */
const SPECS: Array<[GarmentKind, View, string]> = [
  ['tee', 'FRONT', '#0b0b0b'],
  ['tee', 'BACK', '#ece7dd'],
  ['oversized', 'FRONT', '#5b6472'],
  ['hoodie', 'FRONT', '#3a3a3c'],
  ['hoodie', 'BACK', '#0b0b0b'],
  ['sweatshirt', 'FRONT', '#cbbfae'],
]

const TILE_W = 300
const TILE_H = 345
const COLS = 3

async function main(): Promise<void> {
  const tiles: Buffer[] = []
  for (const [kind, view, colorHex] of SPECS) {
    const svg = renderGarment({ kind, view, colorHex })
    tiles.push(
      await sharp(Buffer.from(svg))
        .resize(TILE_W, TILE_H, { fit: 'contain', background: '#151515' })
        .flatten({ background: '#151515' })
        .png()
        .toBuffer(),
    )
  }

  const rows = Math.ceil(tiles.length / COLS)
  const sheet = await sharp({
    create: { width: TILE_W * COLS, height: TILE_H * rows, channels: 3, background: '#151515' },
  })
    .composite(tiles.map((input, i) => ({ input, left: (i % COLS) * TILE_W, top: Math.floor(i / COLS) * TILE_H })))
    .png()
    .toBuffer()

  const out = process.argv[2] ?? path.resolve(process.cwd(), 'garment-preview.png')
  fs.writeFileSync(out, sheet)
  console.log('wrote ' + out)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
