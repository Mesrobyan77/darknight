/**
 * Garment mockup generator.
 *
 * Each mockup is a real vector garment rendered in the variant's colour, not a canvas
 * background tint. Changing colour in the studio swaps this artwork, so the customer sees
 * the garment they are actually buying with their design composited on top of it.
 *
 * Geometry is a flat-lay: symmetric about the centre line, drawn from a small set of
 * named landmarks so proportions stay believable across garment types.
 */

export type GarmentKind = 'tee' | 'oversized' | 'hoodie' | 'sweatshirt'
export type View = 'FRONT' | 'BACK'

const W = 1000
const H = 1150
const CX = W / 2

interface Landmarks {
  /** Half-width of the neck opening at the shoulder line. */
  neckHalf: number
  neckY: number
  neckDepthFront: number
  neckDepthBack: number
  /** Outer shoulder point, where the sleeve seam starts. */
  shoulderX: number
  shoulderY: number
  sleeve: 'short' | 'long'
  /** Outer and inner corners of the sleeve opening. */
  cuffOuterX: number
  cuffOuterY: number
  cuffInnerX: number
  cuffInnerY: number
  /** Where the underarm seam meets the body. */
  armpitX: number
  armpitY: number
  /** Body side seam at the hem. */
  hipX: number
  hemY: number
  hood: boolean
  pocket: boolean
  ribbed: boolean
}

const LANDMARKS: Record<GarmentKind, Landmarks> = {
  tee: {
    neckHalf: 108,
    neckY: 132,
    neckDepthFront: 76,
    neckDepthBack: 34,
    shoulderX: 262,
    shoulderY: 182,
    sleeve: 'short',
    cuffOuterX: 138,
    cuffOuterY: 348,
    cuffInnerX: 246,
    cuffInnerY: 408,
    armpitX: 308,
    armpitY: 372,
    hipX: 302,
    hemY: 872,
    hood: false,
    pocket: false,
    ribbed: false,
  },
  oversized: {
    neckHalf: 118,
    neckY: 140,
    neckDepthFront: 70,
    neckDepthBack: 32,
    shoulderX: 218,
    shoulderY: 196,
    sleeve: 'short',
    cuffOuterX: 96,
    cuffOuterY: 402,
    cuffInnerX: 224,
    cuffInnerY: 470,
    armpitX: 286,
    armpitY: 430,
    hipX: 278,
    hemY: 936,
    hood: false,
    pocket: false,
    ribbed: false,
  },
  hoodie: {
    neckHalf: 120,
    neckY: 176,
    neckDepthFront: 62,
    neckDepthBack: 30,
    shoulderX: 232,
    shoulderY: 224,
    sleeve: 'long',
    cuffOuterX: 96,
    cuffOuterY: 726,
    cuffInnerX: 208,
    cuffInnerY: 744,
    armpitX: 300,
    armpitY: 432,
    hipX: 292,
    hemY: 946,
    hood: true,
    pocket: true,
    ribbed: true,
  },
  sweatshirt: {
    neckHalf: 112,
    neckY: 142,
    neckDepthFront: 62,
    neckDepthBack: 30,
    shoulderX: 244,
    shoulderY: 190,
    sleeve: 'long',
    cuffOuterX: 104,
    cuffOuterY: 700,
    cuffInnerX: 212,
    cuffInnerY: 718,
    armpitX: 304,
    armpitY: 404,
    hipX: 296,
    hemY: 908,
    hood: false,
    pocket: false,
    ribbed: true,
  },
}

/** Darkens a hex colour, used for seams, shadow and rib detail. */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const mix = (c: number) => Math.max(0, Math.round(c * (1 - amount)))
  return '#' + [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('')
}

function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const mix = (c: number) => Math.min(255, Math.round(c + (255 - c) * amount))
  return '#' + [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('')
}

/** Relative luminance, used to decide whether outlines go lighter or darker. */
function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 140
}

/** Mirrors an x coordinate across the garment centre line. */
const m = (x: number) => W - x

