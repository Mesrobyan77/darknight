import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

async function main() {
  const dir = 'server/assets/sheet'
  const manifest = JSON.parse(await fs.readFile(path.join(dir, 'sheet.json'), 'utf8'))
  const tiles: Array<{ file: string; row: number; column: number; avgColor: string }> = manifest.tiles

  const from = Number(process.argv[2] ?? 1)
  const to = Number(process.argv[3] ?? 5)
  const selected = tiles.filter((t) => t.row >= from && t.row <= to)

  const cols = 13
  const tile = 230
  const label = 22
  const rows = Math.ceil(selected.length / cols)

  const composites: sharp.OverlayOptions[] = []
  const labels: string[] = []
  const width = cols * tile
  const height = rows * (tile + label)
  labels.push('<rect width="' + width + '" height="' + height + '" fill="#1a1a1a"/>')

  for (const [i, t] of selected.entries()) {
    const left = (i % cols) * tile
    const top = Math.floor(i / cols) * (tile + label)
    const buf = await sharp(path.join(dir, t.file)).resize(tile, tile).png().toBuffer()
    composites.push({ input: buf, left, top })
    labels.push(
      '<text x="' + (left + 4) + '" y="' + (top + tile + 16) + '" font-family="monospace" font-size="15" fill="#e8e2d9">' +
        'r' + t.row + 'c' + t.column + '</text>',
    )
  }

  const bg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' + labels.join('') + '</svg>')
  const out = '.pexels-cache/sliced-' + from + '-' + to + '.png'
  await sharp(bg).composite(composites).png().toFile(out)
  console.log(out + '  ' + selected.length + ' tiles  ' + width + 'x' + height)
}

main()
