import { JSDOM } from 'jsdom'
import createDOMPurify from 'dompurify'
import { badRequest } from './errors.js'

const window = new JSDOM('').window
const DOMPurify = createDOMPurify(window as unknown as Window & typeof globalThis)

/**
 * Sanitizes untrusted SVG before it is stored or rendered.
 *
 * Uploaded SVG is active content: it can carry scripts, event handlers, external
 * references and entity expansions. We strip everything that is not drawing instructions,
 * which keeps the artwork as true vector data while removing the attack surface.
 */
export function sanitizeSvg(source: string): string {
  if (source.length > 4 * 1024 * 1024) {
    throw badRequest('SVG source is too large to process safely (limit 4 MB of markup).')
  }

  const clean = DOMPurify.sanitize(source, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'audio', 'video', 'animate', 'set', 'handler'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'href', 'xlink:href'],
    ADD_ATTR: ['viewBox', 'preserveAspectRatio'],
    KEEP_CONTENT: false,
  })

  if (!clean.trim() || !/<svg[\s>]/i.test(clean)) {
    throw badRequest('The uploaded file did not contain usable SVG artwork after sanitization.')
  }
  return clean
}

export interface SvgDimensions {
  width: number
  height: number
  viewBox?: [number, number, number, number]
}

/** Extracts drawing dimensions, preferring viewBox so the artwork scales without distortion. */
export function readSvgDimensions(markup: string): SvgDimensions {
  const viewBoxMatch = markup.match(/viewBox\s*=\s*["']([^"']+)["']/i)
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1].trim().split(/[\s,]+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3], viewBox: [parts[0], parts[1], parts[2], parts[3]] }
    }
  }

  const widthMatch = markup.match(/\bwidth\s*=\s*["']([0-9.]+)(?:px)?["']/i)
  const heightMatch = markup.match(/\bheight\s*=\s*["']([0-9.]+)(?:px)?["']/i)
  const dim = (m: RegExpMatchArray | null): number | null => (m ? Number(m[1]) : null)
  const w = dim(widthMatch)
  const h = dim(heightMatch)
  if (w && h && w > 0 && h > 0) return { width: w, height: h }

  // A vector without intrinsic size still scales cleanly; fall back to a square unit box.
  return { width: 1000, height: 1000 }
}

/** Collects the distinct fill colours in the artwork so the editor can offer recolouring. */
export function extractSvgColors(markup: string): string[] {
  const colors = new Set<string>()
  for (const m of markup.matchAll(/fill\s*[=:]\s*["']?(#[0-9a-fA-F]{3,8})/g)) colors.add(m[1].toLowerCase())
  for (const m of markup.matchAll(/stroke\s*[=:]\s*["']?(#[0-9a-fA-F]{3,8})/g)) colors.add(m[1].toLowerCase())
  return [...colors].slice(0, 24)
}