/**
 * Traces the garment outline once, clockwise from the left neck point.
 *
 * Both halves come from the same landmarks, so the silhouette is symmetric by
 * construction rather than by hand-matched coordinates.
 */
function bodyPath(l: Landmarks, view: View): string {
  const neckL = CX - l.neckHalf
  const neckR = CX + l.neckHalf
  const depth = view === 'BACK' ? l.neckDepthBack : l.neckDepthFront

  const armInner = l.sleeve === 'long' ? 0.55 : 0.42

  const p: string[] = []
  p.push('M ' + neckL + ' ' + l.neckY)

  // Left shoulder slope.
  p.push('C ' + (neckL - 46) + ' ' + (l.neckY + 6) + ', ' + (l.shoulderX + 46) + ' ' + (l.shoulderY - 30) + ', ' + l.shoulderX + ' ' + l.shoulderY)

  // Outer edge of the left sleeve down to the cuff.
  p.push(
    'C ' + (l.shoulderX - 58) + ' ' + (l.shoulderY + (l.cuffOuterY - l.shoulderY) * 0.32) +
      ', ' + (l.cuffOuterX - 14) + ' ' + (l.shoulderY + (l.cuffOuterY - l.shoulderY) * 0.66) +
      ', ' + l.cuffOuterX + ' ' + l.cuffOuterY,
  )

  // Cuff opening.
  p.push('L ' + l.cuffInnerX + ' ' + l.cuffInnerY)

  // Underarm seam back up to the armpit.
  p.push(
    'C ' + (l.cuffInnerX + 34) + ' ' + (l.cuffInnerY - (l.cuffInnerY - l.armpitY) * armInner) +
      ', ' + (l.armpitX - 12) + ' ' + (l.armpitY + (l.cuffInnerY - l.armpitY) * 0.22) +
      ', ' + l.armpitX + ' ' + l.armpitY,
  )

  // Left side seam, with a slight taper then release toward the hem.
  p.push('C ' + (l.armpitX - 12) + ' ' + (l.armpitY + 180) + ', ' + (l.hipX - 6) + ' ' + (l.hemY - 200) + ', ' + l.hipX + ' ' + l.hemY)

  // Hem, dipping very slightly at the centre.
  p.push('C ' + (l.hipX + 60) + ' ' + (l.hemY + 16) + ', ' + (m(l.hipX) - 60) + ' ' + (l.hemY + 16) + ', ' + m(l.hipX) + ' ' + l.hemY)

  // Mirror everything back up the right-hand side.
  p.push('C ' + m(l.hipX - 6) + ' ' + (l.hemY - 200) + ', ' + m(l.armpitX - 12) + ' ' + (l.armpitY + 180) + ', ' + m(l.armpitX) + ' ' + l.armpitY)
  p.push(
    'C ' + m(l.armpitX - 12) + ' ' + (l.armpitY + (l.cuffInnerY - l.armpitY) * 0.22) +
      ', ' + m(l.cuffInnerX + 34) + ' ' + (l.cuffInnerY - (l.cuffInnerY - l.armpitY) * armInner) +
      ', ' + m(l.cuffInnerX) + ' ' + l.cuffInnerY,
  )
  p.push('L ' + m(l.cuffOuterX) + ' ' + l.cuffOuterY)
  p.push(
    'C ' + m(l.cuffOuterX - 14) + ' ' + (l.shoulderY + (l.cuffOuterY - l.shoulderY) * 0.66) +
      ', ' + m(l.shoulderX - 58) + ' ' + (l.shoulderY + (l.cuffOuterY - l.shoulderY) * 0.32) +
      ', ' + m(l.shoulderX) + ' ' + l.shoulderY,
  )
  p.push('C ' + m(l.shoulderX + 46) + ' ' + (l.shoulderY - 30) + ', ' + m(neckL - 46) + ' ' + (l.neckY + 6) + ', ' + neckR + ' ' + l.neckY)

  // Neckline, closing the shape.
  p.push('C ' + (neckR - 18) + ' ' + (l.neckY + depth) + ', ' + (neckL + 18) + ' ' + (l.neckY + depth) + ', ' + neckL + ' ' + l.neckY)
  p.push('Z')

  return p.join(' ')
}

