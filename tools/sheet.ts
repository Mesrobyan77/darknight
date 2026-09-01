/**
 * Cuts a contact-sheet image into one file per garment.
 *
 * Retail sheets arrive as a single grid of products on a white ground. This finds the real
 * gutters between cells rather than assuming an even division — sheets are routinely
 * cropped unevenly at the edges — then trims each cell down to the garment itself and pads
 * it back out to a square, so every garment carries the same visual weight in the grid.
 *
 * Usage:
 *   tsx tools/sheet.ts <sheet.jpg> --cols 13 --rows 5 [--out server/assets/sheet] [--size 1200]
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const args = process.argv.slice(2)
const src = args[0]
const flag = (name: string, fallback: number): number => {
  const i = args.indexOf('--' + name)
  return i === -1 ? fallback : Number(args[i + 1])
}
const text = (name: string, fallback: string): string => {
  const i = args.indexOf('--' + name)
  return i === -1 ? fallback : args[i + 1]
}

if (!src) {
  console.error('Usage: tsx tools/sheet.ts <sheet.jpg> --cols N --rows N [--out DIR] [--size PX]')
  process.exit(1)
}

const COLS = flag('cols', 13)
const ROWS = flag('rows', 5)
/**
 * Output edge length, or 0 to keep each garment at the resolution the sheet actually holds.
 *
 * Native is the default on purpose. Writing these at display size bakes in an upscale —
 * on a 1024px sheet that is around 630 KB of interpolated pixels per garment and forty
 * megabytes across the set, none of it carrying any detail the source did not have. The
 * stored file stays the real thing; the seed enlarges to display size when it publishes.
 */
const SIZE = flag('size', 0)
const OUT = text('out', 'server/assets/sheet')
/** Greyscale value at or above which a pixel counts as background rather than garment. */
const WHITE = flag('white', 236)
/** Fraction of the tile the garment occupies; the rest is margin. */
const INSET = 0.88

/**
 * Colour the studio background is normalised to.
 *
 * Sheets arrive on an uneven near-white that shows up as a bright rectangle against a dark
 * interface. Repainting it to one exact value lets the page put the same colour behind the
 * image, so the photograph reads as a product tile rather than a pasted-in white box.
 */
const GROUND = text('bg', 'f2f0eb')
const groundRgb = {
  r: parseInt(GROUND.slice(0, 2), 16),
  g: parseInt(GROUND.slice(2, 4), 16),
  b: parseInt(GROUND.slice(4, 6), 16),
}
/** Luminance at or above which a near-neutral pixel is treated as studio background. */
const GROUND_CUT = flag('groundcut', 232)
/** Channel spread above which a pixel is coloured enough to be garment, not background. */
const NEUTRAL = flag('neutral', 20)

interface Bounds { left: number; top: number; width: number; height: number }

/**
 * Derives cell boundaries along one axis.
 *
 * Lines that are entirely background are gutters; the centre of each gutter band is a
 * boundary. A garment that touches a gutter hides it, so when fewer boundaries are found
 * than the grid needs, the widest spans are subdivided evenly until the count is right.
 */
function boundaries(isGutter: boolean[], expected: number): number[] {
  const bands: Array<[number, number]> = []
  let start = -1
  isGutter.forEach((gutter, i) => {
    if (gutter) { if (start === -1) start = i }
    else if (start !== -1) { bands.push([start, i - 1]); start = -1 }
  })
  if (start !== -1) bands.push([start, isGutter.length - 1])

  const found = new Set<number>([0, isGutter.length])
  for (const [from, to] of bands) {
    // Edge bands are the sheet's own margin, not a boundary between two cells.
    if (from === 0) { found.add(to + 1); continue }
    if (to === isGutter.length - 1) { found.add(from); continue }
    found.add(Math.round((from + to) / 2))
  }

  let edges = [...found].sort((a, b) => a - b)

  while (edges.length > expected + 1) {
    // Two boundaries closer together than a plausible cell are one gutter seen twice.
    let closest = 1
    for (let i = 1; i < edges.length; i++) {
      if (edges[i] - edges[i - 1] < edges[closest] - edges[closest - 1]) closest = i
    }
    edges.splice(closest, 1)
  }

  while (edges.length < expected + 1) {
    let widest = 1
    for (let i = 1; i < edges.length; i++) {
      if (edges[i] - edges[i - 1] > edges[widest] - edges[widest - 1]) widest = i
    }
    edges.splice(widest, 0, Math.round((edges[widest - 1] + edges[widest]) / 2))
  }

  return edges
}

