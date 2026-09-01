/**
 * Pexels harvesting and curation tool.
 *
 * Catalogue photography is not fetched at seed time. A live search returns different
 * results every run, and roughly a third of them are wrong — a pink hoodie for "black
 * hoodie", a stock photo of a laptop for "studio rail". Instead:
 *
 *   1. `harvest` runs the searches and builds labelled contact sheets.
 *   2. A human (or Claude, looking at the sheet) picks the photo ids that are actually
 *      on brand and writes them into server/src/seed/photos.ts.
 *   3. `sync` downloads exactly those ids into server/assets/catalogue/, committed
 *      alongside the fonts.
 *
 * The seed then reads from disk. It needs no API key, no network, and produces the same
 * catalogue every time.
 *
 * Usage:
 *   tsx tools/pexels.ts harvest [--only hoodie]
 *   tsx tools/pexels.ts sync [--force]
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = path.join(ROOT, '.pexels-cache')
const ASSETS = path.join(ROOT, 'server', 'assets', 'catalogue')

/** Read the key from the environment or server/.env, without pulling in a dependency. */
async function apiKey(): Promise<string> {
  if (process.env.PEXELS_API_KEY) return process.env.PEXELS_API_KEY
  try {
    const raw = await fs.readFile(path.join(ROOT, 'server', '.env'), 'utf8')
    const line = raw.split(/\r?\n/).find((l) => l.trim().startsWith('PEXELS_API_KEY='))
    if (line) return line.slice(line.indexOf('=') + 1).trim()
  } catch {
    /* No .env file; fall through to the error below. */
  }
  throw new Error('PEXELS_API_KEY is not set. Add it to server/.env.')
}

export interface PexelsPhoto {
  id: number
  width: number
  height: number
  url: string
  photographer: string
  photographer_url: string
  avg_color: string
  alt: string
  src: Record<string, string>
}

interface HarvestQuery {
  /** Contact sheet this query belongs to. */
  sheet: string
  /** Row label inside the sheet. */
  slot: string
  query: string
  /** Pexels colour filter: a named colour or a hex value. */
  color?: string
  orientation?: 'portrait' | 'landscape' | 'square'
  perPage?: number
}

/**
 * The searches worth running.
 *
 * Queries are deliberately over-specified ("man wearing plain black hoodie studio") because
 * a short query returns lifestyle noise, and the whole point of the contact sheet is to
 * keep the noise out of the catalogue.
 */
const QUERIES: HarvestQuery[] = [
  // Hoodies
  { sheet: 'hoodie', slot: 'BLACK', query: 'plain black hoodie streetwear studio portrait', color: 'black' },
  { sheet: 'hoodie', slot: 'CHARCOAL', query: 'dark grey hoodie streetwear portrait', color: 'gray' },
  { sheet: 'hoodie', slot: 'SLATE', query: 'grey blue hoodie model streetwear' },
  { sheet: 'hoodie', slot: 'BONE', query: 'cream white hoodie streetwear portrait', color: 'white' },

  // Tees
  { sheet: 'tee', slot: 'BLACK', query: 'plain black t-shirt streetwear studio portrait', color: 'black' },
  { sheet: 'tee', slot: 'BONE', query: 'plain white t-shirt studio portrait', color: 'white' },
  { sheet: 'tee', slot: 'CHARCOAL', query: 'dark grey t-shirt model studio', color: 'gray' },
  { sheet: 'tee', slot: 'SLATE', query: 'grey blue t-shirt model portrait' },

  // Oversized
  { sheet: 'oversized', slot: 'BLACK', query: 'oversized black tee streetwear fashion portrait', color: 'black' },
  { sheet: 'oversized', slot: 'BONE', query: 'oversized white tee streetwear fashion', color: 'white' },
  { sheet: 'oversized', slot: 'BEIGE', query: 'beige oversized t-shirt streetwear fashion' },
  { sheet: 'oversized', slot: 'SLATE', query: 'grey oversized t-shirt streetwear model' },

  // Sweatshirts
  { sheet: 'sweatshirt', slot: 'BLACK', query: 'black crewneck sweatshirt studio portrait', color: 'black' },
  { sheet: 'sweatshirt', slot: 'CHARCOAL', query: 'grey crewneck sweatshirt portrait', color: 'gray' },
  { sheet: 'sweatshirt', slot: 'BEIGE', query: 'beige sweatshirt fashion portrait' },
  { sheet: 'sweatshirt', slot: 'BONE', query: 'cream sweatshirt minimal fashion portrait', color: 'white' },
  { sheet: 'sweatshirt', slot: 'SLATE', query: 'grey blue sweatshirt model' },

  // Editorial: hero, category tiles, story page
  { sheet: 'editorial', slot: 'HERO', query: 'dark streetwear fashion editorial moody', orientation: 'landscape' },
  { sheet: 'editorial', slot: 'STUDIO', query: 'screen printing workshop apparel', orientation: 'landscape' },
  { sheet: 'editorial', slot: 'PRINT', query: 'screen print t-shirt production close up', orientation: 'landscape' },
  { sheet: 'editorial', slot: 'FABRIC', query: 'black cotton fabric texture close up', orientation: 'landscape' },
  { sheet: 'editorial', slot: 'RAIL', query: 'clothing rail dark minimal store', orientation: 'portrait' },
  { sheet: 'editorial', slot: 'CITY', query: 'yerevan armenia street night', orientation: 'landscape' },
]