/** Neckline arc on its own, drawn as the collar rib. */
function necklinePath(l: Landmarks, view: View): string {
  const neckL = CX - l.neckHalf
  const neckR = CX + l.neckHalf
  const depth = view === 'BACK' ? l.neckDepthBack : l.neckDepthFront
  return (
    'M ' + neckL + ' ' + l.neckY +
    ' C ' + (neckL + 18) + ' ' + (l.neckY + depth) + ', ' + (neckR - 18) + ' ' + (l.neckY + depth) + ', ' + neckR + ' ' + l.neckY
  )
}

/** Hood, drawn behind the body so it reads as fabric resting on the shoulders. */
function hoodPath(l: Landmarks, view: View): string {
  const spread = view === 'BACK' ? 158 : 150
  const top = view === 'BACK' ? 34 : 44
  const left = CX - spread
  const right = CX + spread
  if (view === 'BACK') {
    return (
      'M ' + left + ' ' + (l.neckY + 26) +
      ' C ' + (left + 6) + ' ' + top + ', ' + (right - 6) + ' ' + top + ', ' + right + ' ' + (l.neckY + 26) +
      ' C ' + (right - 48) + ' ' + (l.neckY - 12) + ', ' + (left + 48) + ' ' + (l.neckY - 12) + ', ' + left + ' ' + (l.neckY + 26) + ' Z'
    )
  }
  return (
    'M ' + left + ' ' + (l.neckY + 20) +
    ' C ' + (left + 10) + ' ' + top + ', ' + (right - 10) + ' ' + top + ', ' + right + ' ' + (l.neckY + 20) +
    ' C ' + (right - 34) + ' ' + (l.neckY + 6) + ', ' + (right - 62) + ' ' + (l.neckY + 78) + ', ' + CX + ' ' + (l.neckY + 82) +
    ' C ' + (left + 62) + ' ' + (l.neckY + 78) + ', ' + (left + 34) + ' ' + (l.neckY + 6) + ', ' + left + ' ' + (l.neckY + 20) + ' Z'
  )
}

/** Kangaroo pocket, front of hoodies only. */
function pocketPath(l: Landmarks): string {
  const top = l.hemY - 268
  const bottom = l.hemY - 44
  return (
    'M ' + (CX - 178) + ' ' + top +
    ' L ' + (CX + 178) + ' ' + top +
    ' L ' + (CX + 196) + ' ' + (bottom - 14) +
    ' C ' + (CX + 196) + ' ' + bottom + ', ' + (CX + 184) + ' ' + bottom + ', ' + (CX + 172) + ' ' + bottom +
    ' L ' + (CX - 172) + ' ' + bottom +
    ' C ' + (CX - 184) + ' ' + bottom + ', ' + (CX - 196) + ' ' + bottom + ', ' + (CX - 196) + ' ' + (bottom - 14) +
    ' Z'
  )
}

/**
 * Ribbed cuff bands for long-sleeved garments.
 *
 * The band is built from the cuff opening and offset along the sleeve's own normal, so it
 * lies across the arm at the correct angle on both sides.
 */