/** Shrinks a cell to the garment inside it, so slim knitwear and wide parkas both sit tight. */
function trimToContent(grey: Buffer, width: number, cell: Bounds): Bounds | null {
  let minX = cell.left + cell.width
  let maxX = cell.left - 1
  let minY = cell.top + cell.height
  let maxY = cell.top - 1

  for (let y = cell.top; y < cell.top + cell.height; y++) {
    for (let x = cell.left; x < cell.left + cell.width; x++) {
      if (grey[y * width + x] < WHITE) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < minX || maxY < minY) return null
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

async function main() {
  const meta = await sharp(src).metadata()
  const width = meta.width ?? 0
  const height = meta.height ?? 0
  if (!width || !height) throw new Error('Could not read the sheet dimensions')

  const { data: grey } = await sharp(src).greyscale().raw().toBuffer({ resolveWithObject: true })

  const columnIsGutter: boolean[] = []
  for (let x = 0; x < width; x++) {
    let gutter = true
    for (let y = 0; y < height && gutter; y++) if (grey[y * width + x] < WHITE) gutter = false
    columnIsGutter.push(gutter)
  }
  const rowIsGutter: boolean[] = []
  for (let y = 0; y < height; y++) {
    let gutter = true
    for (let x = 0; x < width && gutter; x++) if (grey[y * width + x] < WHITE) gutter = false
    rowIsGutter.push(gutter)
  }

  const xEdges = boundaries(columnIsGutter, COLS)
  const yEdges = boundaries(rowIsGutter, ROWS)

  await fs.mkdir(OUT, { recursive: true })

  const manifest: Array<{ file: string; row: number; column: number; avgColor: string; nativeWidth: number; nativeHeight: number }> = []
  let empty = 0

  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLS; column++) {
      const cell: Bounds = {
        left: xEdges[column],
        top: yEdges[row],
        width: xEdges[column + 1] - xEdges[column],
        height: yEdges[row + 1] - yEdges[row],
      }

      const content = trimToContent(grey, width, cell)
      if (!content || content.width < cell.width * 0.25 || content.height < cell.height * 0.25) {
        empty++
        continue
      }

      const file = 'garment-r' + (row + 1) + 'c' + String(column + 1).padStart(2, '0') + '.png'

      // Only the trimmed content is ever extracted, so a neighbouring garment can never
      // bleed in. Margin is added afterwards as flat canvas, not as extra source.
      const cropped = sharp(src).extract(content)
      const stats = await cropped.clone().stats()
      const [r, g, b] = stats.channels.slice(0, 3).map((c) => Math.round(c.mean))

      // Repaint the studio background before upscaling, so the interpolation blends the
      // garment's edge into the final ground rather than into the original white.
      const { data: pixels, info } = await cropped
        .clone()
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })

      for (let i = 0; i < pixels.length; i += info.channels) {
        const pr = pixels[i]
        const pg = pixels[i + 1]
        const pb = pixels[i + 2]
        const spread = Math.max(pr, pg, pb) - Math.min(pr, pg, pb)
        const luminance = 0.299 * pr + 0.587 * pg + 0.114 * pb
        if (luminance >= GROUND_CUT && spread <= NEUTRAL) {
          pixels[i] = groundRgb.r
          pixels[i + 1] = groundRgb.g
          pixels[i + 2] = groundRgb.b
        }
      }

      // At native size the garment is placed as-is on a square canvas; at an explicit size
      // it is scaled to fit first. Either way the margin is canvas, never extra source.
      const side = SIZE > 0 ? SIZE : Math.round(Math.max(content.width, content.height) / INSET)
      const inner = Math.round(side * INSET)

      const body =
        SIZE > 0
          ? await sharp(pixels, { raw: { width: info.width, height: info.height, channels: info.channels } })
              .resize(inner, inner, { fit: 'inside', kernel: 'lanczos3' })
              .png()
              .toBuffer()
          : await sharp(pixels, { raw: { width: info.width, height: info.height, channels: info.channels } })
              .png()
              .toBuffer()

      const bodyMeta = await sharp(body).metadata()

      await sharp({
        create: { width: side, height: side, channels: 3, background: groundRgb },
      })
        .composite([
          {
            input: body,
            left: Math.round((side - (bodyMeta.width ?? inner)) / 2),
            top: Math.round((side - (bodyMeta.height ?? inner)) / 2),
          },
        ])
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT, file))

      manifest.push({
        file,
        row: row + 1,
        column: column + 1,
        avgColor: '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''),
        nativeWidth: content.width,
        nativeHeight: content.height,
      })
    }
  }

  await fs.writeFile(
    path.join(OUT, 'sheet.json'),
    JSON.stringify({ source: path.basename(src), cols: COLS, rows: ROWS, ground: '#' + GROUND, xEdges, yEdges, tiles: manifest }, null, 2),
  )

  const native = Math.round(manifest.reduce((sum, t) => sum + t.nativeWidth, 0) / Math.max(manifest.length, 1))
  console.log(manifest.length + ' garments written to ' + OUT + (empty ? ' (' + empty + ' empty cells skipped)' : ''))
  console.log('column edges: ' + xEdges.join(' '))
  console.log('row edges:    ' + yEdges.join(' '))
  console.log('average garment width in the source: ' + native + ' px, output ' + (SIZE > 0 ? SIZE + 'x' + SIZE : 'native'))
  if (native < 400) {
    console.log('\n  NOTE: the source garments are only ~' + native + ' px wide.')
    console.log('  Upscaling cannot invent detail, so these will look soft at product-card size.')
  }
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})