const flag = (name: string): string | null => {
  const i = process.argv.indexOf('--' + name)
  return i === -1 ? null : process.argv[i + 1]
}
const has = (name: string): boolean => process.argv.includes('--' + name)

async function search(query: HarvestQuery, key: string): Promise<PexelsPhoto[]> {
  const params = new URLSearchParams({
    query: query.query,
    per_page: String(query.perPage ?? 10),
    orientation: query.orientation ?? 'portrait',
  })
  if (query.color) params.set('color', query.color)

  const res = await fetch('https://api.pexels.com/v1/search?' + params.toString(), {
    headers: { Authorization: key },
  })
  if (!res.ok) throw new Error('Pexels search failed (' + res.status + ') for "' + query.query + '"')

  const body = (await res.json()) as { photos: PexelsPhoto[] }
  return body.photos ?? []
}

/** Escapes text for inclusion in the SVG label bands. */
function xmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const TILE = { w: 220, h: 290, label: 26, gap: 6 }
const ROW_LABEL = 92

/**
 * Builds one contact sheet: a row per colourway, a labelled tile per candidate.
 *
 * Every tile carries its Pexels id, which is what gets copied into the curated manifest.
 */
async function contactSheet(sheet: string, rows: Array<{ slot: string; photos: PexelsPhoto[] }>): Promise<void> {
  const columns = Math.max(...rows.map((r) => r.photos.length), 1)
  const rowHeight = TILE.h + TILE.label + TILE.gap
  const width = ROW_LABEL + columns * (TILE.w + TILE.gap)
  const height = 34 + rows.length * rowHeight

  const composites: sharp.OverlayOptions[] = []
  const labels: string[] = [
    '<rect width="' + width + '" height="' + height + '" fill="#111111"/>',
    '<text x="10" y="22" font-family="monospace" font-size="16" fill="#e8e2d9">' +
      xmlEscape(sheet.toUpperCase()) + ' — ' + columns + ' candidates per row</text>',
  ]

  for (const [rowIndex, row] of rows.entries()) {
    const top = 34 + rowIndex * rowHeight
    labels.push(
      '<text x="8" y="' + (top + TILE.h / 2) + '" font-family="monospace" font-size="13" fill="#e8e2d9">' +
        xmlEscape(row.slot) + '</text>',
    )

    for (const [columnIndex, photo] of row.photos.entries()) {
      const left = ROW_LABEL + columnIndex * (TILE.w + TILE.gap)
      try {
        const res = await fetch(photo.src.medium)
        if (!res.ok) continue
        const buffer = Buffer.from(await res.arrayBuffer())
        const tile = await sharp(buffer).resize(TILE.w, TILE.h, { fit: 'cover' }).png().toBuffer()
        composites.push({ input: tile, left, top })
      } catch {
        /* A single unreachable thumbnail should not abandon the sheet. */
        continue
      }
      labels.push(
        '<text x="' + left + '" y="' + (top + TILE.h + 17) + '" font-family="monospace" font-size="12" fill="#9a948b">' +
          xmlEscape('[' + columnIndex + '] ' + photo.id) + '</text>',
      )
    }
  }

  const background = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' + labels.join('') + '</svg>')

  await fs.mkdir(CACHE, { recursive: true })
  await sharp(background)
    .composite(composites)
    .png()
    .toFile(path.join(CACHE, sheet + '.png'))

  console.log('  sheet -> .pexels-cache/' + sheet + '.png (' + width + 'x' + height + ')')
}