function cuffBands(l: Landmarks, colorHex: string, seam: string, shadow: string): string[] {
  const depth = 62
  const out: string[] = []

  for (const mirror of [false, true]) {
    const ox = mirror ? m(l.cuffOuterX) : l.cuffOuterX
    const oy = l.cuffOuterY
    const ix = mirror ? m(l.cuffInnerX) : l.cuffInnerX
    const iy = l.cuffInnerY

    const dx = ix - ox
    const dy = iy - oy
    const len = Math.hypot(dx, dy) || 1
    // Normal pointing back up the sleeve, away from the opening.
    const nx = (dy / len) * depth * (mirror ? 1 : -1)
    const ny = (-dx / len) * depth * (mirror ? 1 : -1)

    const points = [
      [ox, oy],
      [ix, iy],
      [ix + nx, iy + ny],
      [ox + nx, oy + ny],
    ]
    out.push(
      '<polygon points="' + points.map((p) => Math.round(p[0]) + ',' + Math.round(p[1])).join(' ') +
        '" fill="' + shade(colorHex, 0.1) + '" stroke="' + seam + '" stroke-opacity="0.5" stroke-width="2.5"/>',
    )

    // Rib texture across the band.
    for (let t = 0.12; t < 1; t += 0.14) {
      const sx = ox + dx * t
      const sy = oy + dy * t
      out.push(
        '<line x1="' + Math.round(sx) + '" y1="' + Math.round(sy) + '" x2="' + Math.round(sx + nx) + '" y2="' + Math.round(sy + ny) +
          '" stroke="' + shadow + '" stroke-opacity="0.2" stroke-width="2"/>',
      )
    }
  }

  return out
}

export interface MockupOptions {
  kind: GarmentKind
  view: View
  colorHex: string
  background?: string
}

/**
 * Renders one garment mockup as SVG.
 *
 * Shading is derived from the garment colour itself, so a black shirt reads as black
 * fabric with real folds rather than a flat silhouette, and a bone shirt keeps its seams
 * visible instead of dissolving into the page.
 */
