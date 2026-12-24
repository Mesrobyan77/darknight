import fs from 'node:fs'
import path from 'node:path'
import opentype from 'opentype.js'
import { createLogger } from '../lib/logger.js'

const log = createLogger('fonts')

const FONT_DIR = path.resolve(process.cwd(), 'assets/fonts')

const cache = new Map<string, opentype.Font | null>()

/**
 * Loads a font file for server-side vector work.
 *
 * Returns null when the face is unavailable, which callers must handle by preserving the
 * text as live text plus its metadata rather than substituting a different font.
 */
export function loadFont(file: string | undefined): opentype.Font | null {
  if (!file) return null
  if (cache.has(file)) return cache.get(file)!

  const full = path.resolve(FONT_DIR, path.basename(file))
  let font: opentype.Font | null = null
  try {
    if (fs.existsSync(full)) {
      const buffer = fs.readFileSync(full)
      font = opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength))
    }
  } catch (err) {
    log.warn('could not parse font ' + file, err)
  }
  if (!font) log.warn('font file unavailable for export: ' + file)
  cache.set(file, font)
  return font
}

/**
 * The file the studio draws a family in at a given weight. Kept in step with the @font-face
 * rules in web/src/styles/fonts.css, so the printed letters are the ones the customer saw.
 */
const FACES: Record<string, Array<[weight: number, file: string]>> = {
  'Noto Sans Armenian': [[400, 'NotoSansArmenian-Regular.ttf'], [500, 'NotoSansArmenian-Medium.ttf'], [700, 'NotoSansArmenian-Black.ttf']],
  'Noto Serif Armenian': [[400, 'NotoSerifArmenian-Regular.ttf'], [700, 'NotoSerifArmenian-Bold.ttf']],
}

export function faceFile(family: string, weight: string | number | undefined, registered?: string): string | undefined {
  const faces = FACES[family]
  if (!faces) return registered
  const wanted = weight === 'bold' ? 700 : Number(weight) || 400
  // Same order as a browser: bold looks for heavier first, lighter text for lighter first.
  const heavier = faces.filter(([w]) => w >= wanted)
  const lighter = faces.filter(([w]) => w <= wanted).reverse()
  return (wanted > 500 ? (heavier[0] ?? lighter[0]) : (lighter[0] ?? heavier[0]))[1]
}

/** Draws the letters a Latin display face lacks. The studio falls back to the same file. */
const FALLBACK = 'NotoSansArmenian-Black.ttf'

const n = (v: number) => String(Math.round(v * 1000) / 1000)

/** The library's own toPathData writes NaN for coordinates like 1.4e-14, and the rest of the word is lost. */
function pathData(path: opentype.Path): string {
  return path.commands
    .map((c) => {
      if (c.type === 'Z') return 'Z'
      const end = n(c.x) + ' ' + n(c.y)
      if (c.type === 'C') return 'C' + [c.x1, c.y1, c.x2, c.y2].map(n).join(' ') + ' ' + end
      if (c.type === 'Q') return 'Q' + n(c.x1) + ' ' + n(c.y1) + ' ' + end
      return c.type + end
    })
    .join('')
}

export interface OutlineResult {
  /** SVG path data for the whole string, positioned from the text origin. */
  d: string
  width: number
  /** Characters neither the font nor its fallback has. Reported rather than silently dropped. */
  missingGlyphs: string[]
}

/**
 * Converts a string into true vector outlines using the exact font file, so the exported
 * paths are the shapes the customer saw and stay sharp at any size.
 */
export function outlineText(font: opentype.Font, text: string, fontSize: number, letterSpacing: number, draw = true): OutlineResult {
  const missing = new Set<string>()
  const spare = loadFont(FALLBACK)
  let x = 0
  let d = ''
  let beforeFont: opentype.Font | null = null
  let beforeIndex = 0

  for (const char of text) {
    const own = font.charToGlyphIndex(char)
    const other: number = own === 0 && spare ? spare.charToGlyphIndex(char) : 0
    const face: opentype.Font = other > 0 ? spare! : font
    const index = other || own
    if (index === 0 && char.trim()) {
      // An empty box on a shirt is worse than a gap.
      missing.add(char)
      beforeFont = null
      continue
    }
    const scale = fontSize / face.unitsPerEm
    // Kerning between adjacent letters, so outlined text matches on-screen spacing.
    if (beforeFont === face) x += face.getKerningValue(beforeIndex, index) * scale
    const glyph = face.glyphs.get(index)
    if (draw) d += pathData(glyph.getPath(x, 0, fontSize)) + ' '
    x += (glyph.advanceWidth ?? 0) * scale + letterSpacing
    beforeFont = face
    beforeIndex = index
  }

  // The space after the last letter is not part of the line.
  return { d: d.trim(), width: Math.max(0, x - (text ? letterSpacing : 0)), missingGlyphs: [...missing] }
}

/** Measures a string without producing geometry, used for alignment and line breaks. */
export const measureText = (font: opentype.Font, text: string, fontSize: number, letterSpacing: number): number =>
  outlineText(font, text, fontSize, letterSpacing, false).width

/** Breaks one line at its spaces to fit `width`, as the studio's text box does. */
export function wrapLine(font: opentype.Font, line: string, width: number, fontSize: number, letterSpacing: number): string[] {
  const out: string[] = []
  let current: string | null = null
  for (const word of line.split(/[ \t\r]/)) {
    const joined: string = current === null ? word : current + ' ' + word
    if (current !== null && measureText(font, joined, fontSize, letterSpacing) > width + 0.5) {
      out.push(current)
      current = word
    } else current = joined
  }
  return [...out, current ?? '']
}