async function harvest(): Promise<void> {
  const key = await apiKey()
  const only = flag('only')
  const sheets = [...new Set(QUERIES.map((q) => q.sheet))].filter((s) => !only || s === only)

  await fs.mkdir(CACHE, { recursive: true })
  const index: Record<string, Record<string, PexelsPhoto[]>> = {}

  for (const sheet of sheets) {
    console.log(sheet)
    const rows: Array<{ slot: string; photos: PexelsPhoto[] }> = []
    index[sheet] = {}

    for (const query of QUERIES.filter((q) => q.sheet === sheet)) {
      const photos = await search(query, key)
      console.log('  ' + query.slot.padEnd(10) + photos.length + ' results  "' + query.query + '"')
      rows.push({ slot: query.slot, photos })
      index[sheet][query.slot] = photos
    }

    await contactSheet(sheet, rows)
  }

  await fs.writeFile(path.join(CACHE, 'candidates.json'), JSON.stringify(index, null, 2))
  console.log('\ncandidates -> .pexels-cache/candidates.json')
}

/* ------------------------------------ sync ------------------------------------ */

/**
 * Downloads the curated photos into server/assets/catalogue/.
 *
 * Images are normalised on the way in: cropped to a 4:5 portrait (or 16:9 for editorial
 * plates), resized to a fixed box and re-encoded as progressive JPEG. That keeps the
 * catalogue visually consistent regardless of what the original photo's aspect was, and
 * keeps the repository from carrying 6000px originals.
 */
async function sync(): Promise<void> {
  const key = await apiKey()
  const { CATALOGUE_PHOTOS, EDITORIAL_PHOTOS } = (await import('../server/src/seed/photos.js')) as typeof import('../server/src/seed/photos.js')

  await fs.mkdir(ASSETS, { recursive: true })
  const force = has('force')

  const wanted = [
    ...Object.values(CATALOGUE_PHOTOS).flat(),
    ...Object.values(EDITORIAL_PHOTOS),
  ]

  let downloaded = 0
  let skipped = 0

  for (const photo of wanted) {
    const target = path.join(ASSETS, photo.file)
    if (!force) {
      try {
        await fs.access(target)
        skipped++
        continue
      } catch {
        /* Not present yet; download it. */
      }
    }

    const meta = await fetch('https://api.pexels.com/v1/photos/' + photo.id, { headers: { Authorization: key } })
    if (!meta.ok) throw new Error('Could not fetch Pexels photo ' + photo.id + ' (' + meta.status + ')')
    const detail = (await meta.json()) as PexelsPhoto

    const res = await fetch(detail.src.original + '?auto=compress&cs=tinysrgb&w=1800')
    if (!res.ok) throw new Error('Could not download Pexels photo ' + photo.id)
    const source = Buffer.from(await res.arrayBuffer())

    const box = photo.crop === 'wide' ? { width: 1800, height: 1012 } : { width: 1200, height: 1500 }
    await sharp(source)
      .resize({ ...box, fit: 'cover', position: photo.focus ?? 'attention' })
      .jpeg({ quality: 82, progressive: true, mozjpeg: true })
      .toFile(target)

    // The manifest records attribution; verify it still matches what Pexels reports, so a
    // reused id can never end up credited to the wrong photographer.
    if (detail.photographer !== photo.photographer) {
      console.warn(
        '  ! ' + photo.file + ': manifest credits "' + photo.photographer + '" but Pexels reports "' + detail.photographer + '"',
      )
    }

    downloaded++
    console.log('  + ' + photo.file + '  ' + box.width + 'x' + box.height + '  ' + detail.photographer)
  }

  console.log('\n' + downloaded + ' downloaded, ' + skipped + ' already present -> server/assets/catalogue/')
}

const command = process.argv[2]
const run = command === 'sync' ? sync : command === 'harvest' ? harvest : null

if (!run) {
  console.error('Usage: tsx tools/pexels.ts <harvest|sync> [--only sheet] [--force]')
  process.exit(1)
}

run().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})