export function renderGarment(options: MockupOptions): string {
  const { kind, view, colorHex } = options
  const l = LANDMARKS[kind]
  const bg = options.background ?? 'none'

  const seam = isLight(colorHex) ? shade(colorHex, 0.22) : lighten(colorHex, 0.22)
  const shadow = shade(colorHex, 0.55)
  const highlight = lighten(colorHex, 0.18)
  const outline = isLight(colorHex) ? shade(colorHex, 0.3) : lighten(colorHex, 0.16)

  const body = bodyPath(l, view)
  const uid = kind + '-' + view.toLowerCase()

  const parts: string[] = []

  parts.push(
    '<defs>',
    '<linearGradient id="fab-' + uid + '" x1="0" y1="0" x2="1" y2="0">',
    '<stop offset="0" stop-color="' + shadow + '" stop-opacity="0.5"/>',
    '<stop offset="0.2" stop-color="' + colorHex + '" stop-opacity="0"/>',
    '<stop offset="0.46" stop-color="' + highlight + '" stop-opacity="0.3"/>',
    '<stop offset="0.8" stop-color="' + colorHex + '" stop-opacity="0"/>',
    '<stop offset="1" stop-color="' + shadow + '" stop-opacity="0.5"/>',
    '</linearGradient>',
    '<linearGradient id="drop-' + uid + '" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0" stop-color="' + shadow + '" stop-opacity="0.4"/>',
    '<stop offset="0.28" stop-color="' + colorHex + '" stop-opacity="0"/>',
    '<stop offset="1" stop-color="' + shadow + '" stop-opacity="0.26"/>',
    '</linearGradient>',
    '<clipPath id="clip-' + uid + '"><path d="' + body + '"/></clipPath>',
    '</defs>',
  )

  if (bg !== 'none') parts.push('<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>')

  if (l.hood) {
    parts.push(
      '<path d="' + hoodPath(l, view) + '" fill="' + shade(colorHex, 0.14) + '" stroke="' + outline + '" stroke-width="3" stroke-linejoin="round"/>',
    )
  }

  parts.push('<path d="' + body + '" fill="' + colorHex + '" stroke="' + outline + '" stroke-width="3" stroke-linejoin="round"/>')

  parts.push('<g clip-path="url(#clip-' + uid + ')">')
  parts.push('<rect width="' + W + '" height="' + H + '" fill="url(#fab-' + uid + ')"/>')
  parts.push('<rect width="' + W + '" height="' + H + '" fill="url(#drop-' + uid + ')"/>')

  // Fabric folds, clipped to the body so they never bleed past the silhouette.
  const foldTop = l.armpitY + 90
  const folds: Array<[number, number, number]> = [
    [CX - 132, foldTop, 150],
    [CX + 132, foldTop + 24, 140],
    [CX - 74, l.hemY - 250, 180],
    [CX + 82, l.hemY - 228, 165],
  ]
  for (const [x, y, len] of folds) {
    parts.push(
      '<path d="M ' + x + ' ' + y + ' q 16 ' + Math.round(len / 2) + ', 4 ' + len + '" fill="none" stroke="' + shadow +
        '" stroke-opacity="0.12" stroke-width="11" stroke-linecap="round"/>',
    )
  }

  // Sleeve seams read as construction rather than decoration.
  parts.push(
    '<path d="M ' + l.shoulderX + ' ' + l.shoulderY + ' L ' + l.armpitX + ' ' + l.armpitY + '" stroke="' + seam + '" stroke-opacity="0.5" stroke-width="3" fill="none"/>',
    '<path d="M ' + m(l.shoulderX) + ' ' + l.shoulderY + ' L ' + m(l.armpitX) + ' ' + l.armpitY + '" stroke="' + seam + '" stroke-opacity="0.5" stroke-width="3" fill="none"/>',
  )

  if (l.ribbed) {
    // Ribbed hem band.
    const bandY = l.hemY - 52
    parts.push('<rect x="0" y="' + bandY + '" width="' + W + '" height="120" fill="' + shade(colorHex, 0.1) + '"/>')
    for (let x = l.hipX - 20; x < m(l.hipX) + 20; x += 15) {
      parts.push(
        '<line x1="' + x + '" y1="' + bandY + '" x2="' + x + '" y2="' + (bandY + 120) + '" stroke="' + shadow + '" stroke-opacity="0.16" stroke-width="2"/>',
      )
    }
    parts.push('<line x1="0" y1="' + bandY + '" x2="' + W + '" y2="' + bandY + '" stroke="' + seam + '" stroke-opacity="0.55" stroke-width="3"/>')

    // Ribbed cuffs, built along the cuff opening and extended up the sleeve so the band
    // follows the arm angle instead of sitting as an axis-aligned rectangle.
    parts.push(...cuffBands(l, colorHex, seam, shadow))
  }

  if (l.pocket && view === 'FRONT') {
    parts.push('<path d="' + pocketPath(l) + '" fill="' + shade(colorHex, 0.05) + '" stroke="' + seam + '" stroke-width="3" stroke-opacity="0.75"/>')
  }

  parts.push('</g>')

  // Collar rib sits on top of the body.
  parts.push(
    '<path d="' + necklinePath(l, view) + '" fill="none" stroke="' + shade(colorHex, 0.12) + '" stroke-width="16" stroke-linecap="round"/>',
    '<path d="' + necklinePath(l, view) + '" fill="none" stroke="' + outline + '" stroke-width="2.5" stroke-opacity="0.8"/>',
  )

  if (l.hood && view === 'FRONT') {
    // Drawcords.
    parts.push(
      '<circle cx="' + (CX - 52) + '" cy="' + (l.neckY + 74) + '" r="9" fill="' + shade(colorHex, 0.3) + '"/>',
      '<circle cx="' + (CX + 52) + '" cy="' + (l.neckY + 74) + '" r="9" fill="' + shade(colorHex, 0.3) + '"/>',
      '<path d="M ' + (CX - 52) + ' ' + (l.neckY + 80) + ' q -8 70, -2 118" fill="none" stroke="' + lighten(colorHex, 0.3) + '" stroke-width="9" stroke-linecap="round"/>',
      '<path d="M ' + (CX + 52) + ' ' + (l.neckY + 80) + ' q 8 70, 2 118" fill="none" stroke="' + lighten(colorHex, 0.3) + '" stroke-width="9" stroke-linecap="round"/>',
    )
  }

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' +
    parts.join('') +
    '</svg>'
  )
}
