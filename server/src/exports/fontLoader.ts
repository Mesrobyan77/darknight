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

export interface OutlineResult {
  /** SVG path data for the whole string, positioned from the text origin. */
  d: string
  width: number
  ascender: number
  descender: number
  /** Characters the font has no glyph for. Reported rather than silently substituted. */
  missingGlyphs: string[]
}

/**
 * Converts a string into true vector outlines using the exact font file.
 *
 * This is what makes production output resolution-independent and reproducible: the
 * exported paths are the same shapes the customer saw, not a rasterisation and not a
 * lookalike substitute face.
 */
export function outlineText(
  font: opentype.Font,
  text: string,
  fontSize: number,
  letterSpacing: number,
): OutlineResult {
  const missing = new Set<string>()
  const scale = fontSize / font.unitsPerEm
  let x = 0
  let d = ''

  const chars = [...text]
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]
    const glyphIndex = font.charToGlyphIndex(char)
    if (glyphIndex === 0 && char.trim()) missing.add(char)

    const glyph = font.glyphs.get(glyphIndex)
    const glyphPath = glyph.getPath(x, 0, fontSize)
    d += glyphPath.toPathData(3) + ' '

    x += (glyph.advanceWidth ?? 0) * scale + letterSpacing
    // Apply kerning between adjacent glyphs so outlined text matches on-screen spacing.
    if (i < chars.length - 1) {
      const next = font.charToGlyphIndex(chars[i + 1])
      x += font.getKerningValue(glyphIndex, next) * scale
    }
  }

  return {
    d: d.trim(),
    width: x,
    ascender: (font.ascender / font.unitsPerEm) * fontSize,
    descender: (font.descender / font.unitsPerEm) * fontSize,
    missingGlyphs: [...missing],
  }
}

/** Measures a string without producing geometry, used for alignment. */
export function measureText(font: opentype.Font, text: string, fontSize: number, letterSpacing: number): number {
  const scale = fontSize / font.unitsPerEm
  const chars = [...text]
  let width = 0
  for (let i = 0; i < chars.length; i++) {
    const index = font.charToGlyphIndex(chars[i])
    width += (font.glyphs.get(index).advanceWidth ?? 0) * scale + letterSpacing
    if (i < chars.length - 1) width += font.getKerningValue(index, font.charToGlyphIndex(chars[i + 1])) * scale
  }
  return width
}
